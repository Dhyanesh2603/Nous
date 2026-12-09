# Phase 2 Summary: Incremental Indexing Pipeline

## Overview

Phase 2 upgrades Nous's Phase 1 persistent inverted index with an **Incremental Indexing Pipeline** that detects only added, modified, and deleted source files, re-parses and re-chunks *only* those changed files along AST boundaries (`ParserFactory` + `ASTChunker`), updates *only* the affected postings on disk, and emits verifiable telemetry (`IncrementalUpdateReport`) proving that untouched files and terms are not rewritten.

Key capabilities delivered:
- **Hybrid Change Detection (`ChangeDetector`)**: Fast filesystem fingerprinting (`(mtime_ns, size)` + `sha256` verification so `touch` with identical bytes is a zero-work no-op) plus a Git fast-path (`git diff --name-status` + `git status --porcelain`) with automatic fallback.
- **Targeted Index Updates & Telemetry (`IncrementalIndexer`)**: Parses only changed files, tombstones old chunks, appends new postings, and reports exact `terms_touched` vs `terms_untouched`, `docs_added`, `docs_tombstoned`, and `elapsed_ms`.
- **On-Disk Compaction (`InvertedIndexWriter.compact()`)**: Reclaims tombstoned documents and dead postings bytes while preserving `file_fingerprints`, `last_indexed_commit`, and exact BM25 search scores (supports both manual `compact` and automatic tombstone-ratio compaction).
- **Live Polling Watcher (`IncrementalWatcher`)**: Pure-stdlib background polling watcher with `poll_once()`, `start()`, `stop()`, and context manager support.
- **CLI Subcommands (`cli.py`)**: `update`, `compact`, and `watch` subcommands (plus enhanced `inspect` showing fingerprints and commit SHA).

---

## Architecture & Deliverables

### Modified & New Files
- `backend/app/retrieval/storage.py` & `backend/app/retrieval/__init__.py`
  - Added backwards-compatible optional fields to `IndexManifest`: `file_fingerprints: dict[str, dict[str, Any]]` (`mtime_ns`, `size`, `sha256`) and `last_indexed_commit: Optional[str]`. Phase 1 manifests without these keys load cleanly with defaults.
  - Added `compute_file_fingerprint(path)` using 64 KiB streaming reads.
- `backend/app/retrieval/inverted_index.py`
  - Extended `InvertedIndexWriter.build()` and `append_chunks()` to persist `file_fingerprints` and `last_indexed_commit`.
  - Added `append_chunks_with_stats(...) -> tuple[IndexManifest, dict]` reporting exact `docs_added`, `docs_tombstoned`, `terms_touched`, `terms_untouched`, and `touched_terms`.
  - Added `InvertedIndexWriter.compact() -> IndexManifest` rewriting live documents only (0 tombstones, reclaimed disk space, Windows-safe `close_all_for_dir`).
- `backend/app/retrieval/incremental.py` *(NEW)*
  - `IncrementalUpdateReport`, `ChangeSet`, `get_git_head`
  - `ChangeDetector` (`detect_fs`, `detect_git`, `detect(mode="auto"|"fs"|"git")`)
  - `IncrementalIndexer` (`update(mode="auto", auto_compact=True)` with structured logging and tombstone-ratio auto-compaction)
  - `IncrementalWatcher` (`poll_once()`, `start()`, `stop()`, context manager)
- `backend/app/retrieval/engine.py`
  - Updated `PersistentSearchEngine.index_repository()` to record `file_fingerprints` and `last_indexed_commit`.
  - Added `incremental_update(mode="auto", auto_compact=True)` and `compact()`.
- `backend/app/retrieval/cli.py`
  - Added `update <repo_path> [--mode auto|fs|git] [--index-dir <dir>] [--no-compact]`, `compact <repo_path> [--index-dir <dir>]`, and `watch <repo_path> [--interval 1.0] [--index-dir <dir>]`.
  - Updated `inspect` to display fingerprint count and last indexed commit when present.
- `backend/tests/test_incremental_index.py` *(NEW)*
  - 7 real end-to-end tests covering single-file edits, add/delete tombstoning, no-op & `touch` idempotency, Git fast-path delta detection, compaction, 120-file scaling benchmark, and watcher + CLI subprocesses.

---

## Scaling Benchmark (120-File Codebase)

Measured on a synthetic 120-file Python repository (**360 AST chunks**, **1,253 unique terms**) in `tests/test_incremental_index.py::test_scaling_benchmark_120_files`:

| Operation | Elapsed Time | Speedup vs Full Build | Terms Touched | Terms Untouched |
| :--- | ---: | ---: | ---: | ---: |
| Full initial build (120 files) | `3,497.68 ms` | `1.0x` | `1,253` (100.0%) | `0` |
| No-op incremental update (120 unchanged) | `85.11 ms` | `41.1x` | `0` (0.0%) | `1,253` |
| Single-file incremental update (1 modified, 119 unchanged) | `183.38 ms` | **`19.1x`** | **`40` (3.19%)** | **`1,214` (96.81%)** |

Single-file incremental re-indexing is **19.1x faster** than a full rebuild and touches only **3.19%** of the vocabulary (`+3/-3` docs), confirming that update work scales with change size rather than total repository size.

---

## CLI Demo Commands & Sample Output

```bash
# 1. Build initial persistent index
python -m app.retrieval.cli index <repo_path>

# 2. Run incremental update (auto detects git fast-path or filesystem fingerprints)
python -m app.retrieval.cli update <repo_path> [--mode auto|fs|git] [--no-compact]

# 3. Search immediately reflects edits without re-parsing
python -m app.retrieval.cli search <repo_path> "<query>" --limit 5

# 4. Manually compact tombstones and reclaim disk space
python -m app.retrieval.cli compact <repo_path>

# 5. Live watch mode (polls for edits and incrementally updates on disk)
python -m app.retrieval.cli watch <repo_path> --interval 1.0
```

### Verified CLI Smoke Run (`tests/fixtures/python_project` temp copy)
- **No-op `update --mode fs`**: `+0 added, ~0 modified, -0 deleted, 8 unchanged` | `0 touched, 171 untouched` (`70.85 ms`)
- **Single-file edit (`auth/jwt_utils.py`) `update --mode fs --no-compact`**: `+0 added, ~1 modified, -0 deleted, 7 unchanged` | `+3/-2 docs` | `58 touched, 117 untouched` (`115.54 ms`)
- **Cold-process `search "refresh_quantum_token"`**: `#1 refresh_quantum_token (function)` at `auth/jwt_utils.py:17-19` (`score=38.0265`) in **`0.64 ms`**
- **`compact`**: Documents `19/21 -> 19/19`, Tombstones `2 -> 0`, Index Size `41,679 B -> 35,694 B` (**5,985 B reclaimed**), post-compact search returns identical `score=38.0265` in **`0.53 ms`**.

---

## Verification Results

All tests executed with `D:\Nous\backend\.venv\Scripts\python.exe -m pytest`:

| Test Suite | Result | Duration |
| :--- | :--- | ---: |
| `tests/test_incremental_index.py -v` (Phase 2 suite) | **7 passed**, 0 failed | 15.15 s |
| `tests/` (Full backend suite: 58 original + 7 Phase 1 + 7 Phase 2) | **72 passed**, 0 failed, 0 errors | 55.68 s |

### Phase 2 Test Coverage (`tests/test_incremental_index.py`)
1. `test_single_function_edit_touches_only_file_terms` — PASSED
2. `test_file_addition_and_deletion_tombstoning` — PASSED
3. `test_noop_rerun_and_touch_identical_content` — PASSED
4. `test_git_fast_path_delta_detection` — PASSED
5. `test_compaction_reclaims_tombstones_and_preserves_search` — PASSED
6. `test_scaling_benchmark_120_files` — PASSED
7. `test_watcher_live_edit_and_cli_update_compact` — PASSED
