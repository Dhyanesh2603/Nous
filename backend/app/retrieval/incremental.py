"""Phase 2 Incremental Indexing Pipeline for Nous.

Detects added, modified, and deleted source files via either:
- Filesystem fingerprints (fast ``(mtime_ns, size)`` check + ``sha256`` verification)
- Git fast-path (``git diff --name-status`` + ``git status --porcelain``)

Re-parses and re-chunks ONLY changed files along AST boundaries, updates ONLY
affected postings in the persistent inverted index, supports automatic or manual
compaction, and provides a stdlib polling watcher (``IncrementalWatcher``).
"""

from __future__ import annotations

import logging
import os
import subprocess
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Optional

from app.config import settings
from app.parsers.factory import ParserFactory
from app.retrieval.inverted_index import InvertedIndexWriter
from app.retrieval.storage import IndexManifest, compute_file_fingerprint
from app.search.chunker import ASTChunker, CodeChunk

logger = logging.getLogger(__name__)


def get_git_head(root_dir: str | Path) -> Optional[str]:
    """Return the current git HEAD commit hash for ``root_dir``, or ``None``."""
    try:
        proc = subprocess.run(
            ["git", "rev-parse", "HEAD"],
            cwd=str(root_dir),
            capture_output=True,
            text=True,
            check=False,
            timeout=5,
        )
        if proc.returncode == 0:
            commit = proc.stdout.strip()
            return commit or None
    except (OSError, subprocess.TimeoutExpired):
        return None
    return None


def _is_git_commit_valid(root_dir: Path, commit: str) -> bool:
    """Return ``True`` if ``commit`` resolves to a valid commit in ``root_dir``."""
    try:
        proc = subprocess.run(
            ["git", "cat-file", "-e", f"{commit}^{{commit}}"],
            cwd=str(root_dir),
            capture_output=True,
            text=True,
            check=False,
            timeout=5,
        )
        return proc.returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


def _is_supported_rel_path(rel_path: str) -> bool:
    """Check whether a normalized relative path passes ignore-dir and extension filters."""
    norm = rel_path.replace("\\", "/").lstrip("./")
    if not norm:
        return False
    parts = Path(norm).parts
    for dir_part in parts[:-1]:
        if dir_part in settings.DEFAULT_IGNORE_DIRS or dir_part.startswith("."):
            return False
    if parts[-1].startswith("."):
        return False
    return Path(norm).suffix.lower() in settings.SUPPORTED_EXTENSIONS


@dataclass
class ChangeSet:
    """Detected filesystem or git delta relative to an existing ``IndexManifest``."""

    mode: str
    added: list[str] = field(default_factory=list)
    modified: list[str] = field(default_factory=list)
    deleted: list[str] = field(default_factory=list)
    unchanged: int = 0
    current_fingerprints: dict[str, dict[str, Any]] = field(default_factory=dict)
    current_commit: Optional[str] = None


@dataclass
class IncrementalUpdateReport:
    """Structured telemetry returned by ``IncrementalIndexer.update()``."""

    mode: str
    files_added: list[str]
    files_modified: list[str]
    files_deleted: list[str]
    files_unchanged: int
    docs_added: int
    docs_tombstoned: int
    terms_touched: int
    terms_untouched: int
    touched_term_sample: list[str]
    compacted: bool
    elapsed_ms: float


class ChangeDetector:
    """Hybrid change detector supporting filesystem fingerprinting and git fast-path."""

    def detect_fs(self, root_dir: str | Path, manifest: IndexManifest) -> ChangeSet:
        """Walk ``root_dir`` and compare ``(mtime_ns, size)`` + ``sha256`` against ``manifest``."""
        root = Path(root_dir).resolve()
        added: list[str] = []
        modified: list[str] = []
        unchanged = 0
        current_fingerprints: dict[str, dict[str, Any]] = {}
        seen_rel_paths: set[str] = set()

        for dirpath, dirnames, filenames in os.walk(root):
            dirnames[:] = [
                d
                for d in dirnames
                if d not in settings.DEFAULT_IGNORE_DIRS and not d.startswith(".")
            ]
            for filename in filenames:
                if filename.startswith("."):
                    continue
                ext = Path(filename).suffix.lower()
                if ext not in settings.SUPPORTED_EXTENSIONS:
                    continue

                abs_path = Path(dirpath) / filename
                try:
                    st = abs_path.stat()
                except OSError:
                    continue
                if st.st_size > settings.MAX_FILE_SIZE_BYTES:
                    continue

                rel_path = os.path.relpath(abs_path, root).replace("\\", "/")
                seen_rel_paths.add(rel_path)

                old_fp = manifest.file_fingerprints.get(rel_path)
                if old_fp is None:
                    current_fingerprints[rel_path] = compute_file_fingerprint(abs_path)
                    added.append(rel_path)
                elif (
                    int(old_fp.get("mtime_ns", -1)) == st.st_mtime_ns
                    and int(old_fp.get("size", -1)) == st.st_size
                ):
                    current_fingerprints[rel_path] = dict(old_fp)
                    unchanged += 1
                else:
                    new_fp = compute_file_fingerprint(abs_path)
                    current_fingerprints[rel_path] = new_fp
                    if new_fp["sha256"] == old_fp.get("sha256"):
                        # File was touched/rewritten with identical bytes; skip re-parse.
                        unchanged += 1
                    else:
                        modified.append(rel_path)

        deleted = [
            rel_path
            for rel_path in manifest.file_fingerprints
            if rel_path not in seen_rel_paths
        ]

        return ChangeSet(
            mode="fs",
            added=sorted(added),
            modified=sorted(modified),
            deleted=sorted(deleted),
            unchanged=unchanged,
            current_fingerprints=current_fingerprints,
            current_commit=get_git_head(root),
        )

    def detect_git(self, root_dir: str | Path, manifest: IndexManifest) -> ChangeSet:
        """Detect changes via ``git diff`` + ``git status``, falling back to ``detect_fs``."""
        root = Path(root_dir).resolve()
        head_commit = get_git_head(root)
        if (
            head_commit is None
            or not manifest.last_indexed_commit
            or not _is_git_commit_valid(root, manifest.last_indexed_commit)
        ):
            return self.detect_fs(root, manifest)

        # Resolve git subdirectory prefix so paths emitted relative to git root
        # are mapped accurately back to `root`.
        try:
            prefix_proc = subprocess.run(
                ["git", "rev-parse", "--show-prefix"],
                cwd=str(root),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                check=False,
                timeout=5,
            )
        except (OSError, subprocess.TimeoutExpired):
            return self.detect_fs(root, manifest)
        git_prefix = (prefix_proc.stdout.strip().replace("\\", "/") if prefix_proc.returncode == 0 else "")
        if git_prefix and not git_prefix.endswith("/"):
            git_prefix += "/"

        def _strip_prefix(raw_git_path: str) -> Optional[str]:
            norm = raw_git_path.replace("\\", "/")
            if not git_prefix:
                return norm
            if norm.startswith(git_prefix):
                return norm[len(git_prefix) :]
            return None

        candidate_paths: set[str] = set()

        # 1. Committed changes between last_indexed_commit and HEAD.
        if manifest.last_indexed_commit != head_commit:
            try:
                diff_proc = subprocess.run(
                    [
                        "git",
                        "diff",
                        "--name-status",
                        "--no-renames",
                        "-z",
                        manifest.last_indexed_commit,
                        head_commit,
                    ],
                    cwd=str(root),
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    check=False,
                    timeout=15,
                )
            except (OSError, subprocess.TimeoutExpired):
                return self.detect_fs(root, manifest)
            if diff_proc.returncode != 0:
                return self.detect_fs(root, manifest)
            tokens = [t for t in diff_proc.stdout.split("\0") if t]
            idx = 0
            while idx + 1 < len(tokens):
                # Format with --no-renames -z: <status>\0<path>\0
                _status = tokens[idx]
                rel = _strip_prefix(tokens[idx + 1])
                if rel:
                    candidate_paths.add(rel)
                idx += 2

        # 2. Working-tree & untracked changes via git status --porcelain -uall -z.
        try:
            status_proc = subprocess.run(
                ["git", "status", "--porcelain", "-uall", "-z"],
                cwd=str(root),
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                check=False,
                timeout=15,
            )
        except (OSError, subprocess.TimeoutExpired):
            return self.detect_fs(root, manifest)
        if status_proc.returncode != 0:
            return self.detect_fs(root, manifest)

        raw_entries = status_proc.stdout.split("\0")
        i = 0
        while i < len(raw_entries):
            entry = raw_entries[i]
            if not entry or len(entry) < 4:
                i += 1
                continue
            xy = entry[:2]
            rel = _strip_prefix(entry[3:])
            if rel:
                candidate_paths.add(rel)
            if xy[0] in ("R", "C") or xy[1] in ("R", "C"):
                if i + 1 < len(raw_entries) and raw_entries[i + 1]:
                    rel2 = _strip_prefix(raw_entries[i + 1])
                    if rel2:
                        candidate_paths.add(rel2)
                    i += 1
            i += 1

        current_fingerprints: dict[str, dict[str, Any]] = {
            k: dict(v) for k, v in manifest.file_fingerprints.items()
        }
        added: list[str] = []
        modified: list[str] = []
        deleted: list[str] = []

        for rel_path in sorted(candidate_paths):
            if not _is_supported_rel_path(rel_path):
                continue

            abs_path = root / rel_path
            if not abs_path.is_file():
                if rel_path in current_fingerprints:
                    deleted.append(rel_path)
                    current_fingerprints.pop(rel_path, None)
                continue

            try:
                st = abs_path.stat()
            except OSError:
                continue
            if st.st_size > settings.MAX_FILE_SIZE_BYTES:
                if rel_path in current_fingerprints:
                    deleted.append(rel_path)
                    current_fingerprints.pop(rel_path, None)
                continue

            old_fp = current_fingerprints.get(rel_path)
            if old_fp is None:
                current_fingerprints[rel_path] = compute_file_fingerprint(abs_path)
                added.append(rel_path)
            elif (
                int(old_fp.get("mtime_ns", -1)) == st.st_mtime_ns
                and int(old_fp.get("size", -1)) == st.st_size
            ):
                continue
            else:
                new_fp = compute_file_fingerprint(abs_path)
                current_fingerprints[rel_path] = new_fp
                if new_fp["sha256"] != old_fp.get("sha256"):
                    modified.append(rel_path)

        unchanged = max(
            0, len(manifest.file_fingerprints) - len(modified) - len(deleted)
        )

        return ChangeSet(
            mode="git",
            added=sorted(added),
            modified=sorted(modified),
            deleted=sorted(deleted),
            unchanged=unchanged,
            current_fingerprints=current_fingerprints,
            current_commit=head_commit,
        )

    def detect(
        self,
        root_dir: str | Path,
        manifest: IndexManifest,
        mode: str = "auto",
    ) -> ChangeSet:
        """Detect changes using ``mode`` (``'auto'``, ``'fs'``, or ``'git'``)."""
        if mode == "fs":
            return self.detect_fs(root_dir, manifest)
        if mode == "git":
            return self.detect_git(root_dir, manifest)
        if mode == "auto":
            if manifest.last_indexed_commit and get_git_head(root_dir) is not None:
                return self.detect_git(root_dir, manifest)
            return self.detect_fs(root_dir, manifest)
        raise ValueError(f"Unsupported change detection mode: {mode!r}")


class IncrementalIndexer:
    """Orchestrates targeted AST parsing, chunking, and incremental index updates."""

    def __init__(
        self,
        root_dir: str | Path,
        index_dir: Optional[str | Path] = None,
        auto_compact_ratio: float = 0.35,
    ) -> None:
        self.root_dir = Path(root_dir).resolve()
        self.index_dir = (
            Path(index_dir)
            if index_dir is not None
            else self.root_dir / ".nous" / "index"
        )
        self.auto_compact_ratio = auto_compact_ratio
        self.detector = ChangeDetector()
        self.factory = ParserFactory()
        self.chunker = ASTChunker(str(self.root_dir))

    def _parse_and_chunk_files(
        self, rel_paths: list[str]
    ) -> tuple[list[CodeChunk], list[str]]:
        """Parse and AST-chunk ONLY the specified relative file paths.

        Returns ``(chunks, failed_rel_paths)``. Falls back to the native
        Tree-sitter / multi-language parser if RipEx fails on a file.
        """
        chunks: list[CodeChunk] = []
        failed: list[str] = []
        for rel_path in rel_paths:
            abs_path = os.path.realpath(str(self.root_dir / rel_path))
            parser = self.factory.get_parser_for_file(abs_path)
            if parser is None:
                continue
            try:
                with open(abs_path, "r", encoding="utf-8", errors="replace") as fh:
                    content = fh.read()
                try:
                    ast = parser.parse_file(abs_path, rel_path, content)
                except Exception as primary_exc:
                    fallback = self.factory.get_fallback_parser_for_file(abs_path)
                    if fallback is not None and fallback is not parser:
                        logger.info(
                            "Primary parser failed for %s (%s); falling back to %s",
                            rel_path,
                            primary_exc,
                            type(fallback).__name__,
                        )
                        ast = fallback.parse_file(abs_path, rel_path, content)
                    else:
                        raise primary_exc
                chunks.extend(self.chunker.chunk_file(ast))
            except Exception as exc:
                logger.warning("Incremental parse failed for %s: %s", rel_path, exc)
                failed.append(rel_path)
        return chunks, failed

    def update(
        self,
        mode: str = "auto",
        auto_compact: bool = True,
    ) -> IncrementalUpdateReport:
        """Detect changes and incrementally update the on-disk inverted index."""
        t0 = time.perf_counter()
        manifest_path = self.index_dir / "manifest.json"
        writer = InvertedIndexWriter(self.index_dir)

        if not manifest_path.is_file():
            # No existing index: perform an initial full build.
            empty_manifest = IndexManifest()
            changes = self.detector.detect_fs(self.root_dir, empty_manifest)
            chunks, failed_files = self._parse_and_chunk_files(changes.added)
            fingerprints = dict(changes.current_fingerprints)
            for rel_path in failed_files:
                fingerprints.pop(rel_path, None)
            manifest, stats = writer.append_chunks_with_stats(
                chunks,
                file_fingerprints=fingerprints,
                last_indexed_commit=changes.current_commit,
            )
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            report = IncrementalUpdateReport(
                mode="full",
                files_added=[p for p in changes.added if p not in set(failed_files)],
                files_modified=[],
                files_deleted=[],
                files_unchanged=0,
                docs_added=int(stats["docs_added"]),
                docs_tombstoned=0,
                terms_touched=int(stats["terms_touched"]),
                terms_untouched=0,
                touched_term_sample=list(stats["touched_terms"][:20]),
                compacted=False,
                elapsed_ms=elapsed_ms,
            )
            logger.info(
                "Incremental index initial full build: files=%d docs=%d terms=%d elapsed_ms=%.2f",
                len(report.files_added),
                report.docs_added,
                report.terms_touched,
                report.elapsed_ms,
            )
            return report

        manifest = IndexManifest.load(manifest_path)
        changes = self.detector.detect(self.root_dir, manifest, mode=mode)

        if not changes.added and not changes.modified and not changes.deleted:
            # Persist refreshed mtime metadata (e.g. after `touch` with identical content)
            # without rewriting any binary index files or touching any terms.
            if (
                changes.current_fingerprints != manifest.file_fingerprints
                or changes.current_commit != manifest.last_indexed_commit
            ):
                manifest.file_fingerprints = changes.current_fingerprints
                manifest.last_indexed_commit = changes.current_commit
                manifest.save(manifest_path)

            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            report = IncrementalUpdateReport(
                mode=changes.mode,
                files_added=[],
                files_modified=[],
                files_deleted=[],
                files_unchanged=changes.unchanged,
                docs_added=0,
                docs_tombstoned=0,
                terms_touched=0,
                terms_untouched=manifest.term_count,
                touched_term_sample=[],
                compacted=False,
                elapsed_ms=elapsed_ms,
            )
            logger.info(
                "Incremental index no-op: mode=%s unchanged=%d terms_untouched=%d elapsed_ms=%.2f",
                report.mode,
                report.files_unchanged,
                report.terms_untouched,
                report.elapsed_ms,
            )
            return report

        changed_files = changes.added + changes.modified
        new_chunks, failed_files = self._parse_and_chunk_files(changed_files)
        failed_set = set(failed_files)

        updated_fingerprints = dict(changes.current_fingerprints)
        for rel_path in failed_set:
            if rel_path in manifest.file_fingerprints:
                updated_fingerprints[rel_path] = dict(manifest.file_fingerprints[rel_path])
            else:
                updated_fingerprints.pop(rel_path, None)

        effective_added = [p for p in changes.added if p not in failed_set]
        effective_modified = [p for p in changes.modified if p not in failed_set]

        replace_files: set[str] = set()
        for rel_path in effective_modified + changes.deleted:
            replace_files.add(rel_path)
            replace_files.add(os.path.realpath(str(self.root_dir / rel_path)))

        updated_manifest, stats = writer.append_chunks_with_stats(
            new_chunks,
            replace_files=replace_files,
            file_fingerprints=updated_fingerprints,
            last_indexed_commit=changes.current_commit,
        )

        compacted = False
        if auto_compact and updated_manifest.doc_count > 0:
            tombstone_ratio = (
                len(updated_manifest.tombstones) / updated_manifest.doc_count
            )
            if tombstone_ratio >= self.auto_compact_ratio:
                updated_manifest = writer.compact()
                compacted = True

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        report = IncrementalUpdateReport(
            mode=changes.mode,
            files_added=effective_added,
            files_modified=effective_modified,
            files_deleted=changes.deleted,
            files_unchanged=changes.unchanged,
            docs_added=int(stats["docs_added"]),
            docs_tombstoned=int(stats["docs_tombstoned"]),
            terms_touched=int(stats["terms_touched"]),
            terms_untouched=int(stats["terms_untouched"]),
            touched_term_sample=list(stats["touched_terms"][:20]),
            compacted=compacted,
            elapsed_ms=elapsed_ms,
        )
        logger.info(
            "Incremental index update: mode=%s added=%d modified=%d deleted=%d "
            "unchanged=%d docs_added=%d docs_tombstoned=%d terms_touched=%d "
            "terms_untouched=%d compacted=%s elapsed_ms=%.2f",
            report.mode,
            len(report.files_added),
            len(report.files_modified),
            len(report.files_deleted),
            report.files_unchanged,
            report.docs_added,
            report.docs_tombstoned,
            report.terms_touched,
            report.terms_untouched,
            report.compacted,
            report.elapsed_ms,
        )
        return report


class IncrementalWatcher:
    """Stdlib polling watcher that triggers incremental re-indexing on file changes."""

    def __init__(
        self,
        indexer: IncrementalIndexer,
        interval_sec: float = 0.5,
        on_update: Optional[Callable[[IncrementalUpdateReport], None]] = None,
        mode: str = "auto",
        auto_compact: bool = True,
    ) -> None:
        self.indexer = indexer
        self.interval_sec = max(0.05, float(interval_sec))
        self.on_update = on_update
        self.mode = mode
        self.auto_compact = auto_compact
        self._stop_event = threading.Event()
        self._update_lock = threading.RLock()
        self._thread: Optional[threading.Thread] = None

    def poll_once(self) -> Optional[IncrementalUpdateReport]:
        """Run a single incremental check; invoke ``on_update`` if any files changed."""
        with self._update_lock:
            report = self.indexer.update(mode=self.mode, auto_compact=self.auto_compact)
        if report.files_added or report.files_modified or report.files_deleted:
            if self.on_update is not None:
                self.on_update(report)
            return report
        return None

    def _run_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                self.poll_once()
            except Exception as exc:
                logger.warning("IncrementalWatcher poll error: %s", exc)
            self._stop_event.wait(self.interval_sec)

    def start(self) -> None:
        """Start the background polling thread (idempotent if already running)."""
        if self._thread is not None and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(
            target=self._run_loop,
            name="nous-incremental-watcher",
            daemon=True,
        )
        self._thread.start()

    def stop(self, timeout: float = 5.0) -> None:
        """Signal the background polling thread to stop and wait for exit."""
        self._stop_event.set()
        if self._thread is not None:
            self._thread.join(timeout=timeout)
            self._thread = None

    def __enter__(self) -> IncrementalWatcher:
        self.start()
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self.stop()
