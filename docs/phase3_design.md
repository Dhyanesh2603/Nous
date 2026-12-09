# Phase 3 Design Note: Semantic (Embedding) Index & Custom ANN Structure

## 1. Overview & Objectives

Phases 1 and 2 gave Nous a persistent, incremental, disk-backed inverted index with Okapi BM25 lexical ranking. However, lexical search fails when a developer searches by intent or concept without matching exact code identifiers (e.g., querying *"verify user session expiry"* when the function is named `decode_jwt` and checks `exp < now`).

**Phase 3 Goal**:
1. Chunk code along **AST boundaries** using Nous's existing `ASTChunker` (never arbitrary line-count windows).
2. Generate dense vector embeddings for each AST chunk via a pluggable `EmbeddingProvider`.
3. Implement our **own Approximate Nearest Neighbor (ANN) vector index from scratch** (Constraint 1: zero Pinecone, Weaviate, FAISS, Chroma, or pgvector — only `numpy` for low-level vector math).
4. Persist vectors and the ANN graph on disk under `.nous/index/` (`vectors.bin`, `hnsw.bin`, `vector_manifest.json`) so semantic queries survive process restarts.
5. Ship a **recall vs. latency benchmark** comparing our custom ANN index directly against exact brute-force cosine similarity on the same vectors.

---

## 2. Expensive-to-Reverse Architecture Decisions (Constraint 6 — Approval Needed)

### Decision 1: Embedding Model / Provider Strategy

| Option | Description | Pros | Cons |
|---|---|---|---|
| **Option 1A: Pluggable Provider — NVIDIA NIM / OpenAI API + Local `fastembed` ONNX (`BAAI/bge-small-en-v1.5`, 384-dim) [RECOMMENDED]** | Uses `EmbeddingProvider` interface with (a) **local ONNX (`fastembed`)** for zero-cost, offline, 100% local-first semantic embeddings (~33 MB model, no PyTorch), and (b) **NVIDIA NIM / OpenAI API** adapter using the existing `.env` API key (`nvidia/nv-embedqa-e5-v5` / `text-embedding-3-small`), plus a deterministic test embedder for fast unit tests. | Matches Nous's 100% local-first philosophy; real transformer semantic understanding offline; optional cloud API upgrade; no heavy PyTorch install. | Requires installing `numpy` + `fastembed` (lightweight ONNX runtime) and one-time ~33 MB model download. |
| **Option 1B: API-Only Embeddings (NVIDIA NIM / OpenAI)** | Calls `nvidia/nv-embedqa-e5-v5` (or OpenAI `text-embedding-3-small`) via existing `httpx`/`openai` client. | Zero local model download; high-quality 1024/1536-dim embeddings; only needs `numpy`. | Requires network + API key on every index/query; breaks local-first offline workflow. |
| **Option 1C: Local `sentence-transformers` (PyTorch)** | Runs `all-MiniLM-L6-v2` locally via PyTorch. | Popular baseline. | Heavy ~2 GB PyTorch dependency install on Windows. |

**Recommendation**: **Option 1A** (install `numpy` + `fastembed` for default local-first 384-dim `BAAI/bge-small-en-v1.5` embeddings, with NVIDIA NIM / OpenAI API provider also wired in behind the same `EmbeddingProvider` interface).

---

### Decision 2: Custom ANN Algorithm & On-Disk Format

| Option | Description | Pros | Cons |
|---|---|---|---|
| **Option 2A: Custom HNSW (Hierarchical Navigable Small World) [RECOMMENDED]** | Multi-layer proximity graph implemented from scratch in Python + `numpy`. Top layers act as express skip-list highways (`mL = 1 / ln(M)`), bottom layer holds all nodes with up to `Mmax0 = 2*M` bidirectional neighbors. Uses greedy descent on layers `L..1` and beam search (`efSearch`) on layer `0`, plus heuristic neighbor selection (`SELECT-NEIGHBORS-HEURISTIC`). | Gold-standard ANN algorithm; >95% Recall@10 with sub-millisecond search; supports incremental node insertion without retraining; easy to whiteboard in interviews. | Slightly more code than IVF (~400 lines) and requires careful heap/visited-set management. |
| **Option 2B: Custom IVF-Flat (Inverted File with k-means)** | Partitions vectors into `K` Voronoi cells via Lloyd's k-means; queries scan only the `nprobe` closest centroids. | Simpler to implement (~200 lines); fast numpy matrix multiplies. | Requires training/re-clustering when corpus grows; lower recall at small `nprobe`; weaker on small/skewed repos. |

**Recommendation**: **Option 2A (Custom HNSW)** — directly recommended by the Master Build Prompt, supports incremental inserts cleanly for our Phase 2 pipeline, and gives an unmistakable speed/recall curve against brute-force cosine similarity.

---

## 3. Proposed On-Disk Binary Layout (Option 2A)

Stored alongside Phase 1/2 files in `<repo_root>/.nous/index/`:
```
.nous/index/
├── vector_manifest.json   # magic ("NOUSVEC1"), version, dim, metric, provider, model, count, M, ef_construction, ef_search, entry_point, max_level
├── vectors.bin            # Raw contiguous float32 matrix: shape (N, dim), L2-normalized for cosine = dot product
└── hnsw.bin               # Custom binary adjacency lists per level + doc_id <-> node_idx mapping
```

### Cosine Distance via L2-Normalized Dot Product
All vectors are L2-normalized at insert/query time ($\hat{v} = v / \|v\|_2$), so:
$$\text{cosine\_sim}(u, v) = \hat{u} \cdot \hat{v}, \quad \text{cosine\_dist}(u, v) = 1 - (\hat{u} \cdot \hat{v})$$

---

## 4. Planned Deliverables & Verification

1. `backend/app/retrieval/embeddings.py`: `EmbeddingProvider` protocol, `FastEmbedProvider` (local ONNX), `OpenAICompatibleEmbeddingProvider` (NVIDIA NIM / OpenAI), and `HashingTestEmbeddingProvider` (for deterministic unit tests).
2. `backend/app/retrieval/hnsw.py`: From-scratch `HNSWIndex` (insert, search, tombstone deletion, binary save/load, exact brute-force reference `brute_force_search` for benchmarking).
3. `backend/app/retrieval/semantic_index.py`: AST-chunked semantic index manager tying `ASTChunker`, `EmbeddingProvider`, and `HNSWIndex` together + recall/latency benchmark runner.
4. `backend/app/retrieval/cli.py`: `embed-index`, `semantic-search`, and `benchmark-ann` subcommands.
5. `backend/tests/test_semantic_ann.py`: HNSW graph invariants, recall@10 >= 0.90 vs brute-force on 1,000+ vectors, binary persistence across restart, and real semantic query demo returning code chunks that share **zero** exact keywords with the query.
6. `PHASE_3_SUMMARY.md`: Recall/latency benchmark table + zero-keyword-overlap semantic demo output.
