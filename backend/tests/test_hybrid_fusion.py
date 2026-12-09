"""Comprehensive Phase 4 test suite: 3-Signal Hybrid Ranking & Fusion Engine.

Covers:
1. GraphProximityScorer bounded undirected BFS distances (0-hop > 1-hop > 2-hop > unreachable)
   on a real RepoScanner GraphStore
2. Exact RRF (w / (k + rank)) and Min-Max Normalized Weighted Linear fusion math
   plus SignalBreakdown & human-readable explanation fields
3. A/B comparison (compare_lexical_vs_fusion) on python_project proving fused ranking
   (RRF & Linear) strictly outperforms lexical-only BM25 on Recall@5 and MRR
4. End-to-end CLI hybrid-search and compare-fusion subprocess verification
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest

from app.config import settings
from app.retrieval.embeddings import FastEmbedProvider, HashingEmbeddingProvider
from app.retrieval.fusion import (
    GraphProximityScorer,
    HybridFusionEngine,
    compare_lexical_vs_fusion,
)
from app.retrieval.inverted_index import InvertedIndexReader, InvertedIndexWriter
from app.retrieval.semantic_index import SemanticIndex
from app.scanner import RepoScanner

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _scan_fixture(fixture_dir: str, index_dir: Path):
    """Scan python_project into an isolated index_dir and return (scanner, chunks)."""
    scanner = RepoScanner(fixture_dir, index_dir=str(index_dir))
    scanner.scan_and_index()
    chunks = list(scanner.search_engine.chunks)
    scanner.search_engine.close()
    return scanner, chunks


def test_graph_proximity_scorer_bfs_distances(tmp_path: Path):
    """Verify 0-hop anchor > 1-hop neighbor > 2-hop neighbor > unreachable
    on a real RepoScanner GraphStore (dep_graph + call_graph).
    """
    fixture_dir = str((settings.FIXTURES_DIR / "python_project").resolve())
    index_dir = tmp_path / "graph_idx"
    scanner, chunks = _scan_fixture(fixture_dir, index_dir)

    candidates = {
        i: {
            "doc_id": i,
            "symbol_id": c.symbol_id,
            "file_path": c.file_path,
            "relative_path": c.relative_path,
        }
        for i, c in enumerate(chunks)
    }

    scorer = GraphProximityScorer(scanner.graph_store, max_hops=4)
    scores = scorer.score_candidates(candidates, context_file_path="main.py")

    def _by_rel(rel_path: str) -> list[tuple[float, int | None]]:
        return [
            scores[i]
            for i, d in candidates.items()
            if d["relative_path"] == rel_path
        ]

    main_scores = _by_rel("main.py")
    auth_svc_scores = _by_rel("auth/service.py")
    jwt_scores = _by_rel("auth/jwt_utils.py")
    helpers_scores = _by_rel("utils/helpers.py")

    assert main_scores and auth_svc_scores and jwt_scores and helpers_scores

    # 0-hop anchor (main.py)
    assert all(hop == 0 for _, hop in main_scores)
    # 1-hop direct import (auth/service.py)
    assert all(hop == 1 for _, hop in auth_svc_scores)
    # 2-hop transitive import (auth/jwt_utils.py via auth/service.py)
    assert all(hop == 2 for _, hop in jwt_scores)
    # Unreachable module (utils/helpers.py has no edges to main.py)
    assert all(hop is None and s == 0.0 for s, hop in helpers_scores)

    # Strict monotonic score ordering by hop distance
    s0 = max(s for s, _ in main_scores)
    s1 = max(s for s, _ in auth_svc_scores)
    s2 = max(s for s, _ in jwt_scores)
    su = max(s for s, _ in helpers_scores)
    assert s0 > s1 > s2 > su == 0.0


def test_rrf_and_linear_fusion_math_and_explainability(tmp_path: Path):
    """Verify exact RRF formula (sum(w_s / (rrf_k + rank_s))), min-max normalized
    linear combination, SignalBreakdown fields, and human-readable explanations.
    """
    fixture_dir = str((settings.FIXTURES_DIR / "python_project").resolve())
    index_dir = tmp_path / "math_idx"
    scanner, chunks = _scan_fixture(fixture_dir, index_dir)

    writer = InvertedIndexWriter(index_dir)
    writer.build(chunks)

    provider = HashingEmbeddingProvider(dim=128)
    with SemanticIndex(index_dir, provider=provider, M=8, ef_construction=50, ef_search=32) as sem:
        sem.build(chunks)

        with InvertedIndexReader.open(index_dir) as lex_reader:
            engine = HybridFusionEngine(
                lexical_reader=lex_reader,
                semantic_index=sem,
                graph_store=scanner.graph_store,
            )

            weights = (1.0, 0.8, 0.6)
            rrf_k = 60
            rrf_resp = engine.search(
                "AuthService",
                limit=5,
                method="rrf",
                weights=weights,
                rrf_k=rrf_k,
                context_file_path="main.py",
            )
            assert rrf_resp.fusion_method == "rrf"
            assert rrf_resp.total_candidates >= 5
            assert len(rrf_resp.results) == 5

            # Verify exact RRF formula on every returned result
            w_lex, w_sem, w_graph = weights
            for item in rrf_resp.results:
                sig = item.signals
                expected = 0.0
                if sig.lexical_rank is not None:
                    expected += w_lex / (rrf_k + sig.lexical_rank)
                if sig.semantic_rank is not None:
                    expected += w_sem / (rrf_k + sig.semantic_rank)
                if sig.graph_rank is not None:
                    expected += w_graph / (rrf_k + sig.graph_rank)
                assert item.final_score == pytest.approx(expected, abs=1e-5)
                assert item.explanation and item.explanation != "No matching signals"
                as_dict = item.to_dict()
                assert "signals" in as_dict and "explanation" in as_dict

            # Descending score order
            rrf_scores = [r.final_score for r in rrf_resp.results]
            assert rrf_scores == sorted(rrf_scores, reverse=True)

            # Verify linear fusion
            lin_resp = engine.search(
                "AuthService",
                limit=5,
                method="linear",
                weights=weights,
                context_file_path="main.py",
            )
            assert lin_resp.fusion_method == "linear"
            assert len(lin_resp.results) == 5
            lin_scores = [r.final_score for r in lin_resp.results]
            assert lin_scores == sorted(lin_scores, reverse=True)
            assert lin_resp.results[0].final_score > 0.0
            assert all(r.explanation for r in lin_resp.results)

            # Invalid method raises ValueError
            with pytest.raises(ValueError):
                engine.search("AuthService", method="unknown_method")


def test_ab_comparison_fusion_beats_lexical_only(tmp_path: Path):
    """Run an A/B evaluation of 5 diverse queries (exact symbol, zero-keyword
    conceptual, and graph-context queries) on python_project and prove that
    3-signal fusion (RRF and Linear) strictly outperforms lexical-only BM25
    on Recall@5 and MRR.
    """
    fixture_dir = str((settings.FIXTURES_DIR / "python_project").resolve())
    index_dir = tmp_path / "ab_idx"
    scanner, chunks = _scan_fixture(fixture_dir, index_dir)

    writer = InvertedIndexWriter(index_dir)
    writer.build(chunks)

    provider = FastEmbedProvider()
    with SemanticIndex(index_dir, provider=provider, M=8, ef_construction=50, ef_search=32) as sem:
        sem.build(chunks)

        with InvertedIndexReader.open(index_dir) as lex_reader:
            engine = HybridFusionEngine(
                lexical_reader=lex_reader,
                semantic_index=sem,
                graph_store=scanner.graph_store,
            )

            ab_queries = [
                # 1. Exact symbol lookup (lexical strong)
                {
                    "query": "AuthService",
                    "expected_symbols": ["AuthService"],
                },
                # 2. Zero-keyword conceptual query: currency formatting
                {
                    "query": "convert numeric dollar price to pretty string",
                    "expected_symbols": ["format_currency"],
                },
                # 3. Zero-keyword conceptual query: dead code routine
                {
                    "query": "unused orphan function never invoked anywhere",
                    "expected_symbols": ["dead_unreferenced_exporter"],
                },
                # 4. Conceptual + graph-context query: session validation
                {
                    "query": "check if account identity is currently logged in",
                    "expected_symbols": ["verify_token"],
                    "context_file": "auth/service.py",
                },
                # 5. Conceptual + graph-context query: batch aggregation
                {
                    "query": "tally even and odd numeric entries in a list",
                    "expected_symbols": ["process_batch"],
                    "context_file": "main.py",
                },
            ]

            report = compare_lexical_vs_fusion(engine, ab_queries, limit=5)
            summary = report["summary"]

            lex_rec = summary["lexical"]["recall_at_5"]
            lex_mrr = summary["lexical"]["mrr"]
            rrf_rec = summary["rrf"]["recall_at_5"]
            rrf_mrr = summary["rrf"]["mrr"]
            lin_rec = summary["linear"]["recall_at_5"]
            lin_mrr = summary["linear"]["mrr"]

            assert rrf_rec > lex_rec, f"Expected RRF Recall@5 ({rrf_rec}) > Lexical ({lex_rec})"
            assert rrf_mrr > lex_mrr, f"Expected RRF MRR ({rrf_mrr}) > Lexical ({lex_mrr})"
            assert lin_rec > lex_rec, f"Expected Linear Recall@5 ({lin_rec}) > Lexical ({lex_rec})"
            assert lin_mrr > lex_mrr, f"Expected Linear MRR ({lin_mrr}) > Lexical ({lex_mrr})"
            assert report["winner"] in ("rrf", "linear")
            assert len(report["per_query"]) == 5


def test_cli_hybrid_search_and_compare_fusion(tmp_path: Path):
    """Verify CLI hybrid-search and compare-fusion subcommands end-to-end."""
    fixture_dir = str((settings.FIXTURES_DIR / "python_project").resolve())
    idx_dir = tmp_path / "cli_fusion_idx"

    # 1. Build lexical index
    p_lex = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "index",
            fixture_dir,
            "--index-dir",
            str(idx_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_lex.returncode == 0, f"index failed:\n{p_lex.stdout}\n{p_lex.stderr}"

    # 2. Build semantic index (hashing provider for fast CLI test)
    p_sem = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "embed-index",
            fixture_dir,
            "--provider",
            "hashing",
            "--index-dir",
            str(idx_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_sem.returncode == 0, f"embed-index failed:\n{p_sem.stdout}\n{p_sem.stderr}"

    # 3. Run hybrid-search (--method rrf with --context-file)
    p_hyb = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "hybrid-search",
            fixture_dir,
            "AuthService",
            "--method",
            "rrf",
            "--limit",
            "5",
            "--context-file",
            "main.py",
            "--provider",
            "hashing",
            "--index-dir",
            str(idx_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_hyb.returncode == 0, f"hybrid-search failed:\n{p_hyb.stdout}\n{p_hyb.stderr}"
    assert "AuthService" in p_hyb.stdout
    assert "Lexical" in p_hyb.stdout

    # 4. Run compare-fusion side-by-side A/B table
    p_cmp = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "compare-fusion",
            fixture_dir,
            "AuthService",
            "--limit",
            "5",
            "--context-file",
            "main.py",
            "--provider",
            "hashing",
            "--index-dir",
            str(idx_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_cmp.returncode == 0, f"compare-fusion failed:\n{p_cmp.stdout}\n{p_cmp.stderr}"
    assert "AuthService" in p_cmp.stdout
    assert "RRF" in p_cmp.stdout.upper()
    assert "LINEAR" in p_cmp.stdout.upper()
