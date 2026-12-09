# Phase 1 Summary: Custom Persistent Inverted Index

## Overview

Phase 1 replaces Nous's ephemeral in-memory linear scan (`HybridSearchEngine`) with a **100% custom, on-disk persistent inverted index** written in pure Python (`struct`, `mmap`, `json`, `re`, `pathlib`, `dataclasses`) with **zero off-the-shelf search engines** (no Lucene, Tantivy, Whoosh, or SQLite FTS).

The index is built once along AST chunk boundaries (`ASTChunker`) and persisted under `<repo_root>/.nous/index/`. Across process restarts, `PersistentSearchEngine` and `InvertedIndexReader` open the on-disk index directly via memory mapping (`mmap`) without re-parsing source files or loading the full corpus into RAM, executing Okapi BM25 queries in **~0.5–1.5 ms**.

---

## Architecture & On-Disk Binary Layout

When indexing `<repo_root>`, Nous writes a segmented binary index to `<repo_root>/.nous/index/`:

| File | Format / Structure | Purpose |
| :--- | :--- | :--- |
| `manifest.json` | UTF-8 JSON (`NOUSIDX1`, v1) | Corpus stats (`doc_count`, `live_doc_count`, `term_count`, `avg_doc_len`, `total_tokens`, `next_doc_id`), `tombstones`, and `file_to_doc_ids` mapping |
| `doc_store.idx` | Fixed-width 16-byte `<IQI` records (`doc_id`, `byte_offset`, `byte_len`) | O(1) direct offset lookup into `doc_store.bin` via `mmap` |
| `doc_store.bin` | `<I` length-prefixed UTF-8 JSON payloads | Persisted `CodeChunk` metadata, snippets, and `doc_len` (`\|D\|`) |
| `terms.dict` | Sorted variable-width records (`<H` term_len, UTF-8 term, `<IQI` `doc_freq`, `postings_offset`, `postings_len`) | Lexicographically sorted term dictionary |
| `terms.idx` | Fixed-width 8-byte `<Q` byte offsets | Enables true O(log \|V\|) binary search over `mmap`'d `terms.dict` without loading all terms into Python dicts |
| `postings.bin` | `<I` `num_postings` followed by `<IHH` (`doc_id`, `tf`, `pos_count`) + `<{pos_count}H` positions | Binary packed postings lists sliced on-demand via `mmap` |

---

## Deliverables & Files Changed

### New Modules (`backend/app/retrieval/`)
- `backend/app/retrieval/__init__.py` — Re-exports public Phase 1 retrieval primitives.
- `backend/app/retrieval/tokenizer.py` — `CodeTokenizer` with code-aware identifier splitting (`camelCase`, `PascalCase`, acronyms, `snake_case`, `SCREAMING_SNAKE`, `kebab-case`, dots/slashes), compound identifier preservation, punctuation stripping, and 0-indexed position tracking (capped at `uint16` max 65535).
- `backend/app/retrieval/storage.py` — Binary serialization (`pack_postings`/`unpack_postings`), `IndexManifest`, and `mmap`-backed readers/writers (`DocStoreWriter`/`DocStoreReader`, `TermDictWriter`/`TermDictReader`, `PostingsWriter`/`PostingsReader`).
- `backend/app/retrieval/inverted_index.py` — `InvertedIndexWriter` (full `build` + incremental `append_chunks` with tombstoning and merged postings) and `InvertedIndexReader` (on-demand `mmap` postings lookup, tombstone filtering, and Okapi BM25 ranking with calibrated symbol/path boosts and `kind_filter`).
- `backend/app/retrieval/engine.py` — `PersistentSearchEngine`, a drop-in replacement for `HybridSearchEngine` preserving `root_dir`, `chunker`, `chunks`, `symbols`, `file_asts`, and `SearchResponse` / `SearchResultItem` contracts, plus `load_existing_index()` for cold-start disk loads.
- `backend/app/retrieval/cli.py` — CLI entry point (`python -m app.retrieval.cli`) supporting `index`, `search`, and `inspect`.

### Integration & Tests
- `backend/app/scanner.py` — Wired `PersistentSearchEngine(base_dir, index_dir=index_dir)` into `RepoScanner`.
- `.gitignore` — Added `.nous/` so local and test-generated indexes are never accidentally committed.
- `backend/tests/test_inverted_index.py` — 7 comprehensive end-to-end and unit tests covering tokenization, binary round-trips, lexical recall, true subprocess restart persistence, Okapi BM25 mathematical properties, incremental append/tombstoning, and `RepoScanner` + CLI integration.

---

## Key Engineering Highlights

1. **Okapi BM25 with Code-Specific Ranking**:
   - Standard Okapi BM25 ($\text{IDF}(t) = \ln(1 + \frac{N - df + 0.5}{df + 0.5})$, $k_1 = 1.2$, $b = 0.75$) over live (non-tombstoned) postings, combined with calibrated symbol-name (`exact > prefix > substring`) and relative-path boosts.
2. **Incremental Updates via Tombstoning**:
   - `InvertedIndexWriter.append_chunks()` tombstones outdated `doc_id`s for modified files in `manifest.json`, assigns monotonically increasing `doc_id`s, appends new documents and merged postings, and filters tombstones transparently at query time.
3. **Windows-Safe `mmap` Lifecycle**:
   - All readers implement `.close()` and context managers. `InvertedIndexReader` maintains a thread-safe `WeakSet` registry keyed by resolved `index_dir` so rebuilds/appends cleanly release any open `mmap` handles targeting the same index directory before opening files for writing (`PersistentSearchEngine.search()` transparently reopens if needed).

---

## CLI Process-Restart Demo

Verified on `backend/tests/fixtures/python_project` across separate Python processes (zero re-parsing during `search`):

```bash
# 1. Build persistent index
python -m app.retrieval.cli index tests/fixtures/python_project

# 2. Inspect manifest & binary file sizes
python -m app.retrieval.cli inspect tests/fixtures/python_project

# 3. Query in a fresh process (loads directly from disk via mmap)
python -m app.retrieval.cli search tests/fixtures/python_project "AuthService" --limit 3
python -m app.retrieval.cli search tests/fixtures/python_project "token decode validate" --limit 3
```

### Measured Results (`tests/fixtures/python_project`)
- **Index Build**: 8 files parsed, 18 documents, 171 unique terms, `avg_doc_len = 64.67` tokens, **31,594 bytes (30.85 KB)** on disk (`doc_store.idx` 288 B, `doc_store.bin` 17,094 B, `terms.dict` 4,104 B, `terms.idx` 1,368 B, `postings.bin` 7,628 B, `manifest.json` 1,112 B) in ~333–377 ms.
- **Cold-Process Search `"AuthService"`**: 9 matches in **1.04 ms** — `#1 AuthService (class)` (`auth/service.py:5-24`, score `13.8669`), `#2 bootstrap_app` (`main.py:6-16`, score `4.6244`), `#3 __init__` (`pipeline/processor.py:6-9`, score `3.9561`).
- **Cold-Process Search `"token decode validate"`**: 6 matches in **0.55 ms** — `#1 decode_token` (`auth/jwt_utils.py:9-15`, score `4.3549`), `#2 verify_token` (`auth/service.py:18-24`, score `3.4883`), `#3 generate_token` (`auth/jwt_utils.py:4-9`, score `3.2670`).

---

## Verification Results

All tests executed with `D:\Nous\backend\.venv\Scripts\python.exe -m pytest`:

| Test Suite | Result | Duration |
| :--- | :--- | :--- |
| `tests/test_inverted_index.py -v` (Phase 1 suite) | **7 passed**, 0 failed | 7.39 s |
| `tests/` (Full backend suite: 58 existing + 7 new) | **65 passed**, 0 failed, 0 errors | 55.77 s |

### Phase 1 Test Coverage (`tests/test_inverted_index.py`)
1. `test_code_tokenizer_splitting_and_positions` — PASSED
2. `test_binary_postings_and_doc_store_roundtrip` — PASSED
3. `test_index_build_and_lexical_recall` — PASSED
4. `test_true_process_restart_persistence` — PASSED
5. `test_bm25_mathematical_properties` — PASSED
6. `test_incremental_append_and_tombstone_update` — PASSED
7. `test_repo_scanner_and_cli_restart_demo` — PASSED
