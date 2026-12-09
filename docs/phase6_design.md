# Phase 6 Design Note: Agentic Q&A & Ripple Explanation Layer

## 1. Overview & Objectives

Phases 1–5 built the full retrieval stack:
- **Phase 1–2**: Persistent, incremental on-disk inverted index + Okapi BM25.
- **Phase 3**: Custom HNSW ANN semantic index over AST chunks.
- **Phase 4**: 3-signal Hybrid Fusion Engine (BM25 + Graph Proximity + Semantic ANN).
- **Phase 5**: Structured Code Query DSL (`func:`, `lang:`, `calls:`, `called_by:`, `path:`, `kind:`, `imports:`).

**Phase 6 Goal**: Build a **multi-step Agentic Retrieve → Reason → Respond loop** (NOT a single LLM prompt with the whole codebase) that:
1. Analyzes the developer's natural-language question (e.g., *"What would break if I change `decode_token`'s signature?"*, *"How does authentication work end to end?"*, *"Which modules import `jwt_utils`?"*).
2. Executes **multiple targeted retrieval tool calls** against Phases 1–5 (`hybrid_search`, `dsl_search`, `callers_of`, `callees_of`, `blast_radius`), recording every step in a structured, auditable **`RetrievalTrace`**.
3. Synthesizes a **grounded, cited answer** referencing exact `file_path:start_line-end_line` spans and `symbol_name`s from the retrieved chunks (using Nous's existing `LLMClient` when enabled, or a deterministic citation-grounded synthesizer when running offline / in fast tests — never hallucinating files or symbols outside the retrieved evidence!).
4. Provides a dedicated **`explain_ripple_impact(...)`** helper that powers grounded, retrieval-backed explanations for Nous's existing Ripple Effect / Blast Radius simulator.

---

## 2. Multi-Step Agentic Loop Architecture

```
Question
  │
  ▼
Step 1 [PLAN / INTENT]: Classify question intent (impact/blast-radius, call-chain/flow,
        symbol-lookup, or architectural) & extract candidate symbol/file entities.
  │
  ▼
Step 2 [RETRIEVE #1 — Hybrid Discovery]: Issue `hybrid_search` (RRF over BM25 + HNSW + Graph)
        to locate primary target AST chunks (anchors).
  │
  ▼
Step 3 [REASON #1 — Follow-up Planning]: Inspect top anchor symbols/files and decide which
        structured DSL + graph tool calls are needed to gather complete evidence:
        - Impact/breakage question -> `dsl_search("calls:<sym>")` + `blast_radius(<sym>)`
        - Flow/how-does question   -> `dsl_search("called_by:<sym>")` + `dsl_search("calls:<sym>")`
        - Dependency question      -> `dsl_search("imports:<file>")`
  │
  ▼
Step 4 [RETRIEVE #2..N — Structural Expansion]: Execute follow-up DSL / graph / context-anchored
        hybrid retrieval calls, deduplicating evidence chunks into a grounded Evidence Pool.
  │
  ▼
Step 5 [SYNTHESIZE & CITE]: Produce final answer strictly grounded in the Evidence Pool
        with `[file:start-end]` citations, confidence score, and full visible `trace[]`.
```

### Key Data Contracts (`backend/app/retrieval/agent_qa.py`)
- `RetrievalStep(step_num, tool, query, reason, num_hits, top_hits, elapsed_ms)`
- `CitedChunk(doc_id, symbol_name, symbol_kind, relative_path, start_line, end_line, score, snippet, source_tool)`
- `AgentQAResponse(question, intent, answer, citations: list[CitedChunk], trace: list[RetrievalStep], provider, model, is_fallback, total_retrieval_calls, elapsed_ms)`

---

## 3. Grounding & Non-Hallucination Guarantees
- Every cited symbol and `relative_path:start-end` in `citations` comes verbatim from retrieved AST chunks in `InvertedIndexReader` / `HybridFusionEngine` / `CodeQueryExecutor`.
- The LLM system prompt instructs strict grounding in ONLY the numbered `[1]..[K]` retrieved evidence snippets; if `use_llm=False` or the LLM is unavailable, the deterministic grounded synthesizer constructs a structured answer directly from the retrieved chunks, call-graph edges, and blast-radius hops with verbatim citations.
- Every step is logged via Python `logging` AND returned in `response.trace` so CLI users, tests, and Phase 7 UI can inspect the exact multi-step retrieval trace.

---

## 4. Deliverables & Verification

1. `backend/app/retrieval/agent_qa.py`: `CodebaseQAAgent`, `RetrievalStep`, `CitedChunk`, `AgentQAResponse`, plus `explain_ripple_impact(...)`.
2. `backend/app/retrieval/cli.py`: `ask <repo_path> "<question>" [--no-llm] [--max-steps 5]` displaying the visible multi-step retrieval trace, grounded answer, and citations.
3. `backend/tests/test_agent_qa.py`:
   - Signature-breakage / impact question (`"What would break if I change decode_token's signature?"`) verifying >= 2 retrieval calls in `trace`, callers (`AuthService`) retrieved & cited, and zero hallucinated files.
   - Multi-hop architectural flow question + dependency/imports question + ripple explanation helper.
   - CLI `ask` subprocess demo verification.
4. `PHASE_6_SUMMARY.md`: 4 complete example Q&A sessions with visible retrieval traces and citations + full pytest results.
