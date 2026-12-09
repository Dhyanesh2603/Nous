# Phase 7 Design Note: FastAPI & React UI Integration

## 1. Overview & Objectives

Phases 1–6 built and verified the complete Code Intelligence & Retrieval Engine subsystem (89/89 tests passing):
- On-disk persistent inverted index + Okapi BM25 (Phase 1)
- Incremental indexing pipeline + Git fast-path + compaction + watcher (Phase 2)
- Custom from-scratch HNSW ANN semantic vector index + FastEmbed ONNX (Phase 3)
- 3-signal Hybrid Fusion Engine (BM25 + Graph Proximity + HNSW Semantic, RRF & Linear) (Phase 4)
- Structured Code Query DSL (Lexer, Parser, 7 filter types, AND/negation) (Phase 5)
- Multi-step Agentic Q&A & Ripple Explanation layer with visible traces & citations (Phase 6)

**Phase 7 Goal**: Wire the entire pipeline seamlessly into Nous's existing FastAPI backend and React frontend so a developer can type a natural-language question, a hybrid query, or a structured DSL query directly inside the existing **Nous UI (`SearchModal` / `Ctrl+K`)** and receive ranked, signal-explained results and grounded multi-step Q&A answers with visible retrieval traces — no separate tool, no separate UI.

---

## 2. Backend API Integration

### Unified Service Layer (`backend/app/retrieval/service.py`)
A lightweight `RetrievalService` attached to / instantiated from `RepoScanner` that coordinates:
- `PersistentSearchEngine` (Phase 1–2 on-disk inverted index)
- Lazy `SemanticIndex` (Phase 3 HNSW vector index, loaded from disk if present or built on-demand via `/api/search/index/embed`)
- `HybridFusionEngine` (Phase 4 RRF / Linear / Lexical 3-signal fusion)
- `CodeQueryExecutor` (Phase 5 structured DSL)
- `CodebaseQAAgent` (Phase 6 multi-step Q&A + ripple impact explanation)

### FastAPI Routes
Under `backend/app/routers/search.py` (`/api/search`):
1. `GET /api/search` — existing endpoint preserved 100% backwards-compatible.
2. `POST /api/search/hybrid` — 3-signal hybrid search (`query`, `method="rrf"|"linear"|"lexical"`, `limit`, `context_file`, `context_symbol`, `kind`) returning `FusedResult[]` with full `signals` breakdown and `explanation`.
3. `POST /api/search/dsl` — structured DSL search (`query`, `limit`) returning `parsed_query`, `results[]` with `matched_constraints`, or HTTP 422 with `position` & error detail on `DSLParseError`.
4. `POST /api/search/query` — unified smart endpoint: auto-detects `is_structured_query(query)` to route to DSL vs Hybrid Fusion seamlessly.
5. `POST /api/search/ask` — multi-step Agentic Q&A (`question`, `max_steps`, `use_llm`) returning `intent`, `answer`, `citations[]`, and visible `trace[]`.
6. `GET /api/search/index/status` — index health telemetry (live docs, terms, tombstones, semantic vectors, provider/model).
7. `POST /api/search/index/update` — runs incremental index update and returns `IncrementalUpdateReport`.
8. `POST /api/search/index/embed` — builds/refreshes the HNSW semantic index (`provider="auto"|"fastembed"|"hashing"`).

Under `backend/app/routers/ripple.py` (`/api/analysis/ripple`):
9. `POST /api/analysis/ripple/explain` — runs `CodebaseQAAgent.explain_ripple_impact(target_id, change_type, use_llm)` returning grounded ripple explanations with retrieval trace & citations.

---

## 3. Frontend React Integration

Directly enhance Nous's existing **`SearchModal.tsx` (`Ctrl+K`)** (plus `frontend/src/types/index.ts` and `frontend/src/services/api.ts`):
- **Unified Panel Tabs**:
  - **Smart Search (Hybrid + DSL)**:
    - Single search box supporting natural-language queries AND structured DSL (`func:`, `lang:`, `calls:`, `called_by:`, `path:`, `kind:`, `imports:`, `-negation`).
    - Auto-badge indicating `DSL Query` vs `Hybrid Fusion (RRF / Linear / Lexical)` with method toggle.
    - Displays per-result **signal breakdown badges** (BM25 rank/score, HNSW cosine similarity, Graph hop distance), **matched DSL constraints**, and human-readable **ranking explanation**.
    - Shows live **Index Status strip** (docs, terms, HNSW vector count) with one-click **Incremental Update** and **Build Semantic Index** actions.
    - Inline DSL syntax error display with caret position when a structured query has invalid syntax.
  - **Agentic Q&A**:
    - Natural-language codebase Q&A input with example prompts (*"What would break if I change ...?"*, *"How does ... flow?"*).
    - Renders the **Visible Multi-Step Retrieval Trace** (each step's tool, query, reason, hit count, top hits, latency ms), the **Grounded Answer**, and **Clickable Citations** that jump directly to the file/symbol on the graph canvas!
  - **Commands (`>`)**: Preserves 100% of existing Command Palette functionality.

---

## 4. Verification Plan
1. `backend/tests/test_retrieval_api.py`: FastAPI `TestClient` end-to-end tests covering `/api/search/hybrid`, `/api/search/dsl` (valid + 422 syntax error), `/api/search/query` (auto-routing), `/api/search/ask` (multi-step trace + citations), `/api/search/index/status`, `/api/search/index/update`, `/api/search/index/embed`, and `/api/analysis/ripple/explain`.
2. Frontend TypeScript + Vite production build (`npm run build`) passing with 0 errors.
3. Full backend pytest suite passing 100%.
4. `PHASE_7_SUMMARY.md` documenting the full end-to-end subsystem completion.
