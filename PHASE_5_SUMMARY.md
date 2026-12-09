# Phase 5 Summary: Structured Code Query Language (DSL)

## Overview

Phase 5 adds a hand-written **Structured Code Query Language (DSL)** compiler and constraint execution engine (`backend/app/retrieval/query_dsl.py`) to Nous. Rather than naive substring matching, DSL queries pass through a real **character-by-character Lexer → Recursive-Descent Parser → Query AST (`ParsedCodeQuery`) → Constraint Executor (`CodeQueryExecutor`)** that evaluates structural predicates directly against:
- **GraphStore (`call_graph` & `dep_graph`)** for `calls:`, `called_by:`, and `imports:`
- **On-disk Inverted Index (`InvertedIndexReader` / `DocStore`)** for `func:`, `lang:`, `path:`, and `kind:`
- **Hybrid Fusion / BM25 Ranker** when free-text terms or quoted phrases are combined with structured filters

---

## Grammar & Supported Filter Reference

### Syntax Features
- **7 Canonical Filter Predicates** (with ergonomic aliases):
  | Filter | Aliases | Evaluation Target | Example |
  | :--- | :--- | :--- | :--- |
  | `func:<name>` | `symbol:`, `name:` | AST `symbol_name` (case-insensitive substring or `*` glob) | `func:*_token`, `func:verify_token` |
  | `lang:<language>` | `language:` | Chunk `language` (`py`→`python`, `ts`→`typescript`, `js`→`javascript`, `rs`→`rust`, `go`, `java`, `cpp`, `c`) | `lang:py` |
  | `calls:<target>` | — | Outgoing edges `u -> v` in `GraphStore.call_graph` | `calls:decode_token` |
  | `called_by:<caller>` | `calledby:`, `callers:` | Incoming edges `caller -> u` in `GraphStore.call_graph` | `called_by:bootstrap_app` |
  | `path:<pattern>` | `file:` | Normalized relative path substring or `fnmatch` glob | `path:auth/*.py` |
  | `kind:<kind>` | `type:` | AST symbol kind (`function`, `class`, `method`, etc.) | `kind:class` |
  | `imports:<module>` | — | Outgoing edges `file_a -> file_b` in `GraphStore.dep_graph` | `imports:jwt_utils` |
- **Composition**: Explicit `AND` keyword or implicit conjunction between adjacent filters/terms, plus optional `(...)` grouping.
- **Negation**: Leading `-` (e.g., `-path:utils/`) or `NOT` keyword (e.g., `NOT kind:class`).
- **Quoted Values & Phrases**: Supports `key:"quoted value"` and `"quoted phrases"` passed to the BM25 / Hybrid Fusion ranker.
- **Syntax Diagnostics**: Raises `DSLParseError(message, position)` on unknown filter keys, unterminated quotes, empty filter values, and unbalanced parentheses.

---

## Deliverables & Files Changed

- `backend/app/retrieval/query_dsl.py` *(NEW)*
  - `DSLParseError`, `Token`, `QueryFilter`, `ParsedCodeQuery`, `DSLResultItem`, `DSLSearchResponse`
  - `CodeQueryLexer` (character-by-character scanner), `CodeQueryParser` (recursive-descent parser), `is_structured_query(query)`
  - `CodeQueryExecutor` (graph + metadata set intersection, negation, deterministic or hybrid/BM25 free-text ranking, per-hit `matched_constraints`)
- `backend/app/retrieval/__init__.py`
  - Exported all 9 Phase 5 DSL symbols (40 total public symbols in `app.retrieval.__all__`).
- `backend/app/retrieval/cli.py`
  - Added `dsl-search <repo_path> <query> [--limit 10] [--index-dir <dir>]` printing parsed AST filters, matched constraints per hit, snippets, timing, and caret-annotated syntax diagnostics (exit code 2 on `DSLParseError`).
- `backend/tests/test_query_dsl.py` *(NEW)*
  - 4 real test suites covering lexer/parser + 7 error cases, all 7 filter types independently with zero false positives, `AND` + negation + free-text composition, and CLI subprocess execution.

---

## CLI Demo Queries & Outputs

Verified on `backend/tests/fixtures/python_project`:

```bash
# 1. Call-graph outgoing filter + language alias
python -m app.retrieval.cli dsl-search tests/fixtures/python_project "calls:decode_token lang:py"

# 2. Call-graph incoming filter + negated path exclusion
python -m app.retrieval.cli dsl-search tests/fixtures/python_project "called_by:bootstrap_app -path:utils/"

# 3. Glob path + symbol kind + free-text BM25 ranking
python -m app.retrieval.cli dsl-search tests/fixtures/python_project "kind:function path:auth/*.py token"

# 4. Syntax error handling (exits code 2 with caret position)
python -m app.retrieval.cli dsl-search tests/fixtures/python_project "bogus:value"
```

### Measured CLI Results
- `calls:decode_token lang:py` → `Parsed AST: filters=[calls:decode_token AND lang:python]`, **1 match** (`AuthService`, `auth/service.py:5-24`) in **`0.95 ms`**.
- `called_by:bootstrap_app -path:utils/` → **5 matches** (`AuthService`, `DataProcessor`, `login`, `User`, `process_batch`) in **`0.87 ms`**.
- `kind:function path:auth/*.py token` → **4 matches** ranked by BM25 (`verify_token`, `decode_token`, `generate_token`, `login`) in **`2.63 ms`**.
- `bogus:value` → `DSL Syntax Error: Unknown filter key 'bogus'... (at position 0)` with caret indicator, exit code `2`.

---

## Verification Results

All tests executed with `D:\Nous\backend\.venv\Scripts\python.exe -m pytest`:

| Test Suite | Result | Duration |
| :--- | :--- | ---: |
| `tests/test_query_dsl.py -v` (Phase 5 suite) | **4 passed**, 0 failed | 7.19 s |
| `tests/` (Full backend suite: 58 original + 7 P1 + 7 P2 + 5 P3 + 4 P4 + 4 P5) | **85 passed**, 0 failed, 0 errors | 169.74 s |

### Phase 5 Test Coverage (`tests/test_query_dsl.py`)
1. `test_dsl_lexer_and_parser_all_features_and_errors` — PASSED
2. `test_dsl_all_seven_filters_on_python_project` — PASSED
3. `test_dsl_and_composition_negation_and_free_text` — PASSED
4. `test_cli_dsl_search_valid_and_invalid` — PASSED
