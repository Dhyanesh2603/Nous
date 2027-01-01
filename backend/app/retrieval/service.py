"""Unified retrieval facade used by FastAPI routers (Phase 7).

Coordinates the persistent inverted index, lazy semantic HNSW index, hybrid
fusion, structured DSL execution, and the agentic Q&A layer behind a single
JSON-friendly interface.
"""

from __future__ import annotations

import json
import logging
import threading
from pathlib import Path
from typing import Any, Optional

from app.retrieval.agent_qa import CodebaseQAAgent
from app.retrieval.embeddings import get_embedding_provider
from app.retrieval.fusion import HybridFusionEngine
from app.retrieval.inverted_index import InvertedIndexReader
from app.retrieval.query_dsl import CodeQueryExecutor, is_structured_query
from app.retrieval.semantic_index import SemanticIndex

logger = logging.getLogger(__name__)


class RetrievalService:
    """Facade wiring a ``RepoScanner`` to all retrieval subsystems."""

    def __init__(self, scanner: Any) -> None:
        self.scanner = scanner
        self._semantic: Optional[SemanticIndex] = None
        self._semantic_failed = False
        self._semantic_stale = False
        self._lock = threading.RLock()

    # ------------------------------------------------------------------ helpers

    @property
    def _engine(self) -> Any:
        return self.scanner.search_engine

    @property
    def index_dir(self) -> Path:
        return Path(self._engine.index_dir)

    @property
    def graph_store(self) -> Any:
        return getattr(self.scanner, "graph_store", None)

    def _reader(self) -> InvertedIndexReader:
        reader = self._engine.reader
        if reader is None or reader.is_closed:
            if not self._engine.load_existing_index():
                raise RuntimeError("No lexical index available; scan the repository first")
            reader = self._engine.reader
        assert reader is not None
        return reader

    def _vector_manifest(self) -> Optional[dict[str, Any]]:
        path = self.index_dir / "vector_manifest.json"
        if not path.is_file():
            return None
        try:
            with open(path, "r", encoding="utf-8") as fh:
                return json.load(fh)
        except (OSError, ValueError):
            return None

    def _is_semantic_stale(
        self,
        vec: Optional[dict[str, Any]] = None,
        lexical_generation: Optional[str] = None,
    ) -> bool:
        if self._semantic_stale:
            return True
        if vec is None:
            vec = self._vector_manifest()
        if vec is None:
            return False
        if lexical_generation is None:
            try:
                lexical_generation = self._reader().manifest.lexical_generation
            except RuntimeError:
                return False
        lex_gen = str(lexical_generation or "")
        vec_gen = str(vec.get("lexical_generation") or "")
        return bool((lex_gen or vec_gen) and lex_gen != vec_gen)

    def _semantic_index(self) -> Optional[SemanticIndex]:
        with self._lock:
            if self._is_semantic_stale():
                self._close_semantic()
                return None
            if self._semantic is not None and not self._semantic._closed:
                return self._semantic
            self._semantic = None
            if self._semantic_failed or self._vector_manifest() is None:
                return None
            try:
                self._semantic = SemanticIndex.open(self.index_dir)
            except Exception as exc:  # noqa: BLE001 - never crash search on a bad vector index
                logger.warning("[RetrievalService] could not open semantic index: %s", exc)
                self._semantic_failed = True
                return None
            return self._semantic

    def _close_semantic(self) -> None:
        with self._lock:
            if self._semantic is not None:
                self._semantic.close()
                self._semantic = None
            self._semantic_failed = False

    def _fusion(self) -> HybridFusionEngine:
        return HybridFusionEngine(
            self._reader(),
            semantic_index=self._semantic_index(),
            graph_store=self.graph_store,
        )

    def _agent(self, use_llm: bool) -> CodebaseQAAgent:
        llm_client = None
        if use_llm:
            try:
                from app.ai.llm_client import LLMClient

                llm_client = LLMClient()
            except Exception as exc:  # noqa: BLE001
                logger.warning("[RetrievalService] LLM client unavailable: %s", exc)
        return CodebaseQAAgent(
            self._reader(),
            semantic_index=self._semantic_index(),
            graph_store=self.graph_store,
            llm_client=llm_client,
        )

    @staticmethod
    def _resolve_context_symbol(graph_store: Any, context_symbol: Optional[str]) -> Optional[str]:
        return context_symbol or None

    # --------------------------------------------------------------- public API

    def index_status(self) -> dict[str, Any]:
        reader = self._reader()
        manifest = reader.manifest
        vec = self._vector_manifest()
        has_semantic = vec is not None
        semantic_stale = self._is_semantic_stale(
            vec=vec, lexical_generation=manifest.lexical_generation
        )
        semantic_vectors = 0
        if vec is not None:
            live = vec.get("live_count")
            if live is None:
                doc_ids = vec.get("doc_ids") or []
                tombs = vec.get("tombstones") or []
                live = vec.get("count", len(doc_ids) - len(tombs))
            semantic_vectors = int(live or 0)
        return {
            "doc_count": manifest.doc_count,
            "live_doc_count": manifest.live_doc_count,
            "term_count": manifest.term_count,
            "tombstones_count": len(manifest.tombstones),
            "avg_doc_len": manifest.avg_doc_len,
            "last_indexed_commit": manifest.last_indexed_commit,
            "lexical_generation": manifest.lexical_generation,
            "has_semantic_index": has_semantic,
            "semantic_stale": semantic_stale,
            "semantic_vectors": semantic_vectors,
            "semantic_dim": int(vec.get("dim", 0)) if vec else 0,
            "semantic_provider": vec.get("provider") if vec else None,
            "semantic_model": vec.get("model") if vec else None,
            "index_dir": str(self.index_dir),
        }

    def incremental_update(self, mode: str = "auto", auto_compact: bool = True) -> dict[str, Any]:
        with self._lock:
            # Close semantic DocStoreReader BEFORE updating/compacting so Windows
            # never hits Errno 22 when rewriting doc_store.bin.
            had_semantic = self._vector_manifest() is not None
            self._close_semantic()
            report = self._engine.incremental_update(mode=mode, auto_compact=auto_compact)
            data = dict(report.__dict__) if hasattr(report, "__dict__") else dict(report)
            stale = bool(
                had_semantic
                and (
                    data.get("docs_added")
                    or data.get("docs_tombstoned")
                    or data.get("compacted")
                    or self._is_semantic_stale()
                )
            )
            if stale:
                self._semantic_stale = True
        data["semantic_stale"] = stale
        return data

    def build_semantic_index(self, provider: str = "auto") -> dict[str, Any]:
        with self._lock:
            reader = self._reader()
            tombstones = set(reader.manifest.tombstones)
            doc_ids: list[int] = []
            docs: list[dict[str, Any]] = []
            if reader.doc_store is not None:
                for doc_id, doc in reader.doc_store.iter_docs():
                    if doc_id in tombstones:
                        continue
                    doc_ids.append(doc_id)
                    docs.append(doc)
            lex_gen = reader.manifest.lexical_generation
            self._close_semantic()
            index = SemanticIndex(self.index_dir, provider=get_embedding_provider(provider))
            summary = index.build(docs, doc_ids=doc_ids, lexical_generation=lex_gen)  # type: ignore[arg-type]
            self._semantic = index
            self._semantic_stale = False
            return summary

    def hybrid_search(
        self,
        query: str,
        method: str = "rrf",
        limit: int = 10,
        context_file: Optional[str] = None,
        context_symbol: Optional[str] = None,
        kind: Optional[str] = None,
    ) -> dict[str, Any]:
        response = self._fusion().search(
            query,
            limit=limit,
            method=method,
            context_symbol_id=context_symbol,
            context_file_path=context_file,
            kind_filter=kind,
        )
        return response.to_dict()

    def dsl_search(self, query: str, limit: int = 20) -> dict[str, Any]:
        fusion = self._fusion()
        executor = CodeQueryExecutor(
            self._reader(), graph_store=self.graph_store, fusion_engine=fusion
        )
        return executor.execute(query, limit=limit).to_dict()

    def smart_query(
        self,
        query: str,
        method: str = "rrf",
        limit: int = 10,
        context_file: Optional[str] = None,
        context_symbol: Optional[str] = None,
        kind: Optional[str] = None,
    ) -> dict[str, Any]:
        if is_structured_query(query):
            return {"mode": "dsl", **self.dsl_search(query, limit=limit)}
        return {
            "mode": "hybrid",
            **self.hybrid_search(
                query,
                method=method,
                limit=limit,
                context_file=context_file,
                context_symbol=context_symbol,
                kind=kind,
            ),
        }

    def ask(self, question: str, max_steps: int = 5, use_llm: bool = True) -> dict[str, Any]:
        return self._agent(use_llm).ask(question, max_steps=max_steps, use_llm=use_llm).to_dict()

    def explain_ripple(
        self, target_id: str, change_type: str = "breaking", use_llm: bool = False
    ) -> dict[str, Any]:
        return (
            self._agent(use_llm)
            .explain_ripple_impact(target_id, change_type=change_type, use_llm=use_llm)
            .to_dict()
        )

    def close(self) -> None:
        self._close_semantic()

    def __enter__(self) -> RetrievalService:
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self.close()
