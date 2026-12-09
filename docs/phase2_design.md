# Phase 2 Design Note: Incremental Indexing Pipeline

## 1. Overview & Objectives

In Phase 1, we built a persistent on-disk inverted index (`doc_store`, `terms.dict`, `postings.bin`, `manifest.json`) with tombstone-based `append_chunks()` support. However, `RepoScanner.scan_and_index()` and `cli.py index` still re-walk and re-parse the entire repository on every run.

**Phase 2 Goal**: Build an **Incremental Indexing Pipeline** that detects only added, modified, and deleted files, re-parses and re-chunks *only* those changed files along AST boundaries, updates *only* the affected postings/entries in the on-disk inverted index, and emits verifiable telemetry proving that untouched files and terms were not modified.

**Definition of Done**:
- Modify one function in one file, run incremental re-index, and confirm (via structured `IncrementalUpdateReport` telemetry, logging, and automated tests) that only that file's terms were touched and query results immediately reflect the change.
- Demonstrate that incremental re-index time scales with change size, not total codebase size.

---

## 2. Architecture Decisions & Tradeoff Analysis

We evaluated 3 approaches for change detection and incremental indexing:

### Option A: Hybrid Fingerprint + Git Fast-Path + Polling Watcher [RECOMMENDED]
- **How it works**:
  - Extend `IndexManifest` (backwards-compatible with Phase 1 defaults) with:
    - `file_fingerprints: dict[str, FileFingerprint]` (`mtime_ns`, `size`, `sha256`) keyed by normalized relative path.
    - `last_indexed_commit: Optional[str]` (HEAD commit hash when indexed in a git repository).
  - **Auto mode (`mode="auto"`)**:
    1. If the repo is a git repo and `last_indexed_commit` is present, query `git diff --name-status <last_commit> HEAD` + `git status --porcelain` to obtain candidate changed/untracked/deleted files in O(changes).
    2. Otherwise (or in `mode="fs"`), walk the repo and compare `(mtime_ns, size)` against `file_fingerprints`, computing SHA-256 only when `mtime_ns` or `size` differs (avoiding unnecessary re-parses on `touch` or no-op saves).
  - **Targeted Pipeline**:
    - Parse ONLY added/modified files with `ParserFactory` and chunk ONLY those files with `ASTChunker`.
    - Call `InvertedIndexWriter.append_chunks(new_chunks, replace_files=modified | deleted)` which returns an `IncrementalUpdateReport` recording `terms_touched`, `terms_untouched`, `docs_tombstoned`, `docs_added`, and `elapsed_ms`.
  - **Watcher (`IncrementalWatcher`)**:
    - Pure-stdlib polling loop (configurable interval, debounced) calling `IncrementalIndexer.update()` when filesystem changes occur. Zero extra third-party dependencies, reliable across Windows/Linux/macOS.
  - **Compaction (`InvertedIndexWriter.compact()`)**:
    - Rewrites `doc_store`, `postings.bin`, and `terms.dict` from live documents only, clearing tombstones and reclaiming dead disk space when triggered manually or above a configurable tombstone ratio.
- **Pros**:
  - Works on BOTH git repositories and plain local directories (including uploaded/extracted ZIPs).
  - Backwards-compatible with Phase 1 manifests (missing `file_fingerprints` gracefully defaults to `{}`).
  - Zero new external dependencies.
  - Strictly verifiable: `IncrementalUpdateReport` exposes exact `terms_touched` vs `terms_untouched` counts.
- **Cons**:
  - In `fs` mode on very large repos (>50k files), `os.walk` + `stat` takes ~100–300ms (mitigated by `git` fast-path).

### Option B: Git-Diff-Only Incremental Mode
- **How it works**: Exclusively relies on `git diff` against `last_indexed_commit`.
- **Pros**: Fast on git repos.
- **Cons**: Fails completely on non-git directories, uploaded ZIP archives, and unit test temp directories unless initialized as git repos.

### Option C: OS-Native File-Watcher Daemon (`watchdog`) Only
- **How it works**: Always-on background daemon listening to OS filesystem events (`ReadDirectoryChangesW` / `inotify`).
- **Pros**: Sub-second reactive updates while running.
- **Cons**: Misses offline edits made while the watcher wasn't running; adds third-party dependency; OS event queues can drop bursts on Windows.

### Decision
We select **Option A (Hybrid Fingerprint + Git Fast-Path + Stdlib Polling Watcher)** because it handles offline edits, git repos, non-git directories, and live watching cleanly with zero new dependencies and full backwards compatibility with Phase 1.

---

## 3. Data Structures & Telemetry Contract

### Backwards-Compatible `IndexManifest` Additions
```json
{
  "last_indexed_commit": "e5da4f0...",
  "file_fingerprints": {
    "auth/service.py": {
      "mtime_ns": 1733770000000000000,
      "size": 842,
      "sha256": "a3f9..."
    }
  }
}
```
Existing Phase 1 `manifest.json` files without these keys load cleanly with `last_indexed_commit=None` and `file_fingerprints={}`.

### `IncrementalUpdateReport`
Returned by `IncrementalIndexer.update()` and `PersistentSearchEngine.incremental_update()`:
- `mode`: `"fs" | "git" | "full"`
- `files_added`: `list[str]`
- `files_modified`: `list[str]`
- `files_deleted`: `list[str]`
- `files_unchanged`: `int`
- `docs_added`: `int`
- `docs_tombstoned`: `int`
- `terms_touched`: `int` (exact count of terms whose postings were written/updated)
- `terms_untouched`: `int` (exact count of existing terms whose postings were NOT rewritten)
- `touched_term_sample`: `list[str]` (up to 20 sample terms for logging/debugging)
- `compacted`: `bool`
- `elapsed_ms`: `float`

---

## 4. Deliverables & Demo Plan

1. **Modules**:
   - `backend/app/retrieval/storage.py`: backwards-compatible `file_fingerprints` + `last_indexed_commit` on `IndexManifest`.
   - `backend/app/retrieval/inverted_index.py`: return term-touch stats from `append_chunks()` + add `compact()` method.
   - `backend/app/retrieval/incremental.py`: `ChangeDetector` (FS fingerprint + Git fast-path), `IncrementalIndexer`, `IncrementalWatcher`, `IncrementalUpdateReport`.
   - `backend/app/retrieval/engine.py`: `incremental_update()` & `compact()` on `PersistentSearchEngine`.
   - `backend/app/retrieval/cli.py`: `update`, `compact`, and `watch` subcommands.
2. **Tests** (`backend/tests/test_incremental_index.py`):
   - Single-function modification updates ONLY that file's terms (`terms_touched << terms_untouched`) and immediately reflects in BM25 search.
   - File addition and file deletion (tombstoning) reflected accurately.
   - No-op re-run (no files changed, or `touch` with identical content) parses 0 files and touches 0 terms.
   - Git fast-path delta detection on a real temporary git repo.
   - Compaction reclaims tombstones and preserves exact search scores/results.
   - Scaling benchmark test: on a synthetic 150-file codebase, incremental single-file update is dramatically faster than full rebuild and proportional to change size.
   - Watcher detects a live file modification and triggers incremental update.
3. **Summary**: `PHASE_2_SUMMARY.md` with demo commands and benchmark numbers.
