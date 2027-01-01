"""Persistent on-disk Repository Memory Store (Phase 8).

Stores durable Architecture, Decision (ADR), Bug, and Development memories in
``<repo_root>/.nous/memory/memories.json`` with atomic writes and code-aware
lexical + file/symbol linkage + optional semantic similarity search.
"""

from __future__ import annotations

import contextlib
import json
import logging
import math
import os
from pathlib import Path
import tempfile
import threading
from typing import Any, Iterator, Iterable, Optional

from app.memory.models import (
    MemoryCreateRequest,
    MemoryQueryResult,
    MemoryRecord,
    MemoryType,
    MemoryUpdateRequest,
    utc_now_iso,
)
from app.retrieval.tokenizer import CodeTokenizer

logger = logging.getLogger(__name__)

MEMORY_SCHEMA_VERSION = 1


def _norm_path(path: str) -> str:
    p = path.strip().replace("\\", "/")
    while p.startswith("./"):
        p = p[2:]
    if p == "." or p.strip("/") == "":
        return ""
    return p.lower()


def _norm_symbol(symbol: str) -> str:
    s = symbol.strip().lower()
    while s.endswith("()"):
        s = s[:-2].rstrip()
    return s


def _path_matches(a: str, b: str) -> bool:
    if not a or not b:
        return False
    return a == b or a.endswith("/" + b) or b.endswith("/" + a)


def _stat_sig(path: Path) -> Optional[tuple[int, int, int]]:
    try:
        st = path.stat()
    except OSError:
        return None
    return (st.st_mtime_ns, st.st_size, st.st_ino)


class RepositoryMemoryStore:
    """Thread-safe and process-safe persistent store for long-term repository intelligence."""

    def __init__(
        self,
        repo_root: str | Path,
        memory_dir: str | Path | None = None,
    ) -> None:
        self.repo_root = Path(repo_root).resolve()
        if memory_dir is not None:
            self.memory_dir = Path(memory_dir).resolve()
        else:
            self.memory_dir = self.repo_root / ".nous" / "memory"
        self.store_path = self.memory_dir / "memories.json"
        self._lock_path = self.memory_dir / ".memories.lock"
        self._tokenizer = CodeTokenizer()
        self._lock = threading.RLock()
        self._records: dict[str, MemoryRecord] = {}
        self._fingerprints: dict[str, str] = {}
        self._last_stat: Optional[tuple[int, int, int]] = None
        self._corrupt: bool = False
        self.reload()

    # --------------------------------------------------------------- persistence

    @contextlib.contextmanager
    def _file_lock(self) -> Iterator[None]:
        self.memory_dir.mkdir(parents=True, exist_ok=True)
        with open(self._lock_path, "a+", encoding="utf-8") as lock_fh:
            if os.name == "nt":
                import msvcrt

                lock_fh.seek(0)
                msvcrt.locking(lock_fh.fileno(), msvcrt.LK_LOCK, 1)
                try:
                    yield
                finally:
                    lock_fh.seek(0)
                    msvcrt.locking(lock_fh.fileno(), msvcrt.LK_UNLCK, 1)
            else:
                import fcntl

                fcntl.flock(lock_fh.fileno(), fcntl.LOCK_EX)
                try:
                    yield
                finally:
                    fcntl.flock(lock_fh.fileno(), fcntl.LOCK_UN)

    def _reload_if_changed_locked(self) -> None:
        current_stat = _stat_sig(self.store_path)
        if current_stat == self._last_stat:
            return
        self._reload_locked()

    def _reload_locked(self) -> None:
        if not self.store_path.is_file():
            self._records.clear()
            self._fingerprints.clear()
            self._last_stat = None
            self._corrupt = False
            return
        try:
            raw_text = self.store_path.read_text(encoding="utf-8")
            raw = json.loads(raw_text)
        except (OSError, ValueError) as exc:
            logger.warning("[RepositoryMemoryStore] Failed reading %s: %s", self.store_path, exc)
            self._corrupt = True
            return
        if not isinstance(raw, dict):
            logger.warning("[RepositoryMemoryStore] Invalid root JSON type in %s", self.store_path)
            self._corrupt = True
            return
        items = raw.get("memories", [])
        if not isinstance(items, list):
            logger.warning("[RepositoryMemoryStore] Invalid 'memories' field in %s", self.store_path)
            self._corrupt = True
            return

        new_records: dict[str, MemoryRecord] = {}
        new_fingerprints: dict[str, str] = {}
        for item in items:
            try:
                rec = MemoryRecord.model_validate(item)
            except Exception as exc:
                logger.warning("[RepositoryMemoryStore] Skipping invalid memory record: %s", exc)
                continue
            new_records[rec.id] = rec
            if rec.fingerprint:
                new_fingerprints[rec.fingerprint] = rec.id

        self._records = new_records
        self._fingerprints = new_fingerprints
        self._last_stat = _stat_sig(self.store_path)
        self._corrupt = False

    def reload(self) -> None:
        with self._lock:
            self._reload_locked()

    def _save_records_locked(self, records: dict[str, MemoryRecord]) -> None:
        if self._corrupt and self.store_path.is_file():
            raise RuntimeError(
                f"Refusing to overwrite unreadable/corrupt memory store: {self.store_path}"
            )
        self.memory_dir.mkdir(parents=True, exist_ok=True)
        payload = {
            "version": MEMORY_SCHEMA_VERSION,
            "repo_root": str(self.repo_root),
            "count": len(records),
            "memories": [
                rec.model_dump()
                for rec in sorted(
                    records.values(),
                    key=lambda r: (r.updated_at, r.id),
                    reverse=True,
                )
            ],
        }
        fd, tmp_name = tempfile.mkstemp(prefix="memories_", suffix=".tmp", dir=str(self.memory_dir))
        try:
            with os.fdopen(fd, "w", encoding="utf-8") as fh:
                json.dump(payload, fh, indent=2, ensure_ascii=False)
                fh.flush()
                os.fsync(fh.fileno())
            os.replace(tmp_name, self.store_path)
            self._last_stat = _stat_sig(self.store_path)
            self._corrupt = False
        except Exception:
            try:
                os.unlink(tmp_name)
            except OSError:
                pass
            raise

    def _save_locked(self) -> None:
        self._save_records_locked(self._records)

    # ---------------------------------------------------------------------- CRUD

    def _build_record(self, record: MemoryRecord | MemoryCreateRequest) -> MemoryRecord:
        if isinstance(record, MemoryCreateRequest):
            return MemoryRecord(
                memory_type=record.memory_type,
                title=record.title.strip(),
                content=record.content.strip(),
                rationale=record.rationale,
                alternatives=list(record.alternatives),
                tradeoffs=list(record.tradeoffs),
                root_cause=record.root_cause,
                fix_summary=record.fix_summary,
                linked_files=[f.strip().replace("\\", "/") for f in record.linked_files if f.strip()],
                linked_symbols=[s.strip() for s in record.linked_symbols if s.strip()],
                tags=[t.strip().lower() for t in record.tags if t.strip()],
                source=record.source,
                confidence=record.confidence,
                metadata=dict(record.metadata),
            )
        rec = record.model_copy(deep=True)
        rec.linked_files = [f.strip().replace("\\", "/") for f in rec.linked_files if f.strip()]
        rec.linked_symbols = [s.strip() for s in rec.linked_symbols if s.strip()]
        rec.tags = [t.strip().lower() for t in rec.tags if t.strip()]
        return rec

    def add_if_absent(self, record: MemoryRecord | MemoryCreateRequest) -> tuple[MemoryRecord, bool]:
        """Atomically persist ``record`` unless its fingerprint already exists.

        Returns ``(record, was_added)``.
        """
        with self._lock:
            with self._file_lock():
                self._reload_if_changed_locked()
                rec = self._build_record(record)

                if rec.fingerprint and rec.fingerprint in self._fingerprints:
                    existing_id = self._fingerprints[rec.fingerprint]
                    if existing_id in self._records:
                        return self._records[existing_id].model_copy(deep=True), False

                next_records = dict(self._records)
                next_fingerprints = dict(self._fingerprints)
                prev = next_records.get(rec.id)
                if prev is not None and prev.fingerprint and prev.fingerprint != rec.fingerprint:
                    if next_fingerprints.get(prev.fingerprint) == rec.id:
                        del next_fingerprints[prev.fingerprint]

                next_records[rec.id] = rec
                if rec.fingerprint:
                    next_fingerprints[rec.fingerprint] = rec.id
                self._save_records_locked(next_records)
                self._records = next_records
                self._fingerprints = next_fingerprints
                return rec.model_copy(deep=True), True

    def add(self, record: MemoryRecord | MemoryCreateRequest) -> MemoryRecord:
        saved, _ = self.add_if_absent(record)
        return saved

    def has_fingerprint(self, fingerprint: str) -> bool:
        with self._lock:
            self._reload_if_changed_locked()
            return fingerprint in self._fingerprints

    def get(self, memory_id: str) -> Optional[MemoryRecord]:
        with self._lock:
            self._reload_if_changed_locked()
            rec = self._records.get(memory_id)
            return rec.model_copy(deep=True) if rec is not None else None

    def update(self, memory_id: str, patch: MemoryUpdateRequest) -> Optional[MemoryRecord]:
        with self._lock:
            with self._file_lock():
                self._reload_if_changed_locked()
                existing = self._records.get(memory_id)
                if existing is None:
                    return None
                nullable_fields = {"rationale", "root_cause", "fix_summary"}
                raw_updates = patch.model_dump(exclude_unset=True)
                updates: dict[str, Any] = {}
                for key, val in raw_updates.items():
                    if val is None and key not in nullable_fields:
                        continue
                    updates[key] = val
                if "linked_files" in updates:
                    updates["linked_files"] = [
                        f.strip().replace("\\", "/") for f in updates["linked_files"] if f.strip()
                    ]
                if "linked_symbols" in updates:
                    updates["linked_symbols"] = [
                        s.strip() for s in updates["linked_symbols"] if s.strip()
                    ]
                if "tags" in updates:
                    updates["tags"] = [t.strip().lower() for t in updates["tags"] if t.strip()]
                updates["updated_at"] = utc_now_iso()
                merged = {**existing.model_dump(), **updates}
                updated = MemoryRecord.model_validate(merged)

                next_records = dict(self._records)
                next_records[memory_id] = updated
                self._save_records_locked(next_records)
                self._records = next_records
                return updated.model_copy(deep=True)

    def delete(self, memory_id: str) -> bool:
        with self._lock:
            with self._file_lock():
                self._reload_if_changed_locked()
                if memory_id not in self._records:
                    return False
                next_records = dict(self._records)
                next_fingerprints = dict(self._fingerprints)
                rec = next_records.pop(memory_id)
                if rec.fingerprint and next_fingerprints.get(rec.fingerprint) == memory_id:
                    del next_fingerprints[rec.fingerprint]
                self._save_records_locked(next_records)
                self._records = next_records
                self._fingerprints = next_fingerprints
                return True

    def list_all(
        self,
        memory_type: Optional[MemoryType] = None,
        file_filter: Optional[str] = None,
        symbol_filter: Optional[str] = None,
    ) -> list[MemoryRecord]:
        with self._lock:
            self._reload_if_changed_locked()
            records = list(self._records.values())

        has_file_filter = file_filter is not None and bool(file_filter.strip())
        norm_file = _norm_path(file_filter) if has_file_filter and file_filter is not None else None
        norm_sym = _norm_symbol(symbol_filter) if symbol_filter and symbol_filter.strip() else None

        filtered: list[MemoryRecord] = []
        for rec in records:
            if memory_type and rec.memory_type != memory_type:
                continue
            if has_file_filter and not any(
                _path_matches(norm_file or "", _norm_path(f)) for f in rec.linked_files
            ):
                continue
            if norm_sym and not any(
                norm_sym == _norm_symbol(s) or norm_sym in _norm_symbol(s)
                for s in rec.linked_symbols
            ):
                continue
            filtered.append(rec.model_copy(deep=True))

        filtered.sort(key=lambda r: (r.updated_at, r.id), reverse=True)
        return filtered

    def count(self) -> int:
        with self._lock:
            self._reload_if_changed_locked()
            return len(self._records)

    def stats(self) -> dict[str, Any]:
        with self._lock:
            self._reload_if_changed_locked()
            by_type: dict[str, int] = {
                "architecture": 0,
                "decision": 0,
                "bug": 0,
                "development": 0,
            }
            by_source: dict[str, int] = {"user": 0, "agent": 0, "auto_mined": 0}
            for rec in self._records.values():
                by_type[rec.memory_type] = by_type.get(rec.memory_type, 0) + 1
                by_source[rec.source] = by_source.get(rec.source, 0) + 1
            return {
                "total": len(self._records),
                "by_type": by_type,
                "by_source": by_source,
                "store_path": str(self.store_path),
            }

    # ------------------------------------------------------------------ search

    def search(
        self,
        query: str = "",
        memory_type: Optional[MemoryType] = None,
        files: Optional[Iterable[str]] = None,
        symbols: Optional[Iterable[str]] = None,
        limit: int = 10,
    ) -> list[MemoryQueryResult]:
        """Rank memories by BM25-style code token overlap + file/symbol linkage."""
        if limit <= 0:
            return []
        with self._lock:
            self._reload_if_changed_locked()
            candidates = [
                r.model_copy(deep=True)
                for r in self._records.values()
                if memory_type is None or r.memory_type == memory_type
            ]
        if not candidates:
            return []

        q_clean = query.strip()
        q_tokens = self._tokenizer.tokenize(q_clean) if q_clean else []
        q_token_set = set(q_tokens)
        target_files = {nf for f in (files or []) if f and (nf := _norm_path(f))}
        target_symbols = {ns for s in (symbols or []) if s and (ns := _norm_symbol(s))}

        # If no query or context filters, return most recent memories directly.
        if not q_token_set and not target_files and not target_symbols:
            candidates.sort(key=lambda r: (r.updated_at, r.confidence), reverse=True)
            return [
                MemoryQueryResult(
                    record=rec,
                    score=round(rec.confidence, 4),
                    match_reason=f"recent {rec.memory_type} memory",
                )
                for rec in candidates[:limit]
            ]

        # Precompute token bags & DF for IDF weighting across memory corpus.
        doc_tokens: list[list[str]] = [
            self._tokenizer.tokenize(rec.searchable_text()) for rec in candidates
        ]
        n_docs = len(candidates)
        avg_dl = sum(len(t) for t in doc_tokens) / max(n_docs, 1)
        df: dict[str, int] = {}
        for toks in doc_tokens:
            for tok in set(toks):
                df[tok] = df.get(tok, 0) + 1

        k1, b = 1.2, 0.75
        scored: list[MemoryQueryResult] = []
        q_lower = q_clean.lower()

        for rec, toks in zip(candidates, doc_tokens):
            reasons: list[str] = []
            score = 0.0

            # 1. BM25 lexical signal over title + content + rationale + tags
            if q_token_set and toks:
                dl = len(toks)
                tf_map: dict[str, int] = {}
                for t in toks:
                    if t in q_token_set:
                        tf_map[t] = tf_map.get(t, 0) + 1
                bm25 = 0.0
                for t, tf in tf_map.items():
                    term_df = df.get(t, 0)
                    idf = math.log(1.0 + (n_docs - term_df + 0.5) / (term_df + 0.5))
                    bm25 += idf * (tf * (k1 + 1.0)) / (
                        tf + k1 * (1.0 - b + b * (dl / max(avg_dl, 1.0)))
                    )
                if bm25 > 0:
                    score += bm25
                    reasons.append(f"lexical({len(tf_map)}/{len(q_token_set)} terms)")

                if q_lower and q_lower in rec.title.lower():
                    score += 4.0
                    reasons.append("title match")
                elif q_lower and q_lower in rec.content.lower():
                    score += 2.0
                    reasons.append("exact phrase")

            # 2. Direct file linkage signal
            if target_files and rec.linked_files:
                rec_files = {nf for f in rec.linked_files if (nf := _norm_path(f))}
                file_hits = [
                    rf
                    for rf in rec_files
                    if any(_path_matches(tf, rf) for tf in target_files)
                ]
                if file_hits:
                    score += 5.0 * min(len(file_hits), 3)
                    reasons.append(f"linked_file({file_hits[0]})")

            # 3. Direct symbol linkage signal
            if target_symbols and rec.linked_symbols:
                rec_syms = {ns for s in rec.linked_symbols if (ns := _norm_symbol(s))}
                sym_hits = [rs for rs in rec_syms if rs in target_symbols]
                if sym_hits:
                    score += 6.0 * min(len(sym_hits), 3)
                    reasons.append(f"linked_symbol({sym_hits[0]})")

            # 4. Priority weight for curated architecture & decision records
            if score > 0:
                type_boost = 1.15 if rec.memory_type in ("architecture", "decision") else 1.0
                final_score = round(score * type_boost * max(rec.confidence, 0.2), 4)
                scored.append(
                    MemoryQueryResult(
                        record=rec,
                        score=final_score,
                        match_reason=" + ".join(reasons) or rec.memory_type,
                    )
                )

        scored.sort(key=lambda item: (item.score, item.record.updated_at), reverse=True)
        return scored[:limit]

    def for_context(
        self,
        files: Iterable[str],
        symbols: Iterable[str],
        query: str = "",
        limit: int = 8,
    ) -> list[MemoryQueryResult]:
        """Retrieve memories most relevant to an active Context Compiler or Q&A task."""
        return self.search(
            query=query,
            files=list(files),
            symbols=list(symbols),
            limit=limit,
        )
