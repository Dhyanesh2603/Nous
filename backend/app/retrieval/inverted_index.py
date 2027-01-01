"""Persistent on-disk inverted index and Okapi BM25 ranker for Nous.

Builds and queries a custom binary inverted index on disk (``manifest.json``,
``doc_store.idx``, ``doc_store.bin``, ``terms.dict``, ``terms.idx``,
``postings.bin``) using memory-mapped readers with zero off-the-shelf search
engine dependencies.
"""

from __future__ import annotations

import math
import os
import threading
import uuid
import weakref
from pathlib import Path
from typing import Any, Optional

from app.retrieval.storage import (
    DocStoreReader,
    DocStoreWriter,
    IndexManifest,
    Posting,
    PostingsReader,
    PostingsWriter,
    TermDictReader,
    TermDictWriter,
    TermEntry,
)
from app.retrieval.tokenizer import CodeTokenizer
from app.search.chunker import CodeChunk

_DIR_LOCKS_GUARD = threading.Lock()
_DIR_LOCKS: dict[Path, threading.RLock] = {}


def _get_dir_lock(index_dir: Path) -> threading.RLock:
    resolved = index_dir.resolve()
    with _DIR_LOCKS_GUARD:
        lock = _DIR_LOCKS.get(resolved)
        if lock is None:
            lock = threading.RLock()
            _DIR_LOCKS[resolved] = lock
        return lock


def _normalize_path_key(path: str) -> str:
    """Normalize a file path for cross-platform matching during incremental updates."""
    norm = os.path.realpath(path) if os.path.isabs(path) else os.path.normpath(path)
    return os.path.normcase(os.path.normpath(norm)).replace("\\", "/")


def _close_all_index_readers(index_dir: Path) -> None:
    """Release both InvertedIndexReader and SemanticIndex mmap handles on ``index_dir``."""
    InvertedIndexReader.close_all_for_dir(index_dir)
    try:
        from app.retrieval.semantic_index import SemanticIndex

        SemanticIndex.close_all_for_dir(index_dir)
    except Exception:
        pass


class InvertedIndexWriter:
    """Builds and incrementally updates an on-disk inverted index."""

    def __init__(self, index_dir: str | Path) -> None:
        self.index_dir = Path(index_dir)
        self.tokenizer = CodeTokenizer()

    def _chunk_to_record_and_terms(
        self, doc_id: int, chunk: CodeChunk
    ) -> tuple[dict[str, Any], dict[str, list[int]], int]:
        """Convert a ``CodeChunk`` into a doc_store dict, term positions, and token length."""
        parts: list[str] = []
        if chunk.symbol_name:
            parts.append(chunk.symbol_name)
        if chunk.relative_path:
            parts.append(chunk.relative_path)
        if chunk.context_header:
            parts.append(chunk.context_header)
        if chunk.content:
            parts.append(chunk.content)

        indexed_text = "\n".join(parts)
        term_positions = self.tokenizer.tokenize_with_positions(indexed_text)
        doc_len = sum(len(pos_list) for pos_list in term_positions.values())

        doc_record: dict[str, Any] = {
            "doc_id": doc_id,
            "id": chunk.id,
            "file_path": chunk.file_path,
            "relative_path": chunk.relative_path,
            "symbol_id": chunk.symbol_id,
            "symbol_name": chunk.symbol_name,
            "symbol_kind": chunk.symbol_kind,
            "start_line": chunk.start_line,
            "end_line": chunk.end_line,
            "context_header": chunk.context_header,
            "content": chunk.content,
            "tokens_estimate": chunk.tokens_estimate,
            "language": chunk.language,
            "doc_len": doc_len,
        }
        return doc_record, term_positions, doc_len

    def build(
        self,
        chunks: list[CodeChunk],
        file_fingerprints: dict[str, dict[str, Any]] | None = None,
        last_indexed_commit: Optional[str] = None,
    ) -> IndexManifest:
        """Build a complete on-disk inverted index from ``chunks``."""
        with _get_dir_lock(self.index_dir):
            self.index_dir.mkdir(parents=True, exist_ok=True)
            # Release any active mmap readers on this directory before overwriting
            # binary files (required on Windows to prevent OSError Errno 22).
            _close_all_index_readers(self.index_dir)

            postings_by_term: dict[str, list[Posting]] = {}
            file_to_doc_ids: dict[str, list[int]] = {}
            total_tokens = 0

            with DocStoreWriter(self.index_dir, append=False) as doc_writer:
                for doc_id, chunk in enumerate(chunks):
                    doc_record, term_positions, doc_len = self._chunk_to_record_and_terms(
                        doc_id, chunk
                    )
                    doc_writer.write_doc(doc_id, doc_record)
                    total_tokens += doc_len

                    file_key = (
                        os.path.realpath(chunk.file_path)
                        if os.path.isabs(chunk.file_path)
                        else chunk.file_path
                    )
                    file_to_doc_ids.setdefault(file_key, []).append(doc_id)

                    for term, positions in term_positions.items():
                        posting = Posting(doc_id=doc_id, tf=len(positions), positions=positions)
                        bucket = postings_by_term.get(term)
                        if bucket is None:
                            postings_by_term[term] = [posting]
                        else:
                            bucket.append(posting)

            sorted_terms = sorted(postings_by_term.keys())
            term_entries: list[TermEntry] = []

            with PostingsWriter(self.index_dir, append=False) as postings_writer:
                for term in sorted_terms:
                    postings_list = postings_by_term[term]
                    offset, byte_len = postings_writer.write_postings(postings_list)
                    term_entries.append(
                        TermEntry(
                            term=term,
                            doc_freq=len(postings_list),
                            postings_offset=offset,
                            postings_len=byte_len,
                        )
                    )

            with TermDictWriter(self.index_dir) as term_writer:
                for entry in term_entries:
                    term_writer.write_entry(entry)

            doc_count = len(chunks)
            avg_doc_len = (total_tokens / doc_count) if doc_count > 0 else 0.0

            manifest = IndexManifest(
                doc_count=doc_count,
                live_doc_count=doc_count,
                term_count=len(term_entries),
                avg_doc_len=avg_doc_len,
                total_tokens=total_tokens,
                next_doc_id=doc_count,
                tombstones=[],
                file_to_doc_ids=file_to_doc_ids,
                file_fingerprints=dict(file_fingerprints or {}),
                last_indexed_commit=last_indexed_commit,
                lexical_generation=uuid.uuid4().hex,
            )
            manifest.save(self.index_dir / "manifest.json")
            return manifest

    def append_chunks_with_stats(
        self,
        chunks: list[CodeChunk],
        replace_files: set[str] | None = None,
        file_fingerprints: dict[str, dict[str, Any]] | None = None,
        last_indexed_commit: Optional[str] = None,
    ) -> tuple[IndexManifest, dict[str, Any]]:
        """Incrementally append new/updated chunks and return ``(manifest, stats)``.

        Any existing documents belonging to files in ``replace_files`` (or the
        ``file_path``s of incoming ``chunks``) are tombstoned in ``manifest.json``,
        new documents are appended with monotonically increasing ``doc_id``s,
        affected term postings are merged and appended to ``postings.bin``, and
        ``terms.dict`` / ``manifest.json`` are updated atomically.
        """
        manifest_path = self.index_dir / "manifest.json"
        if not manifest_path.exists():
            manifest = self.build(
                chunks,
                file_fingerprints=file_fingerprints,
                last_indexed_commit=last_indexed_commit,
            )
            touched_terms: list[str] = []
            with TermDictReader(self.index_dir) as term_reader:
                touched_terms = [entry.term for entry in term_reader.iter_entries()]
            return manifest, {
                "docs_added": manifest.doc_count,
                "docs_tombstoned": 0,
                "terms_touched": manifest.term_count,
                "terms_untouched": 0,
                "touched_terms": touched_terms,
            }

        with _get_dir_lock(self.index_dir):
            manifest = IndexManifest.load(manifest_path)

            # Determine which existing files are being replaced.
            replace_raw: set[str] = set(replace_files or set())
            for chunk in chunks:
                replace_raw.add(chunk.file_path)
            replace_norm = {_normalize_path_key(p) for p in replace_raw}

            tombstones_set: set[int] = set(manifest.tombstones)
            newly_tombstoned: set[int] = set()
            updated_file_to_doc_ids: dict[str, list[int]] = {}

            for existing_file, doc_ids in manifest.file_to_doc_ids.items():
                if (
                    existing_file in replace_raw
                    or _normalize_path_key(existing_file) in replace_norm
                ):
                    for old_id in doc_ids:
                        if old_id not in tombstones_set:
                            newly_tombstoned.add(old_id)
                            tombstones_set.add(old_id)
                else:
                    updated_file_to_doc_ids[existing_file] = list(doc_ids)

            # Prepare new documents and their per-term postings in memory first.
            next_doc_id = manifest.next_doc_id
            new_docs: list[tuple[int, dict[str, Any]]] = []
            new_postings_by_term: dict[str, list[Posting]] = {}
            added_tokens = 0

            for chunk in chunks:
                doc_id = next_doc_id
                next_doc_id += 1

                doc_record, term_positions, doc_len = self._chunk_to_record_and_terms(
                    doc_id, chunk
                )
                new_docs.append((doc_id, doc_record))
                added_tokens += doc_len

                file_key = (
                    os.path.realpath(chunk.file_path)
                    if os.path.isabs(chunk.file_path)
                    else chunk.file_path
                )
                updated_file_to_doc_ids.setdefault(file_key, []).append(doc_id)

                for term, positions in term_positions.items():
                    posting = Posting(doc_id=doc_id, tf=len(positions), positions=positions)
                    bucket = new_postings_by_term.get(term)
                    if bucket is None:
                        new_postings_by_term[term] = [posting]
                    else:
                        bucket.append(posting)

            # Read phase: read doc_lens of newly tombstoned docs and existing postings
            # for affected terms, closing all mmap readers BEFORE writing any files
            # (required on Windows to avoid PermissionError).
            removed_tokens = 0
            if newly_tombstoned:
                with DocStoreReader(self.index_dir) as doc_reader:
                    for old_id in newly_tombstoned:
                        old_doc = doc_reader.get_doc(old_id)
                        if old_doc is not None:
                            removed_tokens += int(old_doc.get("doc_len", 0))

            existing_entries: dict[str, TermEntry] = {}
            merged_postings_by_term: dict[str, list[Posting]] = {}

            with TermDictReader(self.index_dir) as term_reader:
                for entry in term_reader.iter_entries():
                    existing_entries[entry.term] = entry

            if new_postings_by_term:
                with PostingsReader(self.index_dir) as postings_reader:
                    for term, new_list in new_postings_by_term.items():
                        old_entry = existing_entries.get(term)
                        if old_entry is not None:
                            old_list = postings_reader.read_postings(
                                old_entry.postings_offset, old_entry.postings_len
                            )
                            # Drop tombstoned postings while merging affected terms.
                            live_old = [p for p in old_list if p.doc_id not in tombstones_set]
                            merged_postings_by_term[term] = live_old + new_list
                        else:
                            merged_postings_by_term[term] = list(new_list)

            touched_terms = sorted(merged_postings_by_term.keys())
            terms_touched = len(touched_terms)
            terms_untouched = sum(
                1 for term in existing_entries if term not in merged_postings_by_term
            )

            # Write phase: release any active mmap readers on this directory first,
            # then append new docs, append merged postings, and rewrite terms.dict.
            _close_all_index_readers(self.index_dir)

            if new_docs:
                with DocStoreWriter(self.index_dir, append=True) as doc_writer:
                    for doc_id, doc_record in new_docs:
                        doc_writer.write_doc(doc_id, doc_record)

            if merged_postings_by_term:
                with PostingsWriter(self.index_dir, append=True) as postings_writer:
                    for term, merged_list in merged_postings_by_term.items():
                        offset, byte_len = postings_writer.write_postings(merged_list)
                        existing_entries[term] = TermEntry(
                            term=term,
                            doc_freq=len(merged_list),
                            postings_offset=offset,
                            postings_len=byte_len,
                        )

                with TermDictWriter(self.index_dir) as term_writer:
                    term_writer.write_entries(existing_entries.values())

            doc_count = manifest.doc_count + len(new_docs)
            live_doc_count = max(0, doc_count - len(tombstones_set))
            total_tokens = max(0, manifest.total_tokens - removed_tokens + added_tokens)
            avg_doc_len = (total_tokens / live_doc_count) if live_doc_count > 0 else 0.0

            updated_fingerprints = (
                dict(file_fingerprints)
                if file_fingerprints is not None
                else dict(manifest.file_fingerprints)
            )
            updated_commit = (
                last_indexed_commit
                if last_indexed_commit is not None
                else manifest.last_indexed_commit
            )
            new_generation = (
                uuid.uuid4().hex
                if (new_docs or newly_tombstoned)
                else manifest.lexical_generation
            )

            updated_manifest = IndexManifest(
                doc_count=doc_count,
                live_doc_count=live_doc_count,
                term_count=len(existing_entries),
                avg_doc_len=avg_doc_len,
                total_tokens=total_tokens,
                next_doc_id=next_doc_id,
                tombstones=sorted(tombstones_set),
                file_to_doc_ids=updated_file_to_doc_ids,
                file_fingerprints=updated_fingerprints,
                last_indexed_commit=updated_commit,
                lexical_generation=new_generation,
            )
            updated_manifest.save(manifest_path)

            stats: dict[str, Any] = {
                "docs_added": len(new_docs),
                "docs_tombstoned": len(newly_tombstoned),
                "terms_touched": terms_touched,
                "terms_untouched": terms_untouched,
                "touched_terms": touched_terms,
            }
            return updated_manifest, stats

    def append_chunks(
        self,
        chunks: list[CodeChunk],
        replace_files: set[str] | None = None,
        file_fingerprints: dict[str, dict[str, Any]] | None = None,
        last_indexed_commit: Optional[str] = None,
    ) -> IndexManifest:
        """Incrementally append new/updated chunks to an existing on-disk index."""
        manifest, _ = self.append_chunks_with_stats(
            chunks,
            replace_files=replace_files,
            file_fingerprints=file_fingerprints,
            last_indexed_commit=last_indexed_commit,
        )
        return manifest

    def compact(self) -> IndexManifest:
        """Rewrite the index from live documents only, reclaiming tombstones and dead bytes."""
        with _get_dir_lock(self.index_dir):
            manifest_path = self.index_dir / "manifest.json"
            manifest = IndexManifest.load(manifest_path)
            tombstones = set(manifest.tombstones)

            live_chunks: list[CodeChunk] = []
            with DocStoreReader(self.index_dir) as doc_reader:
                for doc_id, doc in doc_reader.iter_docs():
                    if doc_id in tombstones:
                        continue
                    live_chunks.append(
                        CodeChunk(
                            id=str(doc.get("id", f"doc::{doc_id}")),
                            file_path=str(doc.get("file_path", "")),
                            relative_path=str(doc.get("relative_path", "")),
                            symbol_id=doc.get("symbol_id"),
                            symbol_name=doc.get("symbol_name"),
                            symbol_kind=doc.get("symbol_kind"),
                            start_line=int(doc.get("start_line", 1)),
                            end_line=int(doc.get("end_line", 1)),
                            context_header=str(doc.get("context_header", "")),
                            content=str(doc.get("content", "")),
                            tokens_estimate=int(doc.get("tokens_estimate", 0)),
                            language=str(doc.get("language", "unknown")),
                        )
                    )

            # Ensure all readers are closed before build() overwrites binary files.
            _close_all_index_readers(self.index_dir)
            return self.build(
                live_chunks,
                file_fingerprints=manifest.file_fingerprints,
                last_indexed_commit=manifest.last_indexed_commit,
            )


class InvertedIndexReader:
    """Memory-mapped reader and Okapi BM25 search engine over an on-disk index."""

    _registry_lock = threading.Lock()
    _active_readers: dict[Path, weakref.WeakSet[InvertedIndexReader]] = {}

    def __init__(self, index_dir: str | Path) -> None:
        self.index_dir = Path(index_dir)
        self._resolved_dir = self.index_dir.resolve()
        self.manifest = IndexManifest.load(self.index_dir / "manifest.json")
        self._tombstones: set[int] = set(self.manifest.tombstones)
        self.tokenizer = CodeTokenizer()
        self._closed = False
        self._lock = threading.RLock()

        self.doc_store: Optional[DocStoreReader] = None
        self.term_dict: Optional[TermDictReader] = None
        self.postings: Optional[PostingsReader] = None

        try:
            self.doc_store = DocStoreReader(self.index_dir)
            self.term_dict = TermDictReader(self.index_dir)
            self.postings = PostingsReader(self.index_dir)
        except Exception:
            self.close()
            raise

        with self._registry_lock:
            bucket = self._active_readers.get(self._resolved_dir)
            if bucket is None:
                bucket = weakref.WeakSet()
                self._active_readers[self._resolved_dir] = bucket
            bucket.add(self)

    @property
    def is_closed(self) -> bool:
        """Return ``True`` if this reader's mmap handles have been closed."""
        return self._closed

    @classmethod
    def close_all_for_dir(cls, index_dir: str | Path) -> None:
        """Close all live ``InvertedIndexReader`` instances mapped to ``index_dir``."""
        resolved = Path(index_dir).resolve()
        with cls._registry_lock:
            bucket = cls._active_readers.pop(resolved, None)
            readers = list(bucket) if bucket is not None else []
        for reader in readers:
            reader.close()

    @classmethod
    def open(cls, index_dir: str | Path) -> InvertedIndexReader:
        """Open an existing on-disk inverted index via memory-mapped readers."""
        return cls(index_dir)

    def close(self) -> None:
        """Close all underlying mmap readers cleanly (required on Windows)."""
        with self._lock:
            if self._closed:
                return
            self._closed = True
            if self.postings is not None:
                self.postings.close()
                self.postings = None
            if self.term_dict is not None:
                self.term_dict.close()
                self.term_dict = None
            if self.doc_store is not None:
                self.doc_store.close()
                self.doc_store = None
        with self._registry_lock:
            bucket = self._active_readers.get(self._resolved_dir)
            if bucket is not None:
                bucket.discard(self)
                if len(bucket) == 0:
                    self._active_readers.pop(self._resolved_dir, None)

    def __enter__(self) -> InvertedIndexReader:
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self.close()

    def get_postings(self, term: str) -> list[Posting]:
        """Look up ``term`` via binary search on ``terms.dict`` and return live postings."""
        with self._lock:
            if self._closed or self.term_dict is None or self.postings is None:
                return []
            entry = self.term_dict.lookup(term)
            if entry is None:
                return []
            raw_postings = self.postings.read_postings(
                entry.postings_offset, entry.postings_len
            )
            if not self._tombstones:
                return raw_postings
            return [p for p in raw_postings if p.doc_id not in self._tombstones]

    def get_document(self, doc_id: int) -> Optional[dict[str, Any]]:
        """Fetch a live document record by ``doc_id`` from ``doc_store.bin`` via mmap."""
        with self._lock:
            if self._closed or self.doc_store is None:
                return None
            if doc_id in self._tombstones:
                return None
            return self.doc_store.get_doc(doc_id)

    def _bm25_search_with_total(
        self,
        query: str,
        limit: int = 20,
        kind_filter: Optional[str] = None,
        k1: float = 1.2,
        b: float = 0.75,
    ) -> tuple[int, list[tuple[float, dict[str, Any]]]]:
        """Execute Okapi BM25 search and return ``(total_matches, top_results)``."""
        with self._lock:
            return self._bm25_search_with_total_locked(
                query=query,
                limit=limit,
                kind_filter=kind_filter,
                k1=k1,
                b=b,
            )

    def _bm25_search_with_total_locked(
        self,
        query: str,
        limit: int = 20,
        kind_filter: Optional[str] = None,
        k1: float = 1.2,
        b: float = 0.75,
    ) -> tuple[int, list[tuple[float, dict[str, Any]]]]:
        q_stripped = query.strip()
        if (
            not q_stripped
            or limit <= 0
            or self._closed
            or self.manifest.live_doc_count <= 0
        ):
            return 0, []

        raw_tokens = self.tokenizer.tokenize(q_stripped)
        if not raw_tokens:
            return 0, []

        # Preserve order while deduplicating query terms for standard BM25 summation.
        query_terms = list(dict.fromkeys(raw_tokens))

        n_docs = self.manifest.live_doc_count
        avg_dl = self.manifest.avg_doc_len if self.manifest.avg_doc_len > 0.0 else 1.0

        scores: dict[int, float] = {}
        doc_cache: dict[int, dict[str, Any]] = {}

        for term in query_terms:
            postings = self.get_postings(term)
            if not postings:
                continue

            df = len(postings)
            idf = math.log(1.0 + (n_docs - df + 0.5) / (df + 0.5))

            for posting in postings:
                doc_id = posting.doc_id
                doc = doc_cache.get(doc_id)
                if doc is None:
                    fetched = self.get_document(doc_id)
                    if fetched is None:
                        continue
                    doc = fetched
                    doc_cache[doc_id] = doc

                if kind_filter and doc.get("symbol_kind") != kind_filter:
                    continue

                dl = float(doc.get("doc_len", 0))
                tf = float(posting.tf)
                denom = tf + k1 * (1.0 - b + b * (dl / avg_dl))
                if denom <= 0.0:
                    continue

                term_score = idf * (tf * (k1 + 1.0)) / denom
                scores[doc_id] = scores.get(doc_id, 0.0) + term_score

        if not scores:
            return 0, []

        q_lower = q_stripped.lower()
        ranked: list[tuple[float, int, dict[str, Any]]] = []

        for doc_id, base_score in scores.items():
            doc = doc_cache[doc_id]
            sym_name = (doc.get("symbol_name") or "").lower()
            rel_path = (doc.get("relative_path") or "").lower()

            boost = 1.0
            if sym_name:
                if sym_name == q_lower:
                    boost *= 3.0
                elif sym_name.startswith(q_lower):
                    boost *= 2.0
                elif q_lower in sym_name:
                    boost *= 1.5

            if rel_path and q_lower in rel_path:
                boost *= 1.25

            final_score = base_score * boost
            ranked.append((final_score, doc_id, doc))

        # Sort descending by score, tie-breaking deterministically by ascending doc_id.
        ranked.sort(key=lambda item: (-item[0], item[1]))
        total_matches = len(ranked)
        top_hits = [(score, doc) for score, _, doc in ranked[:limit]]
        return total_matches, top_hits

    def bm25_search(
        self,
        query: str,
        limit: int = 20,
        kind_filter: Optional[str] = None,
        k1: float = 1.2,
        b: float = 0.75,
    ) -> list[tuple[float, dict[str, Any]]]:
        """Run Okapi BM25 ranking over on-disk postings with calibrated symbol boosts."""
        _, results = self._bm25_search_with_total(
            query=query,
            limit=limit,
            kind_filter=kind_filter,
            k1=k1,
            b=b,
        )
        return results
