"""Comprehensive Phase 3 test suite: Custom HNSW ANN & Semantic Embedding Index.

Covers:
1. HNSW insert, top-k search, cosine ordering, and tombstone deletion
2. Custom binary persistence (vector_manifest.json, vectors.bin, hnsw.bin) across
   a true Python process restart (subprocess)
3. Recall@10 & latency benchmark vs exact brute-force on 1,200+ vectors (Recall@10 >= 0.90)
4. Real FastEmbedProvider semantic search retrieving target AST chunk with ZERO
   exact keyword overlap between query and code
5. End-to-end CLI embed-index, semantic-search, and benchmark-ann subprocesses
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest

from app.config import settings
from app.retrieval.embeddings import FastEmbedProvider
from app.retrieval.hnsw import HNSWIndex, VECTOR_FORMAT_VERSION, VECTOR_MAGIC
from app.retrieval.semantic_index import SemanticIndex, benchmark_ann_vs_bruteforce
from app.retrieval.tokenizer import CodeTokenizer
from app.search.chunker import CodeChunk

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _make_clustered_vectors(
    n_vectors: int, dim: int, n_clusters: int = 24, seed: int = 123
) -> tuple[np.ndarray, np.ndarray]:
    """Generate realistic L2-normalized clustered vectors + cluster-drawn queries."""
    rng = np.random.default_rng(seed)
    centers = rng.standard_normal((n_clusters, dim)).astype(np.float32)
    centers /= np.linalg.norm(centers, axis=1, keepdims=True)

    cluster_ids = rng.integers(0, n_clusters, size=n_vectors)
    noise = rng.standard_normal((n_vectors, dim)).astype(np.float32) * 0.25
    vecs = centers[cluster_ids] + noise
    vecs /= np.linalg.norm(vecs, axis=1, keepdims=True)
    return vecs, centers


def _make_chunk(
    chunk_id: str,
    file_path: str,
    relative_path: str,
    symbol_name: str,
    symbol_kind: str,
    content: str,
    language: str = "python",
) -> CodeChunk:
    return CodeChunk(
        id=chunk_id,
        file_path=file_path,
        relative_path=relative_path,
        symbol_id=f"{file_path}::{symbol_name}",
        symbol_name=symbol_name,
        symbol_kind=symbol_kind,
        start_line=1,
        end_line=max(1, len(content.splitlines())),
        context_header=f"File: {relative_path} | Kind: {symbol_kind} | Name: {symbol_name}",
        content=content,
        tokens_estimate=len(content.split()),
        language=language,
    )


def test_hnsw_insert_search_and_tombstones():
    """Verify HNSW insert, self-retrieval cosine ~1.0, descending score ordering,
    and tombstone exclusion from both ANN and brute-force searches.
    """
    dim = 32
    vecs, _ = _make_clustered_vectors(100, dim, n_clusters=8, seed=7)
    doc_ids = [1000 + i for i in range(100)]

    hnsw = HNSWIndex(dim=dim, M=8, ef_construction=64, ef_search=32, seed=42)
    hnsw.insert_batch(doc_ids, vecs)

    assert hnsw.size == 100
    assert hnsw.live_count == 100
    assert hnsw.entry_point >= 0
    assert hnsw.max_level >= 0

    # Exact self-retrieval for multiple vectors
    for probe_idx in (0, 17, 53, 99):
        hits = hnsw.search(vecs[probe_idx], k=5)
        assert len(hits) == 5
        assert hits[0][0] == doc_ids[probe_idx]
        assert hits[0][1] == pytest.approx(1.0, abs=1e-4)
        # Scores must be sorted descending
        scores = [s for _, s in hits]
        assert scores == sorted(scores, reverse=True)

    # Mark 5 vectors deleted and confirm they never appear in ANN or brute-force results
    deleted_ids = {doc_ids[0], doc_ids[17], doc_ids[53], doc_ids[70], doc_ids[99]}
    for d in deleted_ids:
        hnsw.mark_deleted(d)
    assert hnsw.live_count == 95

    for probe_idx in (0, 17, 53, 99):
        ann_hits = hnsw.search(vecs[probe_idx], k=10)
        bf_hits = hnsw.brute_force_search(vecs[probe_idx], k=10)
        assert len(ann_hits) == 10
        assert len(bf_hits) == 10
        assert all(doc_id not in deleted_ids for doc_id, _ in ann_hits)
        assert all(doc_id not in deleted_ids for doc_id, _ in bf_hits)


def test_hnsw_binary_persistence_across_restart(tmp_path: Path):
    """Save HNSWIndex to custom binary files and reload in a completely separate
    Python subprocess, asserting identical top-k results, metadata, and tombstones.
    """
    dim = 48
    vecs, _ = _make_clustered_vectors(120, dim, n_clusters=10, seed=19)
    doc_ids = list(range(120))

    hnsw = HNSWIndex(dim=dim, M=12, ef_construction=80, ef_search=48, seed=42)
    hnsw.insert_batch(doc_ids, vecs)
    hnsw.mark_deleted(5)
    hnsw.mark_deleted(42)

    index_dir = tmp_path / "hnsw_persist"
    hnsw.save(index_dir, extra_metadata={"provider": "hashing", "model": "test-v1"})

    # Verify custom binary artifacts exist with expected sizes/headers
    manifest_path = index_dir / "vector_manifest.json"
    vectors_path = index_dir / "vectors.bin"
    graph_path = index_dir / "hnsw.bin"
    assert manifest_path.is_file()
    assert vectors_path.is_file()
    assert graph_path.is_file()
    assert vectors_path.stat().st_size == 120 * dim * 4

    manifest_data = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert manifest_data["magic"] == VECTOR_MAGIC
    assert manifest_data["version"] == VECTOR_FORMAT_VERSION

    query_vec = vecs[5]  # Query around a deleted vector to test tombstone persistence too
    expected_hits = hnsw.search(query_vec, k=10)

    probe_script = """
import json, sys
import numpy as np
from app.retrieval.hnsw import HNSWIndex

index_dir = sys.argv[1]
q = np.array(json.loads(sys.argv[2]), dtype=np.float32)

loaded = HNSWIndex.load(index_dir)
hits = loaded.search(q, k=10)
print(json.dumps({
    "size": loaded.size,
    "live_count": loaded.live_count,
    "entry_point": loaded.entry_point,
    "max_level": loaded.max_level,
    "hits": [[int(d), float(s)] for d, s in hits],
}))
"""

    proc = subprocess.run(
        [sys.executable, "-c", probe_script, str(index_dir), json.dumps(query_vec.tolist())],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, f"Subprocess failed:\n{proc.stdout}\n{proc.stderr}"

    payload = json.loads(proc.stdout.strip())
    assert payload["size"] == hnsw.size
    assert payload["live_count"] == hnsw.live_count == 118
    assert payload["entry_point"] == hnsw.entry_point
    assert payload["max_level"] == hnsw.max_level

    loaded_hits = payload["hits"]
    assert [d for d, _ in loaded_hits] == [d for d, _ in expected_hits]
    assert 5 not in [d for d, _ in loaded_hits]
    assert 42 not in [d for d, _ in loaded_hits]
    for (_, s_loaded), (_, s_expected) in zip(loaded_hits, expected_hits):
        assert s_loaded == pytest.approx(s_expected, abs=1e-5)


def test_hnsw_recall_and_speed_vs_bruteforce():
    """Benchmark custom HNSW vs exact brute-force on 1,200 128-dim vectors and
    50 queries, asserting Recall@10 >= 0.90 at ef_search=64.
    """
    n_vectors = 1200
    dim = 128
    n_queries = 50
    k = 10

    vecs, centers = _make_clustered_vectors(n_vectors, dim, n_clusters=24, seed=2025)
    rng = np.random.default_rng(999)
    q_clusters = rng.integers(0, centers.shape[0], size=n_queries)
    queries = centers[q_clusters] + rng.standard_normal((n_queries, dim)).astype(np.float32) * 0.25
    queries /= np.linalg.norm(queries, axis=1, keepdims=True)

    hnsw = HNSWIndex(dim=dim, M=16, ef_construction=100, ef_search=64, seed=42)
    hnsw.insert_batch(list(range(n_vectors)), vecs)

    rows = benchmark_ann_vs_bruteforce(
        hnsw, queries, k=k, ef_search_values=(16, 32, 64, 128)
    )
    assert len(rows) == 4
    by_ef = {r["ef_search"]: r for r in rows}

    assert by_ef[64]["recall_at_k"] >= 0.90, (
        f"Expected Recall@10 >= 0.90 at ef_search=64, got {by_ef[64]['recall_at_k']}"
    )
    assert by_ef[128]["recall_at_k"] >= by_ef[64]["recall_at_k"] - 1e-6
    for r in rows:
        assert r["n_vectors"] == n_vectors
        assert r["dim"] == dim
        assert r["avg_hnsw_ms"] > 0.0
        assert r["avg_bruteforce_ms"] > 0.0


def test_semantic_search_zero_keyword_overlap(tmp_path: Path):
    """Real FastEmbedProvider semantic search must retrieve the target AST chunk
    when the natural-language query shares ZERO exact keywords with the code.
    """
    target_chunk = _make_chunk(
        chunk_id="chunk::decode_jwt",
        file_path="/repo/auth/jwt_utils.py",
        relative_path="auth/jwt_utils.py",
        symbol_name="decode_jwt",
        symbol_kind="function",
        content=(
            "def decode_jwt(raw_blob: str, secret: bytes) -> dict:\n"
            "    header, payload, sig = raw_blob.split('.')\n"
            "    claims = parse_b64_json(payload)\n"
            "    if claims['exp'] < time.time():\n"
            "        raise TokenExpiredError('stale credential')\n"
            "    return claims\n"
        ),
    )
    distractors = [
        _make_chunk(
            chunk_id="chunk::render_navbar",
            file_path="/repo/ui/navbar.py",
            relative_path="ui/navbar.py",
            symbol_name="render_navbar",
            symbol_kind="function",
            content=(
                "def render_navbar(items: list[str]) -> str:\n"
                "    links = ''.join(f'<li>{x}</li>' for x in items)\n"
                "    return f'<nav><ul>{links}</ul></nav>'\n"
            ),
        ),
        _make_chunk(
            chunk_id="chunk::retry_backoff",
            file_path="/repo/net/client.py",
            relative_path="net/client.py",
            symbol_name="retry_http_call",
            symbol_kind="function",
            content=(
                "def retry_http_call(fn, attempts: int = 3):\n"
                "    for n in range(attempts):\n"
                "        try:\n"
                "            return fn()\n"
                "        except ConnectionError:\n"
                "            sleep(2 ** n)\n"
            ),
        ),
        _make_chunk(
            chunk_id="chunk::sort_ledger",
            file_path="/repo/billing/ledger.py",
            relative_path="billing/ledger.py",
            symbol_name="sort_invoice_rows",
            symbol_kind="function",
            content=(
                "def sort_invoice_rows(rows: list[dict]) -> list[dict]:\n"
                "    return sorted(rows, key=lambda r: (r['currency'], r['amount']))\n"
            ),
        ),
        _make_chunk(
            chunk_id="chunk::gzip_logs",
            file_path="/repo/ops/archiver.py",
            relative_path="ops/archiver.py",
            symbol_name="compress_log_archive",
            symbol_kind="function",
            content=(
                "def compress_log_archive(src_path: str, dst_gz: str) -> None:\n"
                "    with open(src_path, 'rb') as f_in, gzip.open(dst_gz, 'wb') as f_out:\n"
                "        f_out.writelines(f_in)\n"
            ),
        ),
    ]

    query = "check whether a customer sign-in session is still valid"

    # Prove ZERO exact keyword overlap between query and target chunk code/symbol/path
    tok = CodeTokenizer()
    query_tokens = set(tok.tokenize(query))
    target_tokens = set(
        tok.tokenize(
            f"{target_chunk.symbol_name} {target_chunk.relative_path} {target_chunk.content}"
        )
    )
    overlap = query_tokens & target_tokens
    assert overlap == set(), f"Expected zero keyword overlap, found: {overlap}"

    sem_dir = tmp_path / "sem_zero_overlap"
    provider = FastEmbedProvider()
    with SemanticIndex(sem_dir, provider=provider, M=8, ef_construction=50, ef_search=32) as idx:
        stats = idx.build([target_chunk, *distractors])
        assert stats["count"] == 5
        assert stats["dim"] == 384

    # Reopen from disk in a fresh SemanticIndex instance and query
    with SemanticIndex.open(sem_dir, provider=provider) as reopened:
        hits = reopened.search(query, limit=3)
        assert len(hits) == 3
        top_sim, top_doc = hits[0]
        second_sim, _ = hits[1]
        assert top_doc["symbol_name"] == "decode_jwt", (
            f"Expected decode_jwt ranked #1, got {[(d['symbol_name'], round(s, 4)) for s, d in hits]}"
        )
        assert top_sim > second_sim


def test_cli_embed_semantic_search_and_benchmark(tmp_path: Path):
    """Verify CLI embed-index, semantic-search (fresh process), and benchmark-ann
    subcommands end-to-end.
    """
    fixture_dir = str((settings.FIXTURES_DIR / "python_project").resolve())
    sem_idx_dir = tmp_path / "cli_sem_idx"

    # 1. embed-index (hashing provider keeps CLI subprocess test fast & deterministic)
    p_embed = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "embed-index",
            fixture_dir,
            "--provider",
            "hashing",
            "--index-dir",
            str(sem_idx_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_embed.returncode == 0, f"embed-index failed:\n{p_embed.stdout}\n{p_embed.stderr}"
    assert (sem_idx_dir / "vector_manifest.json").is_file()
    assert (sem_idx_dir / "vectors.bin").is_file()
    assert (sem_idx_dir / "hnsw.bin").is_file()

    # 2. semantic-search in a fresh process
    p_search = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "semantic-search",
            fixture_dir,
            "authenticate token decode",
            "--limit",
            "3",
            "--ef-search",
            "32",
            "--provider",
            "hashing",
            "--index-dir",
            str(sem_idx_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_search.returncode == 0, f"semantic-search failed:\n{p_search.stdout}\n{p_search.stderr}"
    assert "[1]" in p_search.stdout

    # 3. benchmark-ann
    p_bench = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "benchmark-ann",
            "--n-vectors",
            "300",
            "--dim",
            "64",
            "--n-queries",
            "15",
            "--k",
            "10",
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_bench.returncode == 0, f"benchmark-ann failed:\n{p_bench.stdout}\n{p_bench.stderr}"
    assert "Recall@10" in p_bench.stdout
