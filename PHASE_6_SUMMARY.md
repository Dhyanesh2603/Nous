# Phase 6 Summary: Multi-Step Agentic Q&A & Ripple Explanation Layer

## Overview

Phase 6 introduces a **multi-step Agentic Retrieve → Reason → Respond loop** (`CodebaseQAAgent` in `backend/app/retrieval/agent_qa.py`) built directly on top of Phases 1–5 (`InvertedIndexReader`, `SemanticIndex`, `HybridFusionEngine`, `CodeQueryExecutor`, and `GraphStore`).

Instead of stuffing an entire repository into a single LLM prompt, `CodebaseQAAgent`:
1. **Plans & Classifies Intent** (`impact`, `flow`, `dependencies`, `lookup`, `general`) and extracts verified symbol/file entities from the live index.
2. **Executes Multi-Step Retrieval Tool Calls** (`dsl_search`, `hybrid_search`, `blast_radius`, `context_expand`), recording every step with latency and top hits in an auditable `RetrievalStep` trace (and Python `logging`).
3. **Deduplicates Grounded Evidence** into `CitedChunk` records containing verbatim `relative_path`, `start_line`, `end_line`, `symbol_name`, and code `snippet`.
4. **Synthesizes Grounded, Cited Answers** via `LLMClient` over ONLY the numbered `[1]..[K]` retrieved evidence chunks (or via a deterministic citation-grounded synthesizer when `--no-llm` / `use_llm=False` or offline — guaranteeing zero hallucinated files or symbols).
5. Provides **`explain_ripple_impact(...)`** to generate retrieval-grounded blast-radius explanations for breaking or additive code changes.

---

## Deliverables & Files Changed

- `backend/app/retrieval/agent_qa.py` *(NEW)*
  - `RetrievalStep`, `CitedChunk`, `AgentQAResponse` (all with `.to_dict()`)
  - `CodebaseQAAgent` (`ask(...)`, `explain_ripple_impact(...)`)
- `backend/app/retrieval/__init__.py`
  - Exported `RetrievalStep`, `CitedChunk`, `AgentQAResponse`, `CodebaseQAAgent` (44 total public symbols in `app.retrieval.__all__`).
- `backend/app/retrieval/cli.py`
  - Added `ask <repo_path> <question> [--no-llm] [--max-steps 5] [--provider auto|fastembed|hashing] [--index-dir <dir>]` printing visible `RETRIEVAL TRACE`, `ANSWER`, and `CITATIONS` sections.
- `backend/tests/test_agent_qa.py` *(NEW)*
  - 4 real end-to-end tests verifying multi-step impact traces, disk-verified line-range citations, flow & dependency questions, `explain_ripple_impact`, and CLI `ask` subprocess output.

---

## 4 Complete Agentic Q&A Sessions (`tests/fixtures/python_project`)

### Session 1: Signature Breakage / Impact (`intent=impact`, 4 steps, 7 citations, `1.12 ms`)
**Question**: `"What would break if I change decode_token's signature?"`
- **Retrieval Trace**:
  1. `dsl_search` `func:decode_token` → 1 hit (`decode_token` at `auth/jwt_utils.py:9-15`, `0.21 ms`)
  2. `dsl_search` `calls:decode_token` → 1 hit (`AuthService` at `auth/service.py:5-24`, `0.18 ms`)
  3. `blast_radius` `decode_token` → 6 hits (`AuthService` hop 1; `bootstrap_app` `main.py:6-16` & `DataProcessor` `pipeline/processor.py:5-36` hop 2; import hops `auth/service.py`, `main.py`, `pipeline/processor.py`, `0.11 ms`)
  4. `dsl_search` `imports:jwt_utils` → 4 hits (`AuthService`, `login`, `__init__`, `verify_token` in `auth/service.py`, `0.19 ms`)
- **Grounded Answer Summary**: Identifies `decode_token [auth/jwt_utils.py:9-15]`, flags direct caller `AuthService [auth/service.py:5-24]`, importers in `auth/service.py`, and 2-hop transitive dependents `bootstrap_app [main.py:6-16]` and `DataProcessor [pipeline/processor.py:5-36]`.

### Session 2: End-to-End Flow (`intent=flow`, 4 steps, 8 citations, `1.06 ms`)
**Question**: `"How does authentication flow in this codebase?"`
- **Retrieval Trace**:
  1. `hybrid_search` `"How does authentication flow in this codebase?"` → 5 hits (`bootstrap_app`, `AuthService`, ..., `0.28 ms`)
  2. `dsl_search` `called_by:bootstrap_app` → 5 hits (`AuthService`, `DataProcessor`, `login`, `User`, `process_batch`, `0.19 ms`)
  3. `dsl_search` `calls:bootstrap_app` → 0 hits (`0.13 ms`)
  4. `context_expand` around anchor file → 5 hits (`0.21 ms`)
- **Grounded Answer Summary**: Traces execution from `bootstrap_app [main.py:6-16]` through `AuthService [auth/service.py:5-24]`, `login [auth/service.py:10-18]`, `User [models/user.py:9-17]`, and `DataProcessor` / `process_batch [pipeline/processor.py:5-36]`.

### Session 3: Module Dependencies (`intent=dependencies`, 3 steps, 7 citations, `0.72 ms`)
**Question**: `"Which modules import jwt_utils?"`
- **Retrieval Trace**:
  1. `dsl_search` `imports:jwt_utils` → 4 hits in `auth/service.py` (`AuthService`, `login`, `__init__`, `verify_token`, `0.17 ms`)
  2. `dsl_search` `path:auth/jwt_utils.py` → 2 hits (`generate_token`, `decode_token`, `0.13 ms`)
  3. `context_expand` → 5 hits (`0.19 ms`)
- **Grounded Answer Summary**: Lists `auth/service.py` symbols importing `auth/jwt_utils.py` alongside the exported token helpers `generate_token [auth/jwt_utils.py:4-9]` and `decode_token [auth/jwt_utils.py:9-15]`.

### Session 4: Grounded Ripple Impact Helper (`intent=impact`, 4 steps, 7 citations, `0.73 ms`)
**Call**: `agent.explain_ripple_impact("decode_token", change_type="breaking")`
- **Retrieval Trace**:
  1. `dsl_search` `func:decode_token` (`0.13 ms`)
  2. `dsl_search` `calls:decode_token` → `AuthService` (`0.13 ms`)
  3. `blast_radius` → `AuthService` (hop 1), `bootstrap_app` & `DataProcessor` (hop 2) (`0.07 ms`)
  4. `dsl_search` `imports:jwt_utils` (`0.17 ms`)

---

## CLI Demo Command

```bash
python -m app.retrieval.cli ask tests/fixtures/python_project \
  "What would break if I change decode_token's signature?" --no-llm
```

---

## Verification Results

All tests executed with `D:\Nous\backend\.venv\Scripts\python.exe -m pytest`:

| Test Suite | Result | Duration |
| :--- | :--- | ---: |
| `tests/test_agent_qa.py -v` (Phase 6 suite) | **4 passed**, 0 failed | 3.82 s |
| `tests/` (Full backend suite: 58 original + 7 P1 + 7 P2 + 5 P3 + 4 P4 + 4 P5 + 4 P6) | **89 passed**, 0 failed, 0 errors | 86.80 s |

### Phase 6 Test Coverage (`tests/test_agent_qa.py`)
1. `test_impact_question_multi_step_trace_and_grounding` — PASSED
2. `test_flow_and_dependency_questions` — PASSED
3. `test_explain_ripple_impact_grounded` — PASSED
4. `test_cli_ask_subprocess_demo` — PASSED
