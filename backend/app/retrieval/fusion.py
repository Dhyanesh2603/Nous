"""Phase 4 Hybrid Ranking & Multi-Signal Fusion Engine for Nous.

Combines three complementary retrieval signals per candidate AST chunk:
1. Lexical BM25 score (from Phase 1/2 ``InvertedIndexReader``)
2. Semantic ANN cosine similarity (from Phase 3 ``SemanticIndex`` / ``HNSWIndex``)
3. Structural graph proximity (bounded undirected BFS over ``GraphStore``
   ``call_graph`` and ``dep_graph``)

Supports both Reciprocal Rank Fusion (``method="rrf"``) and Min-Max Normalized
Weighted Linear Combination (``method="linear"``), plus a lexical-only baseline
(``method="lexical"``) and an A/B comparison evaluator (``compare_lexical_vs_fusion``).
"""

from __future__ import annotations

import math
import os
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Optional

from app.graph.graph_store import GraphStore
from app.retrieval.inverted_index import InvertedIndexReader
from app.retrieval.semantic_index import SemanticIndex


@dataclass
class SignalBreakdown:
    """Per-signal scores, ranks, and graph hop distance for a candidate chunk."""

    lexical_score: float = 0.0
    lexical_rank: Optional[int] = None
    semantic_score: float = 0.0
    semantic_rank: Optional[int] = None
    graph_score: float = 0.0
    graph_distance: Optional[int] = None
    graph_rank: Optional[int] = None

    def to_dict(self) -> dict[str, Any]:
        return {
            "lexical_score": round(float(self.lexical_score), 4),
            "lexical_rank": self.lexical_rank,
            "semantic_score": round(float(self.semantic_score), 4),
            "semantic_rank": self.semantic_rank,
            "graph_score": round(float(self.graph_score), 4),
            "graph_distance": self.graph_distance,
            "graph_rank": self.graph_rank,
        }


@dataclass
class FusedResult:
    """Ranked search hit with full multi-signal explainability metadata."""

    doc_id: int
    chunk_id: str
    symbol_id: Optional[str]
    symbol_name: Optional[str]
    symbol_kind: Optional[str]
    file_path: str
    relative_path: str
    start_line: int
    end_line: int
    snippet: str
    context_header: str
    final_score: float
    fusion_method: str
    signals: SignalBreakdown
    explanation: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "doc_id": self.doc_id,
            "chunk_id": self.chunk_id,
            "symbol_id": self.symbol_id,
            "symbol_name": self.symbol_name,
            "symbol_kind": self.symbol_kind,
            "file_path": self.file_path,
            "relative_path": self.relative_path,
            "start_line": self.start_line,
            "end_line": self.end_line,
            "snippet": self.snippet,
            "context_header": self.context_header,
            "final_score": round(float(self.final_score), 6),
            "fusion_method": self.fusion_method,
            "signals": self.signals.to_dict(),
            "explanation": self.explanation,
        }


@dataclass
class FusionResponse:
    """Response envelope returned by ``HybridFusionEngine.search()``."""

    query: str
    fusion_method: str
    total_candidates: int
    elapsed_ms: float
    results: list[FusedResult] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "query": self.query,
            "fusion_method": self.fusion_method,
            "total_candidates": self.total_candidates,
            "elapsed_ms": round(float(self.elapsed_ms), 2),
            "results": [r.to_dict() for r in self.results],
        }


def _norm_path(p: str) -> str:
    return os.path.normpath(p).replace("\\", "/").lower()


def _bfs_undirected(graph: Any, anchors: set[str], max_hops: int) -> dict[str, int]:
    """Bounded undirected BFS on a NetworkX DiGraph returning ``{node: hop_dist}``."""
    if graph is None or not anchors:
        return {}

    distances: dict[str, int] = {}
    queue: deque[tuple[str, int]] = deque()
    for anchor in anchors:
        if anchor in graph:
            distances[anchor] = 0
            queue.append((anchor, 0))

    while queue:
        node, dist = queue.popleft()
        if dist >= max_hops:
            continue
        next_dist = dist + 1
        for neighbor in graph.successors(node):
            if neighbor not in distances:
                distances[neighbor] = next_dist
                queue.append((neighbor, next_dist))
        for neighbor in graph.predecessors(node):
            if neighbor not in distances:
                distances[neighbor] = next_dist
                queue.append((neighbor, next_dist))

    return distances


class GraphProximityScorer:
    """Scores candidate AST chunks by structural proximity in ``GraphStore``."""

    def __init__(
        self,
        graph_store: Optional[GraphStore] = None,
        max_hops: int = 4,
        decay: float = 0.65,
        centrality_weight: float = 0.05,
    ) -> None:
        self.graph_store = graph_store
        self.max_hops = int(max_hops)
        self.decay = float(decay)
        self.centrality_weight = float(centrality_weight)

    def _resolve_file_anchors(self, context_file_path: Optional[str]) -> set[str]:
        if not context_file_path or self.graph_store is None:
            return set()
        dep_graph = self.graph_store.dep_graph
        if context_file_path in dep_graph:
            return {context_file_path}

        abs_candidate = os.path.abspath(context_file_path)
        if abs_candidate in dep_graph:
            return {abs_candidate}

        target_norm = _norm_path(context_file_path).lstrip("./")
        matched: set[str] = set()
        for node in dep_graph.nodes:
            node_norm = _norm_path(str(node))
            if node_norm == target_norm or node_norm.endswith("/" + target_norm):
                matched.add(str(node))
        return matched

    def _resolve_symbol_anchors(self, context_symbol_id: Optional[str]) -> set[str]:
        if not context_symbol_id or self.graph_store is None:
            return set()
        call_graph = self.graph_store.call_graph
        if context_symbol_id in call_graph:
            return {context_symbol_id}

        suffix = f"::{context_symbol_id}"
        matched: set[str] = set()
        for node in call_graph.nodes:
            node_str = str(node)
            if node_str.endswith(suffix):
                matched.add(node_str)
        return matched

    def score_candidates(
        self,
        candidates: dict[Any, dict[str, Any]],
        context_symbol_id: Optional[str] = None,
        context_file_path: Optional[str] = None,
        seed_docs: Optional[list[dict[str, Any]]] = None,
    ) -> dict[Any, tuple[float, Optional[int]]]:
        """Return ``{candidate_key: (graph_score, hop_distance)}`` for every candidate."""
        if self.graph_store is None or not candidates:
            return {cand_key: (0.0, None) for cand_key in candidates}

        call_graph = self.graph_store.call_graph
        dep_graph = self.graph_store.dep_graph

        symbol_anchors: set[str] = set()
        file_anchors: set[str] = set()

        has_explicit_context = bool(context_symbol_id or context_file_path)
        if has_explicit_context:
            symbol_anchors |= self._resolve_symbol_anchors(context_symbol_id)
            file_anchors |= self._resolve_file_anchors(context_file_path)

            # Expand file anchors -> contained call_graph symbols so 1-hop symbol
            # neighbors of a context file receive symbol-level proximity too.
            if file_anchors and not symbol_anchors:
                for node in call_graph.nodes:
                    node_str = str(node)
                    file_part = node_str.split("::", 1)[0]
                    if file_part in file_anchors:
                        symbol_anchors.add(node_str)

            # Expand symbol anchors -> owning file in dep_graph.
            if symbol_anchors and not file_anchors:
                for sym_node in symbol_anchors:
                    file_part = sym_node.split("::", 1)[0]
                    if file_part in dep_graph:
                        file_anchors.add(file_part)
        elif seed_docs:
            for doc in seed_docs[:3]:
                sym_id = doc.get("symbol_id")
                fpath = doc.get("file_path")
                if sym_id and sym_id in call_graph:
                    symbol_anchors.add(str(sym_id))
                if fpath:
                    file_anchors |= self._resolve_file_anchors(str(fpath))

        sym_dists = _bfs_undirected(call_graph, symbol_anchors, self.max_hops)
        file_dists = _bfs_undirected(dep_graph, file_anchors, self.max_hops)

        # Normalized lookup fallback for file paths across Windows/POSIX separators.
        norm_file_dists = {_norm_path(k): (k, v) for k, v in file_dists.items()}

        scored: dict[Any, tuple[float, Optional[int]]] = {}
        for doc_id, doc in candidates.items():
            sym_id = doc.get("symbol_id")
            fpath = doc.get("file_path") or ""

            h_sym: Optional[int] = sym_dists.get(sym_id) if sym_id else None
            h_file: Optional[int] = file_dists.get(fpath) if fpath else None
            matched_file_node: Optional[str] = fpath if h_file is not None else None

            if h_file is None and fpath:
                norm_hit = norm_file_dists.get(_norm_path(fpath))
                if norm_hit is not None:
                    matched_file_node, h_file = norm_hit

            if h_sym is not None and h_file is not None:
                hop: Optional[int] = min(h_sym, h_file)
            elif h_sym is not None:
                hop = h_sym
            else:
                hop = h_file

            if hop is None:
                scored[doc_id] = (0.0, None)
                continue

            degree = 0
            if sym_id and sym_id in call_graph:
                degree = int(call_graph.degree(sym_id))
            elif matched_file_node and matched_file_node in dep_graph:
                degree = int(dep_graph.degree(matched_file_node))

            score = (self.decay ** hop) + self.centrality_weight * math.log1p(degree)
            scored[doc_id] = (float(score), int(hop))

        return scored


def _min_max_normalize(values: dict[int, float]) -> dict[int, float]:
    """Min-max normalize a ``{doc_id: raw_score}`` dict into ``[0.0, 1.0]``."""
    if not values:
        return {}
    lo = min(values.values())
    hi = max(values.values())
    if hi <= 0.0:
        return {k: 0.0 for k in values}
    span = hi - lo
    if span < 1e-12:
        return {k: (1.0 if v > 0.0 else 0.0) for k, v in values.items()}
    return {k: (v - lo) / span for k, v in values.items()}


def _build_explanation(signals: SignalBreakdown) -> str:
    parts: list[str] = []
    if signals.lexical_rank is not None:
        parts.append(f"Lexical #{signals.lexical_rank} (BM25 {signals.lexical_score:.2f})")
    if signals.semantic_rank is not None:
        parts.append(f"Semantic #{signals.semantic_rank} (cos {signals.semantic_score:.2f})")
    if signals.graph_distance is not None and signals.graph_score > 0.0:
        if signals.graph_distance == 0:
            hop_label = "anchor (0-hop)"
        elif signals.graph_distance == 1:
            hop_label = "1-hop neighbor"
        else:
            hop_label = f"{signals.graph_distance}-hop neighbor"
        parts.append(f"Graph {hop_label} ({signals.graph_score:.2f})")
    return " + ".join(parts) if parts else "No matching signals"


class HybridFusionEngine:
    """3-signal hybrid retrieval engine (Lexical BM25 + Semantic HNSW + Graph Proximity)."""

    def __init__(
        self,
        lexical_reader: InvertedIndexReader,
        semantic_index: Optional[SemanticIndex] = None,
        graph_store: Optional[GraphStore] = None,
    ) -> None:
        self.lexical_reader = lexical_reader
        self.semantic_index = semantic_index
        self.graph_store = graph_store
        self.graph_scorer = GraphProximityScorer(graph_store)

    def search(
        self,
        query: str,
        limit: int = 10,
        method: str = "rrf",
        weights: tuple[float, float, float] = (1.0, 1.0, 0.7),
        rrf_k: int = 60,
        context_symbol_id: Optional[str] = None,
        context_file_path: Optional[str] = None,
        kind_filter: Optional[str] = None,
        candidate_k: int = 40,
    ) -> FusionResponse:
        """Execute multi-signal hybrid search using ``rrf``, ``linear``, or ``lexical``."""
        mode = method.strip().lower()
        if mode not in ("rrf", "linear", "lexical"):
            raise ValueError(
                f"Unsupported fusion method {method!r}. Expected 'rrf', 'linear', or 'lexical'."
            )

        t0 = time.perf_counter()
        q_stripped = query.strip()
        if not q_stripped or limit <= 0:
            return FusionResponse(
                query=query,
                fusion_method=mode,
                total_candidates=0,
                elapsed_ms=0.0,
                results=[],
            )

        w_lex, w_sem, w_graph = weights
        effective_k = max(candidate_k, limit)
        candidate_docs: dict[str, dict[str, Any]] = {}
        cand_doc_id: dict[str, int] = {}

        def _make_key(cid: str, doc_id: int, source: str) -> str:
            if cid:
                return f"cid:{cid}"
            base = f"{source}:{doc_id}"
            key = base
            suffix = 0
            while key in candidate_docs:
                suffix += 1
                key = f"{base}:{suffix}"
            return key

        # 1. Lexical BM25 signal
        lex_hits = self.lexical_reader.bm25_search(
            q_stripped, limit=effective_k, kind_filter=kind_filter
        )
        lex_scores: dict[str, float] = {}
        lex_ranks: dict[str, int] = {}
        for rank, (score, doc) in enumerate(lex_hits, start=1):
            doc_id = int(doc.get("doc_id", rank - 1))
            cid = str(doc.get("id") or "")
            ckey = _make_key(cid, doc_id, "lex")
            candidate_docs[ckey] = doc
            cand_doc_id[ckey] = doc_id
            lex_scores[ckey] = float(score)
            lex_ranks[ckey] = rank

        # 2. Semantic ANN cosine signal
        sem_scores: dict[str, float] = {}
        sem_ranks: dict[str, int] = {}
        sem_hits: list[tuple[float, dict[str, Any]]] = []
        if mode != "lexical" and self.semantic_index is not None:
            sem_hits = self.semantic_index.search(
                q_stripped, limit=effective_k, kind_filter=kind_filter
            )
            for rank, (score, doc) in enumerate(sem_hits, start=1):
                cid = str(doc.get("id") or "")
                raw_doc_id = int(doc.get("doc_id", len(candidate_docs)))
                existing_key = f"cid:{cid}" if cid and f"cid:{cid}" in candidate_docs else None
                if existing_key is not None:
                    ckey = existing_key
                else:
                    ckey = _make_key(cid, raw_doc_id, "sem")
                    candidate_docs[ckey] = doc
                    cand_doc_id[ckey] = raw_doc_id
                sem_scores[ckey] = float(score)
                sem_ranks[ckey] = rank

        if not candidate_docs:
            elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
            return FusionResponse(
                query=query,
                fusion_method=mode,
                total_candidates=0,
                elapsed_ms=elapsed_ms,
                results=[],
            )

        # 3. Structural graph proximity signal
        graph_scores: dict[str, float] = {}
        graph_dists: dict[str, Optional[int]] = {}
        graph_ranks: dict[str, int] = {}

        if mode != "lexical" and self.graph_store is not None:
            # Interleave top lexical and semantic hits as implicit seed anchors.
            seed_docs: list[dict[str, Any]] = []
            seen_seed_ids: set[str] = set()
            for idx in range(3):
                if idx < len(lex_hits):
                    d = lex_hits[idx][1]
                    cid = str(d.get("id", ""))
                    if cid not in seen_seed_ids:
                        seen_seed_ids.add(cid)
                        seed_docs.append(d)
                if idx < len(sem_hits):
                    d = sem_hits[idx][1]
                    cid = str(d.get("id", ""))
                    if cid not in seen_seed_ids:
                        seen_seed_ids.add(cid)
                        seed_docs.append(d)

            raw_graph = self.graph_scorer.score_candidates(
                candidate_docs,  # type: ignore[arg-type]
                context_symbol_id=context_symbol_id,
                context_file_path=context_file_path,
                seed_docs=seed_docs[:3],
            )
            reachable: list[tuple[float, int, int, str]] = []
            for ckey, (g_score, g_hop) in raw_graph.items():
                key_s = str(ckey)
                graph_scores[key_s] = g_score
                graph_dists[key_s] = g_hop
                if g_score > 0.0 and g_hop is not None:
                    reachable.append((g_score, g_hop, cand_doc_id[key_s], key_s))

            reachable.sort(key=lambda item: (-item[0], item[1], item[2], item[3]))
            for rank, (_, _, _, key_s) in enumerate(reachable, start=1):
                graph_ranks[key_s] = rank

        # 4. Fuse signals
        cand_keys = list(candidate_docs.keys())
        fused_scores: dict[str, float] = {}

        if mode == "lexical":
            for ckey in cand_keys:
                if ckey in lex_scores:
                    fused_scores[ckey] = lex_scores[ckey]
        elif mode == "rrf":
            k_val = float(rrf_k)
            for ckey in cand_keys:
                total = 0.0
                if ckey in lex_ranks:
                    total += w_lex / (k_val + lex_ranks[ckey])
                if ckey in sem_ranks:
                    total += w_sem / (k_val + sem_ranks[ckey])
                if ckey in graph_ranks:
                    total += w_graph / (k_val + graph_ranks[ckey])
                fused_scores[ckey] = total
        else:  # mode == "linear"
            lex_all = {k: lex_scores.get(k, 0.0) for k in cand_keys}
            sem_all = {k: max(0.0, sem_scores.get(k, 0.0)) for k in cand_keys}
            graph_all = {k: graph_scores.get(k, 0.0) for k in cand_keys}

            lex_norm = _min_max_normalize(lex_all)  # type: ignore[arg-type]
            sem_norm = _min_max_normalize(sem_all)  # type: ignore[arg-type]
            graph_norm = _min_max_normalize(graph_all)  # type: ignore[arg-type]

            for ckey in cand_keys:
                fused_scores[ckey] = (
                    w_lex * lex_norm[ckey]
                    + w_sem * sem_norm[ckey]
                    + w_graph * graph_norm[ckey]
                )

        # 5. Rank & package FusedResult items
        ordered = sorted(
            fused_scores.items(), key=lambda pair: (-pair[1], cand_doc_id[pair[0]], pair[0])
        )
        results: list[FusedResult] = []
        for ckey, final_score in ordered[:limit]:
            doc = candidate_docs[ckey]
            doc_id = cand_doc_id[ckey]
            signals = SignalBreakdown(
                lexical_score=lex_scores.get(ckey, 0.0),
                lexical_rank=lex_ranks.get(ckey),
                semantic_score=sem_scores.get(ckey, 0.0),
                semantic_rank=sem_ranks.get(ckey),
                graph_score=graph_scores.get(ckey, 0.0),
                graph_distance=graph_dists.get(ckey),
                graph_rank=graph_ranks.get(ckey),
            )
            content = str(doc.get("content") or "")
            snippet = "\n".join(content.splitlines()[:5])
            results.append(
                FusedResult(
                    doc_id=doc_id,
                    chunk_id=str(doc.get("id", f"doc::{doc_id}")),
                    symbol_id=doc.get("symbol_id"),
                    symbol_name=doc.get("symbol_name"),
                    symbol_kind=doc.get("symbol_kind") or "code_block",
                    file_path=str(doc.get("file_path") or ""),
                    relative_path=str(doc.get("relative_path") or ""),
                    start_line=int(doc.get("start_line", 1)),
                    end_line=int(doc.get("end_line", 1)),
                    snippet=snippet,
                    context_header=str(doc.get("context_header") or ""),
                    final_score=round(float(final_score), 6),
                    fusion_method=mode,
                    signals=signals,
                    explanation=_build_explanation(signals),
                )
            )

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return FusionResponse(
            query=query,
            fusion_method=mode,
            total_candidates=len(fused_scores),
            elapsed_ms=elapsed_ms,
            results=results,
        )


def _matches_expected(result: FusedResult, expected_set: set[str]) -> bool:
    if result.symbol_name and result.symbol_name in expected_set:
        return True
    if result.symbol_id and result.symbol_id in expected_set:
        return True
    if result.relative_path and result.relative_path in expected_set:
        return True
    return False


def compare_lexical_vs_fusion(
    engine: HybridFusionEngine,
    queries: list[dict[str, Any]],
    limit: int = 5,
) -> dict[str, Any]:
    """Run an A/B evaluation comparing ``lexical``, ``rrf``, and ``linear`` fusion."""
    methods = ("lexical", "rrf", "linear")
    per_method_recalls: dict[str, list[float]] = {m: [] for m in methods}
    per_method_rrs: dict[str, list[float]] = {m: [] for m in methods}
    per_method_latencies: dict[str, list[float]] = {m: [] for m in methods}
    per_query_rows: list[dict[str, Any]] = []

    for spec in queries:
        q_text = str(spec["query"])
        expected = list(spec.get("expected_symbols") or [])
        expected_set = set(expected)
        ctx_file = spec.get("context_file")
        ctx_sym = spec.get("context_symbol")

        row: dict[str, Any] = {
            "query": q_text,
            "expected_symbols": expected,
            "context_file": ctx_file,
            "context_symbol": ctx_sym,
            "methods": {},
        }

        best_ranks: dict[str, Optional[int]] = {}
        for m in methods:
            resp = engine.search(
                q_text,
                limit=limit,
                method=m,
                context_file_path=ctx_file,
                context_symbol_id=ctx_sym,
            )
            per_method_latencies[m].append(resp.elapsed_ms)

            matched_expected: set[str] = set()
            first_rank: Optional[int] = None
            for idx, item in enumerate(resp.results, start=1):
                if _matches_expected(item, expected_set):
                    if first_rank is None:
                        first_rank = idx
                    if item.symbol_name and item.symbol_name in expected_set:
                        matched_expected.add(item.symbol_name)
                    elif item.symbol_id and item.symbol_id in expected_set:
                        matched_expected.add(item.symbol_id)
                    elif item.relative_path and item.relative_path in expected_set:
                        matched_expected.add(item.relative_path)

            recall = (
                len(matched_expected) / len(expected_set) if expected_set else 0.0
            )
            rr = (1.0 / first_rank) if first_rank is not None else 0.0

            per_method_recalls[m].append(recall)
            per_method_rrs[m].append(rr)
            best_ranks[m] = first_rank

            row["methods"][m] = {
                "recall_at_k": round(recall, 4),
                "reciprocal_rank": round(rr, 4),
                "best_rank": first_rank,
                "elapsed_ms": resp.elapsed_ms,
                "top_symbols": [
                    r.symbol_name or r.relative_path for r in resp.results
                ],
            }

        def _rank_delta(other: Optional[int], base: Optional[int]) -> Optional[int]:
            if other is None and base is None:
                return 0
            if base is None and other is not None:
                return (limit + 1) - other
            if other is None and base is not None:
                return base - (limit + 1)
            assert base is not None and other is not None
            return base - other  # positive means improved (lower rank number)

        row["rrf_vs_lexical_rank_delta"] = _rank_delta(
            best_ranks["rrf"], best_ranks["lexical"]
        )
        row["linear_vs_lexical_rank_delta"] = _rank_delta(
            best_ranks["linear"], best_ranks["lexical"]
        )
        per_query_rows.append(row)

    summary: dict[str, dict[str, float]] = {}
    for m in methods:
        n = max(1, len(queries))
        summary[m] = {
            f"recall_at_{limit}": round(sum(per_method_recalls[m]) / n, 4),
            "mrr": round(sum(per_method_rrs[m]) / n, 4),
            "avg_latency_ms": round(sum(per_method_latencies[m]) / n, 2),
        }

    # Determine winner by (MRR, Recall@k), preferring fused methods on tie.
    method_order = ("rrf", "linear", "lexical")
    winner = max(
        method_order,
        key=lambda m: (
            summary[m]["mrr"],
            summary[m][f"recall_at_{limit}"],
            1 if m != "lexical" else 0,
        ),
    )

    lex_mrr = summary["lexical"]["mrr"]
    win_mrr = summary[winner]["mrr"]
    lex_rec = summary["lexical"][f"recall_at_{limit}"]
    win_rec = summary[winner][f"recall_at_{limit}"]
    verdict = (
        f"Winner: {winner.upper()} "
        f"(MRR {win_mrr:.4f} vs Lexical {lex_mrr:.4f}, "
        f"Recall@{limit} {win_rec:.4f} vs Lexical {lex_rec:.4f})"
    )

    return {
        "limit": limit,
        "num_queries": len(queries),
        "summary": summary,
        "winner": winner,
        "verdict": verdict,
        "per_query": per_query_rows,
    }
