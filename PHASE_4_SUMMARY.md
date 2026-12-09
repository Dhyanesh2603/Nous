# Phase 4 Summary: Hybrid Ranking & Multi-Signal Fusion Engine

## Overview

Phase 4 unifies all three retrieval signals in Nous into a single, explainable **Hybrid Fusion Engine** (`HybridFusionEngine`) combining:
1. **Lexical BM25** (Phase 1/2 custom on-disk inverted index)
2. **Semantic ANN Cosine Similarity** (Phase 3 custom HNSW vector index + `FastEmbedProvider`)
3. **Structural Graph Proximity** (bounded undirected BFS over `GraphStore.call_graph` and `GraphStore.dep_graph` from explicit or auto-inferred anchor nodes)

Both **Reciprocal Rank Fusion (RRF)** and **Min-Max Normalized Weighted Linear Combination** are implemented side-by-side alongside a lexical-only baseline and an automated A/B evaluator (`compare_lexical_vs_fusion`). Every returned result carries a full `SignalBreakdown` and human-readable `explanation` string showing exactly which signals contributed to its rank.

---

## Architecture & Deliverables

### New & Modified Files
- `backend/app/retrieval/fusion.py` *(NEW)*
  - `SignalBreakdown`, `FusedResult` (with `to_dict()` and `explanation`), `FusionResponse`.
  - `GraphProximityScorer`: bounded undirected BFS (`max_hops=4`) over `GraphStore.call_graph` and `dep_graph` from explicit (`context_symbol_id` / `context_file_path`) or auto-inferred top-3 seed anchors, scoring `0.65 ** hop + 0.05 * math.log1p(degree)`.
  - `HybridFusionEngine`: supports `method="rrf"` ($\sum_s \frac{w_s}{k + \text{rank}_s}$, default $k=60$, weights `(1.0, 1.0, 0.7)`), `method="linear"` (min-max normalized weighted sum), and `method="lexical"` (BM25 baseline).
  - `compare_lexical_vs_fusion(...)`: A/B evaluator computing per-query Recall@k, MRR, rank deltas, and aggregate verdict.
- `backend/app/retrieval/__init__.py`
  - Exported Phase 3 (`HNSWIndex`, `SemanticIndex`, `benchmark_ann_vs_bruteforce`) and Phase 4 (`SignalBreakdown`, `FusedResult`, `FusionResponse`, `GraphProximityScorer`, `HybridFusionEngine`, `compare_lexical_vs_fusion`) public symbols.
- `backend/app/retrieval/cli.py`
  - Added `hybrid-search <repo_path> <query> [--method rrf|linear|lexical] [--limit 10] [--context-file <rel_path>] [--provider auto|fastembed|hashing] [--index-dir <dir>]` with full per-signal breakdown and `Why` explanations.
  - Added `compare-fusion <repo_path> <query> [--limit 5] [--context-file <rel_path>] [--provider auto|fastembed|hashing] [--index-dir <dir>]` printing a side-by-side A/B comparison table.
- `backend/tests/test_hybrid_fusion.py` *(NEW)*
  - 4 end-to-end tests covering BFS graph proximity distances, exact RRF & linear fusion math + explainability, 5-query A/B benchmark proving fused > lexical-only, and CLI subprocesses.

---

## A/B Evaluation: Lexical-Only vs. RRF vs. Linear

Evaluated on `backend/tests/fixtures/python_project` using `FastEmbedProvider` (`BAAI/bge-small-en-v1.5`, 384-dim) + `GraphStore` (`limit=5`) in `tests/test_hybrid_fusion.py::test_ab_comparison_fusion_beats_lexical_only`:

| Query | Context File | Expected Symbol | Lexical Rank | RRF Rank ($\Delta$) | Linear Rank ($\Delta$) |
| :--- | :--- | :--- | :---: | :---: | :---: |
| `AuthService` | — | `AuthService` | `#1` | `#1` (`0`) | `#1` (`0`) |
| `convert numeric dollar price to pretty string` | — | `format_currency` | miss (0 hits) | **`#1` (`+5`)** | **`#1` (`+5`)** |
| `unused orphan function never invoked anywhere` | — | `dead_unreferenced_exporter` | `#1` | `#1` (`0`) | `#1` (`0`) |
| `check if account identity is currently logged in` | `auth/service.py` | `verify_token` | `#5` | **`#2` (`+3`)** | **`#2` (`+3`)** |
| `tally even and odd numeric entries in a list` | `main.py` | `process_batch` | `#2` (`execute_a` `#1`) | `#2` (`0`, `DataProcessor` `#1`) | `#2` (`0`, `execute_a` `#3`) |

### Aggregate Metrics

| Method | Recall@5 | MRR | Avg Latency |
| :--- | ---: | ---: | ---: |
| **Lexical-only (BM25)** | `0.8000` | `0.5400` | `2.69 ms` |
| **RRF (3-Signal)** | **`1.0000`** (`+0.20`) | **`0.8000`** (`+0.26`) | `41.94 ms` |
| **Linear (Min-Max 3-Signal)** | **`1.0000`** (`+0.20`) | **`0.8000`** (`+0.26`) | `38.96 ms` |

### Winner Analysis: Why RRF Wins as the Default
1. **3-Signal Fusion decisively beats Lexical-Only BM25**: Both RRF and Linear raised Recall@5 from `0.80` to **`1.00`** (`+0.20`) and MRR from `0.54` to **`0.80`** (`+0.26`). On the zero-keyword conceptual query (*"convert numeric dollar price to pretty string"*), lexical BM25 returned 0 hits while fusion ranked `format_currency` **#1**. On the context-aware auth query, graph proximity + semantic similarity promoted `verify_token` from **#5 to #2** (and in our CLI smoke test, eliminated a false-positive lexical #1 hit `dead_unreferenced_exporter`).
2. **RRF beats Linear on robustness and rank stability**: While both achieved `Recall@5 = 1.00` and `MRR = 0.80` on the 5-query suite, **RRF wins as the recommended default**:
   - **Scale invariance**: BM25 scores are unbounded (`0..30+`), cosine similarities lie in `[-1, 1]`, and graph proximity decays geometrically (`0.65^h`). RRF operates purely on rank positions (`w / (60 + rank)`), requiring no distribution assumptions.
   - **No min-max outlier distortion**: On Query 5 (*"tally even and odd numeric entries in a list"*), Linear's min-max normalization scaled a weak lexical outlier (`execute_a`) to `1.0`, pushing it to `#3` ahead of structurally relevant candidates, whereas RRF kept only structurally and semantically relevant symbols (`DataProcessor`, `process_batch`, `bootstrap_app`) in the top 3.

---

## CLI Demo Commands

```bash
# Run 3-signal hybrid search with per-signal breakdown & explanation
python -m app.retrieval.cli hybrid-search tests/fixtures/python_project \
  "verify user credentials and check session" \
  --method rrf --limit 5 --context-file auth/service.py

# Side-by-side A/B comparison of Lexical vs RRF vs Linear
python -m app.retrieval.cli compare-fusion tests/fixtures/python_project \
  "check whether user login session is still valid" \
  --limit 5 --context-file auth/service.py
```

---

## Verification Results

All tests executed with `D:\Nous\backend\.venv\Scripts\python.exe -m pytest`:

| Test Suite | Result | Duration |
| :--- | :--- | ---: |
| `tests/test_hybrid_fusion.py -v` (Phase 4 suite) | **4 passed**, 0 failed | 26.54 s |
| `tests/` (Full backend suite: 58 original + 7 P1 + 7 P2 + 5 P3 + 4 P4) | **81 passed**, 0 failed, 0 errors | 134.45 s |

### Phase 4 Test Coverage (`tests/test_hybrid_fusion.py`)
1. `test_graph_proximity_scorer_bfs_distances` — PASSED
2. `test_rrf_and_linear_fusion_math_and_explainability` — PASSED
3. `test_ab_comparison_fusion_beats_lexical_only` — PASSED
4. `test_cli_hybrid_search_and_compare_fusion` — PASSED
