"""Persistent drop-in search engine backed by Nous's on-disk inverted index.

Replaces ``HybridSearchEngine`` while preserving all public attributes
(``root_dir``, ``chunker``, ``chunks``, ``symbols``, ``file_asts``) and
``SearchResponse`` / ``SearchResultItem`` return contracts.
"""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any, Dict, List, Optional

from app.parsers.symbol_types import ASTSymbol, FileAST
from app.retrieval.incremental import (
    IncrementalIndexer,
    IncrementalUpdateReport,
    get_git_head,
)
from app.retrieval.inverted_index import InvertedIndexReader, InvertedIndexWriter
from app.retrieval.storage import IndexManifest, compute_file_fingerprint
from app.search.chunker import ASTChunker, CodeChunk
from app.search.hybrid_search import SearchResponse, SearchResultItem


class PersistentSearchEngine:
    """Drop-in replacement for ``HybridSearchEngine`` with on-disk persistence."""

    def __init__(self, root_dir: str, index_dir: Optional[str] = None) -> None:
        self.root_dir = os.path.realpath(os.path.abspath(root_dir))
        self.index_dir = (
            Path(index_dir)
            if index_dir is not None
            else Path(self.root_dir) / ".nous" / "index"
        )
        self.chunker = ASTChunker(self.root_dir)
        self.chunks: List[CodeChunk] = []
        self.symbols: List[ASTSymbol] = []
        self.file_asts: Dict[str, FileAST] = {}
        self._reader: Optional[InvertedIndexReader] = None

    @property
    def reader(self) -> Optional[InvertedIndexReader]:
        """Return the currently open ``InvertedIndexReader``, if any."""
        return self._reader

    def index_repository(self, file_asts: Dict[str, FileAST]) -> IndexManifest:
        """Chunk ASTs, build the persistent on-disk index, and open a reader."""
        self.close()

        self.file_asts = file_asts
        self.chunks = self.chunker.chunk_repository(file_asts)
        self.symbols = []
        for ast in file_asts.values():
            self.symbols.extend(ast.symbols)

        file_fingerprints: dict[str, dict[str, Any]] = {}
        for file_path, ast in file_asts.items():
            if os.path.isfile(file_path):
                rel_key = ast.relative_path.replace("\\", "/")
                try:
                    file_fingerprints[rel_key] = compute_file_fingerprint(file_path)
                except OSError:
                    pass

        last_commit = get_git_head(self.root_dir)
        writer = InvertedIndexWriter(self.index_dir)
        manifest = writer.build(
            self.chunks,
            file_fingerprints=file_fingerprints,
            last_indexed_commit=last_commit,
        )
        self._reader = InvertedIndexReader.open(self.index_dir)
        return manifest

    def incremental_update(
        self,
        mode: str = "auto",
        auto_compact: bool = True,
    ) -> IncrementalUpdateReport:
        """Run an incremental update on disk and reload the active reader."""
        indexer = IncrementalIndexer(self.root_dir, index_dir=self.index_dir)
        report = indexer.update(mode=mode, auto_compact=auto_compact)
        self.load_existing_index()
        return report

    def compact(self) -> IndexManifest:
        """Compact the on-disk index to reclaim tombstones and reopen the reader."""
        self.close()
        writer = InvertedIndexWriter(self.index_dir)
        manifest = writer.compact()
        self._reader = InvertedIndexReader.open(self.index_dir)
        return manifest

    def load_existing_index(self) -> bool:
        """Open an existing on-disk index directly without re-parsing source files."""
        manifest_path = self.index_dir / "manifest.json"
        if not manifest_path.is_file():
            return False

        self.close()
        try:
            self._reader = InvertedIndexReader.open(self.index_dir)
            return True
        except Exception:
            self._reader = None
            return False

    def search(
        self,
        query: str,
        limit: int = 20,
        kind_filter: Optional[str] = None,
    ) -> SearchResponse:
        """Execute BM25 search against the on-disk inverted index."""
        q_stripped = query.strip()
        if not q_stripped:
            return SearchResponse(query=query, total_matches=0, results=[])

        if self._reader is None or self._reader.is_closed:
            if not self.load_existing_index():
                return SearchResponse(query=query, total_matches=0, results=[])

        assert self._reader is not None
        total_matches, hits = self._reader._bm25_search_with_total(
            query=q_stripped,
            limit=limit,
            kind_filter=kind_filter,
        )

        q_lower = q_stripped.lower()
        results: List[SearchResultItem] = []

        for score, doc in hits:
            sym_name = doc.get("symbol_name")
            rel_path = doc.get("relative_path") or ""
            file_path = doc.get("file_path") or ""
            content = doc.get("content") or ""
            snippet = "\n".join(content.splitlines()[:5])

            sym_lower = (sym_name or "").lower()
            rel_lower = rel_path.lower()
            if sym_lower and (
                sym_lower == q_lower
                or sym_lower.startswith(q_lower)
                or q_lower in sym_lower
            ):
                match_type = "exact_symbol"
            elif rel_lower and q_lower in rel_lower:
                match_type = "file_path"
            else:
                match_type = "semantic_chunk"

            node_id = doc.get("symbol_id") or file_path or doc.get("id", "")

            results.append(
                SearchResultItem(
                    id=doc.get("id", str(doc.get("doc_id", ""))),
                    symbol_name=sym_name,
                    symbol_kind=doc.get("symbol_kind") or "code_block",
                    file_path=file_path,
                    relative_path=rel_path,
                    start_line=int(doc.get("start_line", 1)),
                    end_line=int(doc.get("end_line", 1)),
                    matched_snippet=snippet,
                    context_header=doc.get("context_header") or "",
                    score=round(score, 4),
                    match_type=match_type,
                    node_id=node_id,
                )
            )

        return SearchResponse(
            query=query,
            total_matches=total_matches,
            results=results,
        )

    def close(self) -> None:
        """Close the active ``InvertedIndexReader`` and release mmap handles."""
        if self._reader is not None:
            self._reader.close()
            self._reader = None

    def __enter__(self) -> PersistentSearchEngine:
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self.close()

    def __del__(self) -> None:
        try:
            self.close()
        except Exception:
            pass
