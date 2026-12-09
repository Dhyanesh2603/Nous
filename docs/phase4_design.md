# Phase 4 Design Note: Hybrid Ranking & Multi-Signal Fusion Engine

## 1. Overview & Objectives

Phases 1–3 gave Nous two independent on-disk retrieval signals:
- **Lexical (BM25)** over our custom on-disk inverted index (`doc_store`, `terms.dict`, `postings.bin`).
- **Semantic (Cosine ANN)** over our custom HNSW vector index (`vectors.bin`, `hnsw.bin`).

Nous also already maintains a rich **structural code graph** (`GraphStore`: `dep_graph` for file-level imports and `call_graph` for cross-file symbol calls).

**Phase 4 Goal**: Combine all **three signals** per candidate AST chunk:
1. **Lexical BM25 score** (`lexical_score`, `lexical_rank`)
2. **Graph proximity score** (`graph_score`, `graph_distance`, `graph_rank`) computed via bounded undirected BFS over `GraphStore.call_graph` (symbol-level) and `GraphStore.dep_graph` (file-level) relative to query anchor nodes (explicit `context_file` / `context_symbol`, or top lexical/semantic seed anchors when no explicit context is supplied)
3. **Semantic ANN cosine similarity** (`semantic_score`, `semantic_rank`)

Implement **both** fusion algorithms side-by-side and compare them in an A/B evaluation:
- **Reciprocal Rank Fusion (RRF)**:
  $$\text{RRF}(d) = \sum_{s \in \{\text{lex}, \text{sem}, \text{graph}\}} \frac{w_s}{k + \text{rank}_s(d)}$$
  (default $k = 60$, configurable weights $w_{\text{lex}}, w_{\text{sem}}, w_{\text{graph}}$).
- **Weighted Linear Combination (Min-Max Normalized)**:
  $$\text{Linear}(d) = w_{\text{lex}} \cdot \tilde{S}_{\text{lex}}(d) + w_{\text{sem}} \cdot \tilde{S}_{\text{sem}}(d) + w_{\text{graph}} \cdot \tilde{S}_{\text{graph}}(d)$$
  where each signal is min-max normalized to $[0, 1]$ across the candidate pool.

---

## 2. Graph Proximity Signal Design

Given a `GraphStore` and optional query context (`context_symbol_id` or `context_file_path`):
1. **Anchor Selection**:
   - If `context_symbol_id` or `context_file_path` is explicitly provided, use it as the anchor set $A$.
   - Otherwise, automatically infer anchors from the top-3 highest-scoring lexical + semantic seeds.
2. **Distance Computation**:
   - Run bounded BFS (`max_hops = 4`) on the undirected projection of `call_graph` (for symbol IDs) and `dep_graph` (for file paths).
   - Convert shortest-path hop distance $h$ into a decaying proximity score:
     $$S_{\text{graph}}(d) = \frac{1}{1 + h} \quad (\text{or } \gamma^h, \gamma = 0.65)$$
     with a mild structural centrality tie-breaker (`0.05 * log1p(degree)`).
   - Candidates directly calling or called by an anchor ($h=1$) receive a strong proximity score even if they share few lexical terms with the query.

---

## 3. Explainability Contract (`FusedResult`)

Every returned result carries a full per-signal breakdown so callers, agents (Phase 6), and UI panels (Phase 7) can explain **why** a chunk was ranked where it was:
- `doc_id`, `chunk_id`, `symbol_id`, `symbol_name`, `symbol_kind`, `file_path`, `relative_path`, `start_line`, `end_line`, `snippet`, `context_header`
- `final_score`, `fusion_method` (`"rrf" | "linear"`)
- `signals`: `lexical_score`, `lexical_rank`, `semantic_score`, `semantic_rank`, `graph_score`, `graph_distance`, `graph_rank`
- `explanation`: human-readable summary string (e.g. `"Lexical #1 (BM25 13.87) + Semantic #2 (cos 0.74) + Graph 1-hop neighbor (0.65)"`)

---

## 4. Deliverables & Verification

1. `backend/app/retrieval/fusion.py`: `GraphProximityScorer`, `HybridFusionEngine` (supporting `"rrf"` and `"linear"`), `FusedResult`, `FusionResponse`, and `compare_lexical_vs_fusion(...)` A/B evaluator.
2. `backend/app/retrieval/cli.py`: `hybrid-search` and `compare-fusion` CLI subcommands.
3. `backend/tests/test_hybrid_fusion.py`:
   - Graph proximity scoring over real `GraphStore` (`call_graph` + `dep_graph`).
   - Both RRF and Weighted Linear fusion math correctness & explainability fields.
   - A/B comparison test proving fused ranking surfaces semantically & structurally relevant chunks that lexical-only BM25 misses or ranks lower.
   - CLI `hybrid-search` and `compare-fusion` verification.
4. `PHASE_4_SUMMARY.md`: Written A/B comparison table + clear analysis of **which fusion method (RRF vs Linear) won and why**.
