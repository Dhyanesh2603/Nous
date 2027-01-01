"""AST-chunked Semantic Index powered by Nous's custom HNSW ANN graph.

Ties together:
- ``ASTChunker`` / ``CodeChunk`` documents (via ``DocStoreReader`` or ``semantic_docs.json``)
- ``EmbeddingProvider`` (local ``fastembed`` ONNX, NVIDIA NIM / OpenAI API, or hashing)
- ``HNSWIndex`` (from-scratch multi-layer ANN graph persisted to ``vectors.bin`` + ``hnsw.bin``)

Also provides ``benchmark_ann_vs_bruteforce`` to measure Recall@k and latency
across ``ef_search`` settings against exact brute-force cosine similarity.
"""

from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path
from typing import Any, Optional, Sequence
import weakref

import numpy as np

from app.retrieval.embeddings import (
    EmbeddingProvider,
    chunk_to_embedding_text,
    get_embedding_provider,
)
from app.retrieval.hnsw import HNSWIndex
from app.retrieval.storage import DocStoreReader
from app.search.chunker import CodeChunk


def _chunk_to_doc_dict(doc_id: int, chunk: CodeChunk | dict[str, Any]) -> dict[str, Any]:
    if isinstance(chunk, dict):
        return {**chunk, "doc_id": int(doc_id)}
    return {
        "doc_id": int(doc_id),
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
    }


class SemanticIndex:
    """Persistent semantic vector index over AST-bounded ``CodeChunk``s."""

    _registry_lock = threading.Lock()
    _active_instances: dict[Path, weakref.WeakSet[SemanticIndex]] = {}

    @classmethod
    def _register(cls, instance: SemanticIndex) -> None:
        key = instance.index_dir.resolve()
        with cls._registry_lock:
            bucket = cls._active_instances.get(key)
            if bucket is None:
                bucket = weakref.WeakSet()
                cls._active_instances[key] = bucket
            bucket.add(instance)

    @classmethod
    def close_all_for_dir(cls, index_dir: str | Path) -> None:
        key = Path(index_dir).resolve()
        with cls._registry_lock:
            bucket = cls._active_instances.get(key)
            instances = list(bucket) if bucket is not None else []
        for inst in instances:
            inst.close()

    def __init__(
        self,
        index_dir: str | Path,
        provider: Optional[EmbeddingProvider] = None,
        M: int = 16,
        ef_construction: int = 100,
        ef_search: int = 64,
        seed: int = 42,
    ) -> None:
        self.index_dir = Path(index_dir)
        self.provider: EmbeddingProvider = (
            provider if provider is not None else get_embedding_provider("auto")
        )
        self.M = int(M)
        self.ef_construction = int(ef_construction)
        self.ef_search = int(ef_search)
        self.seed = int(seed)

        self.hnsw: Optional[HNSWIndex] = None
        self._doc_store: Optional[DocStoreReader] = None
        self._fallback_docs: dict[int, dict[str, Any]] = {}
        self._lexical_tombstones: set[int] = set()
        self.metadata: dict[str, Any] = {}
        self._closed = False
        self._register(self)

    def build(
        self,
        chunks: list[CodeChunk],
        doc_ids: Optional[list[int]] = None,
        lexical_generation: Optional[str] = None,
    ) -> dict[str, Any]:
        """Embed ``chunks``, build the HNSW graph, and persist to ``self.index_dir``."""
        t0 = time.perf_counter()
        self.close()
        self._closed = False
        self.index_dir.mkdir(parents=True, exist_ok=True)

        if doc_ids is not None:
            if len(doc_ids) != len(chunks):
                raise ValueError(
                    f"doc_ids length ({len(doc_ids)}) must match chunks length ({len(chunks)})"
                )
            ids = [int(d) for d in doc_ids]
        else:
            ids = list(range(len(chunks)))

        texts = [chunk_to_embedding_text(chunk) for chunk in chunks]
        vectors = self.provider.embed_texts(texts)

        hnsw = HNSWIndex(
            dim=self.provider.dim,
            M=self.M,
            ef_construction=self.ef_construction,
            ef_search=self.ef_search,
            seed=self.seed,
        )
        if ids:
            hnsw.insert_batch(ids, vectors)

        resolved_gen = lexical_generation
        if resolved_gen is None:
            lex_manifest_path = self.index_dir / "manifest.json"
            if lex_manifest_path.is_file():
                try:
                    with open(lex_manifest_path, "r", encoding="utf-8") as fh:
                        lm = json.load(fh)
                    resolved_gen = str(lm.get("lexical_generation") or "")
                except (OSError, ValueError):
                    resolved_gen = ""
            else:
                resolved_gen = ""

        extra_meta: dict[str, Any] = {
            "provider": self.provider.provider_name,
            "model": self.provider.model_name,
            "lexical_generation": resolved_gen,
        }
        provider_base_url = getattr(self.provider, "_base_url", None)
        if provider_base_url:
            extra_meta["base_url"] = str(provider_base_url)
        hnsw.save(self.index_dir, extra_metadata=extra_meta)
        self.hnsw = hnsw
        self.metadata = extra_meta

        # Prefer shared Phase 1/2 DocStore if present with ALL matching docs; otherwise
        # persist standalone semantic_docs.json so SemanticIndex works independently.
        has_doc_store = (
            (self.index_dir / "doc_store.bin").is_file()
            and (self.index_dir / "doc_store.idx").is_file()
        )
        semantic_docs_path = self.index_dir / "semantic_docs.json"
        if has_doc_store:
            self._doc_store = DocStoreReader(self.index_dir)
            all_docs_ok = all(self._doc_store.get_doc(doc_id) is not None for doc_id in ids)
            if all_docs_ok:
                self._fallback_docs = {}
                if semantic_docs_path.exists():
                    try:
                        semantic_docs_path.unlink()
                    except OSError:
                        pass
            else:
                self._doc_store.close()
                self._doc_store = None
                self._write_fallback_docs(ids, chunks)
        else:
            self._write_fallback_docs(ids, chunks)

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return {
            "count": len(chunks),
            "live_count": hnsw.live_count,
            "dim": self.provider.dim,
            "provider": self.provider.provider_name,
            "model": self.provider.model_name,
            "M": self.M,
            "ef_construction": self.ef_construction,
            "ef_search": self.ef_search,
            "max_level": hnsw.max_level,
            "elapsed_ms": elapsed_ms,
        }

    def _write_fallback_docs(
        self, ids: list[int], chunks: list[CodeChunk]
    ) -> None:
        docs_map = {
            int(doc_id): _chunk_to_doc_dict(doc_id, chunk)
            for doc_id, chunk in zip(ids, chunks)
        }
        self._fallback_docs = docs_map
        target = self.index_dir / "semantic_docs.json"
        tmp = self.index_dir / "semantic_docs.json.tmp"
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump({str(k): v for k, v in docs_map.items()}, fh)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp, target)

    @classmethod
    def open(
        cls,
        index_dir: str | Path,
        provider: Optional[EmbeddingProvider] = None,
    ) -> SemanticIndex:
        """Open a persisted ``SemanticIndex`` directly from ``index_dir``."""
        target_dir = Path(index_dir)
        manifest_path = target_dir / "vector_manifest.json"
        with open(manifest_path, "r", encoding="utf-8") as fh:
            manifest = json.load(fh)

        if provider is None:
            prov_name = str(manifest.get("provider") or "auto")
            model_name = manifest.get("model")
            dim = int(manifest.get("dim", 384))
            kwargs: dict[str, Any] = {}
            if model_name:
                kwargs["model_name"] = str(model_name)
            if prov_name == "hashing":
                kwargs["dim"] = dim
            elif prov_name == "api":
                if manifest.get("base_url"):
                    kwargs["base_url"] = str(manifest["base_url"])
                kwargs["dim"] = dim
            provider = get_embedding_provider(prov_name, **kwargs)

        hnsw = HNSWIndex.load(target_dir)
        if getattr(provider, "_dim", None) is not None and int(provider.dim) != hnsw.dim:
            raise ValueError(
                f"Embedding provider dimension mismatch: provider={provider.provider_name}"
                f"({provider.model_name}) produces dim={provider.dim}, "
                f"but HNSW index requires dim={hnsw.dim}"
            )
        instance = cls(
            index_dir=target_dir,
            provider=provider,
            M=hnsw.M,
            ef_construction=hnsw.ef_construction,
            ef_search=hnsw.ef_search,
        )
        instance.hnsw = hnsw
        instance.metadata = {
            "provider": manifest.get("provider", provider.provider_name),
            "model": manifest.get("model", provider.model_name),
            "lexical_generation": str(manifest.get("lexical_generation") or ""),
        }
        if manifest.get("base_url"):
            instance.metadata["base_url"] = str(manifest["base_url"])

        semantic_docs_path = target_dir / "semantic_docs.json"
        if semantic_docs_path.is_file():
            with open(semantic_docs_path, "r", encoding="utf-8") as fh:
                raw_docs = json.load(fh)
            instance._fallback_docs = {int(k): v for k, v in raw_docs.items()}

        if (
            not semantic_docs_path.is_file()
            and (target_dir / "doc_store.bin").is_file()
            and (target_dir / "doc_store.idx").is_file()
        ):
            instance._doc_store = DocStoreReader(target_dir)
            lex_manifest = target_dir / "manifest.json"
            if lex_manifest.is_file():
                try:
                    with open(lex_manifest, "r", encoding="utf-8") as fh:
                        lm = json.load(fh)
                    instance._lexical_tombstones = {int(x) for x in lm.get("tombstones", [])}
                except (OSError, ValueError):
                    instance._lexical_tombstones = set()

        return instance

    def _get_doc(self, doc_id: int) -> Optional[dict[str, Any]]:
        if doc_id in self._lexical_tombstones:
            return None
        if doc_id in self._fallback_docs:
            return self._fallback_docs[doc_id]
        if self._doc_store is not None:
            return self._doc_store.get_doc(doc_id)
        return None

    def search(
        self,
        query: str,
        limit: int = 10,
        ef_search: Optional[int] = None,
        kind_filter: Optional[str] = None,
    ) -> list[tuple[float, dict[str, Any]]]:
        """Run semantic ANN search and return ``[(cosine_sim, doc_dict), ...]``."""
        q_stripped = query.strip()
        if self._closed or not q_stripped or self.hnsw is None or limit <= 0:
            return []

        q_vec = self.provider.embed_query(q_stripped)
        if q_vec.shape[0] != self.hnsw.dim:
            raise ValueError(
                f"Query embedding dimension mismatch: got {q_vec.shape[0]}, "
                f"expected {self.hnsw.dim}"
            )
        tomb_pad = len(self._lexical_tombstones)
        desired = (limit * 3 if kind_filter else limit) + tomb_pad
        fetch_k = min(
            max(desired, limit),
            max(1, self.hnsw.live_count),
        )
        raw_hits = self.hnsw.search(q_vec, k=fetch_k, ef_search=ef_search)

        results: list[tuple[float, dict[str, Any]]] = []
        for doc_id, sim in raw_hits:
            doc = self._get_doc(doc_id)
            if doc is None:
                continue
            if kind_filter and doc.get("symbol_kind") != kind_filter:
                continue
            results.append((float(sim), doc))
            if len(results) >= limit:
                break
        return results

    def close(self) -> None:
        """Close any underlying memory-mapped document store handles."""
        if self._doc_store is not None:
            self._doc_store.close()
            self._doc_store = None
        self._closed = True

    def __del__(self) -> None:
        try:
            self.close()
        except Exception:
            pass

    def __enter__(self) -> SemanticIndex:
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self.close()


def benchmark_ann_vs_bruteforce(
    hnsw: HNSWIndex,
    queries: np.ndarray,
    k: int = 10,
    ef_search_values: Sequence[int] = (16, 32, 64, 128),
) -> list[dict[str, Any]]:
    """Benchmark custom HNSW Recall@k and latency vs exact brute-force cosine search."""
    q_mat = np.asarray(queries, dtype=np.float32)
    if q_mat.ndim == 1:
        q_mat = q_mat.reshape(1, -1)
    n_queries = int(q_mat.shape[0])
    if n_queries == 0:
        return []

    # 1. Compute exact brute-force ground truth and average latency.
    ground_truth: list[set[int]] = []
    bf_start = time.perf_counter()
    for i in range(n_queries):
        gt = hnsw.brute_force_search(q_mat[i], k=k)
        ground_truth.append({doc_id for doc_id, _ in gt})
    avg_bf_ms = ((time.perf_counter() - bf_start) * 1000.0) / n_queries

    # 2. Evaluate HNSW at each ef_search value.
    rows: list[dict[str, Any]] = []
    for ef in ef_search_values:
        recalls: list[float] = []
        hnsw_start = time.perf_counter()
        for i in range(n_queries):
            approx = hnsw.search(q_mat[i], k=k, ef_search=int(ef))
            approx_ids = {doc_id for doc_id, _ in approx}
            gt_ids = ground_truth[i]
            denom = max(1, len(gt_ids))
            recalls.append(len(gt_ids & approx_ids) / denom)
        avg_hnsw_ms = ((time.perf_counter() - hnsw_start) * 1000.0) / n_queries
        speedup = (avg_bf_ms / avg_hnsw_ms) if avg_hnsw_ms > 0.0 else 0.0

        rows.append(
            {
                "ef_search": int(ef),
                "k": int(k),
                "n_vectors": int(hnsw.live_count),
                "dim": int(hnsw.dim),
                "n_queries": n_queries,
                "recall_at_k": round(float(np.mean(recalls)), 4),
                "avg_hnsw_ms": round(float(avg_hnsw_ms), 4),
                "avg_bruteforce_ms": round(float(avg_bf_ms), 4),
                "speedup": round(float(speedup), 2),
            }
        )

    return rows
