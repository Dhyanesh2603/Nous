# Phase 5 Design Note: Structured Code Query Language (DSL)

## 1. Overview & Objectives

Natural-language and hybrid queries are great for open-ended discovery, but engineers often know exact structural constraints they want to filter by — e.g.:
- `func:verify_token lang:python`
- `calls:decode_token lang:python`
- `called_by:bootstrap_app path:auth/`
- `kind:class path:service.py "login"`
- `lang:python -path:utils/ calls:generate_token`

**Phase 5 Goal**: Build a real, hand-written **Lexer → Recursive-Descent Parser → Query AST → Execution Engine** that compiles structured DSL queries into filter predicates evaluated directly against our **on-disk inverted index (`DocStore` / `BM25`)**, **hybrid fusion engine**, and **Nous's `GraphStore` (`call_graph` & `dep_graph`)** — never naive substring matching against the raw DSL text.

---

## 2. Grammar & Supported Filter Types (7 Filter Types, Composable with `AND`, `NOT`/`-`, and Free-Text)

### Lexer Tokens
- `FILTER`: `<key>:<value>` where `<value>` can be an unquoted identifier/glob (`auth/*.py`, `decode_token`) or a quoted string (`"verify token"`).
- `NEGATION`: leading `-` or `NOT` before a filter (e.g. `-path:tests/`).
- `AND`: explicit `AND` keyword (implicit between adjacent terms/filters).
- `TEXT` / `PHRASE`: bare words or `"quoted phrases"` passed through to the BM25 / Hybrid Fusion ranker for scoring among constraint-satisfying candidates!
- `LPAREN` / `RPAREN`: optional grouping.

### Supported Filter Predicates (exceeds the 5-filter minimum)
1. **`func:<name>`** (alias `symbol:<name>`, `name:<name>`): matches AST chunk `symbol_name` (case-insensitive substring or glob `*` match; exact matches receive top rank).
2. **`lang:<language>`** (alias `language:<language>`): matches chunk `language` (normalized aliases: `py`→`python`, `ts`→`typescript`, `js`→`javascript`, `rs`→`rust`, `go`→`go`, etc.).
3. **`calls:<target>`**: queries `GraphStore.call_graph` outgoing edges (`u -> v`) to find all symbols that directly call any symbol matching `<target>` (by symbol name or ID).
4. **`called_by:<caller>`** (alias `calledby:<caller>`, `callers:<caller>`): queries `GraphStore.call_graph` incoming edges (`caller -> u`) to find all symbols called by any symbol matching `<caller>`.
5. **`path:<pattern>`** (alias `file:<pattern>`): matches chunk `relative_path` (normalized `/` path substring or `fnmatch` glob like `auth/*.py`).
6. **`kind:<symbol_kind>`** (alias `type:<symbol_kind>`): matches `function`, `method`, `class`, `interface`, etc.
7. **`imports:<module_or_file>`**: queries `GraphStore.dep_graph` outgoing edges (`file_a -> file_b`) to find chunks in files that import `<module_or_file>`.

### Composition & Execution Plan
- Every parsed query produces a structured `ParsedCodeQuery(filters: list[QueryFilter], free_text: str, raw_query: str)`.
- **Constraint Evaluation (Set Intersection / AND)**:
  1. Graph filters (`calls:`, `called_by:`, `imports:`) are resolved directly against `GraphStore.call_graph` and `GraphStore.dep_graph` into candidate `symbol_id` / `file_path` sets.
  2. Metadata filters (`func:`, `lang:`, `path:`, `kind:`) are evaluated against live documents from `InvertedIndexReader` / `DocStoreReader`.
  3. All filters (and negated `-filter` exclusions) are intersected with `AND` semantics.
  4. If `free_text` is present, surviving candidates are ranked by `HybridFusionEngine` (or BM25 if semantic index is absent); if only structured filters are present, candidates are scored deterministically by exact-match specificity + graph degree.
- Syntax errors (e.g., unknown filter key, unterminated quote, empty filter value) raise a clean `DSLParseError(message, position)`.

---

## 3. Deliverables & Verification

1. `backend/app/retrieval/query_dsl.py`: `Token`, `DSLParseError`, `QueryFilter`, `ParsedCodeQuery`, `CodeQueryLexer`, `CodeQueryParser`, `CodeQueryExecutor`, `DSLSearchResponse`, `is_structured_query(q)`.
2. `backend/app/retrieval/cli.py`: `dsl-search <repo_path> "<dsl_query>" [--limit 10]` showing parsed AST filters + matched results.
3. `backend/tests/test_query_dsl.py`: Lexer/parser unit tests (including error cases), all 7 filter types verified against `tests/fixtures/python_project`, multi-filter `AND` + negation + free-text composition, and CLI demo.
4. `PHASE_5_SUMMARY.md`: Grammar reference, demo queries & outputs, and test results.
