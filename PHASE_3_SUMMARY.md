# Phase 3 Summary: Semantic (Embedding) Index & Custom HNSW ANN Structure

## Overview

Phase 3 adds a **semantic vector retrieval engine** to Nous built on a **from-scratch Hierarchical Navigable Small World (HNSW) Approximate Nearest Neighbor (ANN) graph** in pure Python + `numpy` (zero FAISS, hnswlib, Annoy, Chroma, Pinecone, Weaviate, or pgvector), paired with pluggable dense embedding providers and AST-bounded code chunking (`ASTChunker`).

Key capabilities delivered:
- **Pluggable Embedding Providers (`embeddings.py`)**:
  - `FastEmbedProvider`: local-first ONNX transformer embeddings (`BAAI/bge-small-en-v1.5`, 384-dim, zero PyTorch, offline after initial cache).
  - `OpenAICompatibleEmbeddingProvider`: HTTP adapter via `httpx` supporting NVIDIA NIM (`https://integrate.api.nvidia.com/v1`) and OpenAI `/embeddings`.
  - `HashingEmbeddingProvider`: deterministic, zero-network `blake2b` feature-hashing embedder over `CodeTokenizer` tokens + character 3-grams for fast unit tests.
- **Custom HNSW ANN Index (`hnsw.py`)**: Full Malkov & Yashunin (2018) multi-layer proximity graph (`M=16`, `Mmax=16`, `Mmax0=32`, `mL = 1/ln(M)`, greedy upper-layer descent, beam search `ef_construction`/`ef_search` on layer 0, heuristic neighbor selection with `keepPrunedConnections`, bidirectional linking & shrinking, tombstone deletion, and exact `brute_force_search` baseline).
- **Custom On-Disk Binary Persistence**: Persisted alongside Phase 1/2 files under `.nous/index/` in `vector_manifest.json` (`NOUSVEC1`, v1), `vectors.bin` (raw contiguous L2-normalized `float32`), and `hnsw.bin` (packed `<I` layer/node/neighbor adjacency lists).
- **AST-Bounded Semantic Index (`semantic_index.py`)**: Ties `ASTChunker`, `EmbeddingProvider`, `HNSWIndex`, and shared `DocStoreReader` (with standalone `semantic_docs.json` fallback) plus `benchmark_ann_vs_bruteforce(...)`.
- **CLI Subcommands (`cli.py`)**: `embed-index`, `semantic-search`, and `benchmark-ann`.

---

## On-Disk Binary Layout

Stored in `<repo_root>/.nous/index/` alongside the Phase 1/2 inverted index:

| File | Format / Structure | Purpose |
| :--- | :--- | :--- |
| `vector_manifest.json` | UTF-8 JSON (`NOUSVEC1`, v1) | Provider, model, `dim`, `M`, `ef_construction`, `ef_search`, `entry_point`, `max_level`, `doc_ids`, `tombstones` |
| `vectors.bin` | Contiguous raw `float32` matrix `(N, dim)` | L2-normalized dense embeddings ($\text{cosine\_sim}(u, v) = \hat{u} \cdot \hat{v}$) |
| `hnsw.bin` | Packed `<I` binary records | Multi-layer bidirectional adjacency lists (`num_layers`, per-layer node counts and neighbor lists) |
| `semantic_docs.json` | Optional UTF-8 JSON fallback | Used only when `SemanticIndex` is built standalone without Phase 1 `doc_store.bin` |

---

## Deliverables & Files Changed

- `backend/app/retrieval/embeddings.py` *(NEW)* — `EmbeddingProvider` ABC, `FastEmbedProvider`, `OpenAICompatibleEmbeddingProvider`, `HashingEmbeddingProvider`, `get_embedding_provider(...)`, `chunk_to_embedding_text(...)`.
- `backend/app/retrieval/__init__.py` — Exported all Phase 3 embedding provider classes and helpers.
- `backend/app/retrieval/hnsw.py` *(NEW)* — From-scratch `HNSWIndex` (`insert`, `insert_batch`, `mark_deleted`, `search`, `brute_force_search`, `save`, `load`).
- `backend/app/retrieval/semantic_index.py` *(NEW)* — `SemanticIndex` (`build`, `open`, `search`, `close`) and `benchmark_ann_vs_bruteforce(...)`.
- `backend/app/retrieval/cli.py` — Added `embed-index`, `semantic-search`, and `benchmark-ann` subcommands.
- `backend/tests/test_semantic_ann.py` *(NEW)* — 5 real tests covering HNSW invariants & tombstones, subprocess binary persistence, 1,200-vector Recall@10 benchmark, zero-keyword-overlap semantic retrieval with `FastEmbedProvider`, and CLI end-to-end verification.

---

## Recall vs. Latency Benchmark (`benchmark-ann`)

Measured via `python -m app.retrieval.cli benchmark-ann --n-vectors 1500 --dim 128 --n-queries 50 --k 10` (`M=16`, `ef_construction=100`, `max_level=2`, build time `17,762.80 ms`):

| `ef_search` | Recall@10 | Avg HNSW (ms) | Avg Brute-Force (ms) | Speedup (HNSW vs C/BLAS) |
| ---: | ---: | ---: | ---: | ---: |
| `16` | `1.0000` | `0.2791 ms` | `0.0643 ms` | `0.23x` |
| `32` | `1.0000` | `0.4005 ms` | `0.0643 ms` | `0.16x` |
| `64` | `1.0000` | `0.6449 ms` | `0.0643 ms` | `0.10x` |
| `128` | `1.0000` | `1.1703 ms` | `0.0643 ms` | `0.05x` |

> **Engineering Note on Pure-Python HNSW vs. BLAS Brute-Force at Small N**: At `N = 1,500 × 128d` (~750 KB, fitting entirely inside CPU L2 cache), `numpy`'s vectorized C/BLAS matrix-vector product scans all 1,500 vectors in `0.064 ms`, whereas our pure-Python HNSW graph traversal (using Python `heapq` and dict lookups) runs in `0.28–1.17 ms` while achieving **100% Recall@10** (`0.945–1.000` on isotropic random vectors as well). As corpus size grows beyond L2/L3 cache (tens/hundreds of thousands of vectors), HNSW's $O(\log N)$ distance evaluations overtake $O(N)$ linear scans.

---

## Zero-Keyword-Overlap Semantic Retrieval Demo

Verified with real local ONNX embeddings (`FastEmbedProvider`, `BAAI/bge-small-en-v1.5`, 384-dim) persisted to disk and reopened across restart:

- **Test (`test_semantic_search_zero_keyword_overlap`)**:
  - Query: `"check whether a customer sign-in session is still valid"`
  - Target chunk: `decode_jwt` in `auth/jwt_utils.py` (verified to share **0 overlapping tokens** with the query).
  - Result: `decode_jwt` ranked **#1** after full disk reload!
- **CLI Smoke Test (`tests/fixtures/python_project`)**:
  ```bash
  # 1. Build AST-chunked semantic HNSW index (fastembed BAAI/bge-small-en-v1.5, 384d)
  python -m app.retrieval.cli embed-index tests/fixtures/python_project --provider fastembed

  # 2. Query conceptually in a fresh process (auto-loads provider & HNSW from disk)
  python -m app.retrieval.cli semantic-search tests/fixtures/python_project "verify user credentials and check session" --limit 3 --ef-search 64

  # 3. Run Recall@k vs brute-force benchmark
  python -m app.retrieval.cli benchmark-ann --n-vectors 1500 --dim 128 --n-queries 50 --k 10
  ```
  - `embed-index`: 18 vectors × 384d, `29,595 B` (`vectors.bin` 27.00 KB, `hnsw.bin` 1.39 KB, `vector_manifest.json` 519 B).
  - `semantic-search`: `#1 verify_token` (`cosine=0.7589`, `auth/service.py:18-24`), `#2 AuthService` (`cosine=0.7514`, `auth/service.py:5-24`), `#3 login` (`cosine=0.7480`, `auth/service.py:10-18`).

---

## Verification Results

All tests executed with `D:\Nous\backend\.venv\Scripts\python.exe -m pytest`:

| Test Suite | Result | Duration |
| :--- | :--- | ---: |
| `tests/test_semantic_ann.py -v` (Phase 3 suite) | **5 passed**, 0 failed | 28.47 s |
| `tests/` (Full backend suite: 58 original + 7 Phase 1 + 7 Phase 2 + 5 Phase 3) | **77 passed**, 0 failed, 0 errors | 92.67 s |

### Phase 3 Test Coverage (`tests/test_semantic_ann.py`)
1. `test_hnsw_insert_search_and_tombstones` — PASSED
2. `test_hnsw_binary_persistence_across_restart` — PASSED
3. `test_hnsw_recall_and_speed_vs_bruteforce` — PASSED
4. `test_semantic_search_zero_keyword_overlap` — PASSED
5. `test_cli_embed_semantic_search_and_benchmark` — PASSED
