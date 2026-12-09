"""Comprehensive Phase 2 test suite: Incremental Indexing Pipeline & Scaling Benchmark.

Covers:
1. Single-function edit touches ONLY that file's terms (terms_touched << terms_untouched)
   and immediately updates BM25 search results
2. File addition & deletion (tombstoning) reflected accurately
3. No-op re-run AND os.utime touch with identical content parse 0 files and touch 0 terms
4. Git fast-path delta detection on a real temporary git repo (mode="git")
5. Compaction reclaims tombstones, shrinks disk size, and preserves search accuracy
6. Scaling benchmark on a synthetic 120-file codebase proving incremental 1-file update
   is dramatically faster than full rebuild and touches < 10% of terms
7. IncrementalWatcher live edit detection + CLI update/compact subprocess demo
"""

from __future__ import annotations

import os
import subprocess
import sys
import threading
import time
from pathlib import Path

import pytest

from app.retrieval.engine import PersistentSearchEngine
from app.retrieval.incremental import (
    IncrementalIndexer,
    IncrementalUpdateReport,
    IncrementalWatcher,
)
from app.retrieval.inverted_index import InvertedIndexReader, InvertedIndexWriter
from app.retrieval.storage import IndexManifest

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _dir_size_bytes(directory: Path) -> int:
    return sum(p.stat().st_size for p in directory.iterdir() if p.is_file())


def _write_py(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")


def _run_git(repo: Path, *args: str) -> subprocess.CompletedProcess[str]:
    proc = subprocess.run(
        ["git", *args],
        cwd=str(repo),
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, f"git {' '.join(args)} failed: {proc.stderr}"
    return proc


def test_single_function_edit_touches_only_file_terms(tmp_path: Path):
    """Modifying one function in one file must touch only that file's terms
    (terms_touched << terms_untouched) and immediately reflect in BM25 search.
    """
    repo = tmp_path / "repo"
    index_dir = tmp_path / "idx"

    # Create 10 distinct Python modules with purely alphabetic unique vocabularies
    markers = [
        "zephyralpha",
        "zephyrbeta",
        "zephyrgamma",
        "zephyrdelta",
        "zephyrepsilon",
        "zephyrzeta",
        "zephyreta",
        "zephyrtheta",
        "zephyriota",
        "zephyrkappa",
    ]
    for i, marker in enumerate(markers):
        _write_py(
            repo / f"module_{i}.py",
            (
                f"def compute_metric_{i}(payload_{i}):\n"
                f'    """Handles {marker} processing."""\n'
                f"    result_{i} = payload_{i} + {i}\n"
                f"    return result_{i}\n\n"
                f"def auxiliary_helper_{i}(record_{i}):\n"
                f"    return record_{i}\n"
            ),
        )

    indexer = IncrementalIndexer(repo, index_dir=index_dir)
    initial = indexer.update(mode="fs", auto_compact=False)
    assert initial.mode == "full"
    assert len(initial.files_added) == 10
    assert initial.docs_added == 20

    # Edit ONE function in module_0.py: replace zephyralpha with quantumomega
    _write_py(
        repo / "module_0.py",
        (
            "def compute_metric_0(payload_0):\n"
            '    """Handles quantumomega processing."""\n'
            "    result_0 = payload_0 + 42\n"
            "    return result_0\n\n"
            "def auxiliary_helper_0(record_0):\n"
            "    return record_0\n"
        ),
    )

    report = indexer.update(mode="fs", auto_compact=False)
    assert report.mode == "fs"
    assert report.files_added == []
    assert report.files_modified == ["module_0.py"]
    assert report.files_deleted == []
    assert report.files_unchanged == 9
    assert report.docs_tombstoned == 2
    assert report.docs_added == 2
    assert report.terms_touched > 0
    assert report.terms_untouched > 0
    assert report.terms_touched < report.terms_untouched

    # Verify BM25 immediately reflects the edit while preserving untouched modules
    with InvertedIndexReader.open(index_dir) as reader:
        new_hits = reader.bm25_search("quantumomega")
        assert len(new_hits) == 1
        assert new_hits[0][1]["symbol_name"] == "compute_metric_0"

        old_hits = reader.bm25_search("zephyralpha")
        assert old_hits == []

        untouched_hits = reader.bm25_search("zephyrtheta")
        assert len(untouched_hits) == 1
        assert untouched_hits[0][1]["symbol_name"] == "compute_metric_7"


def test_file_addition_and_deletion_tombstoning(tmp_path: Path):
    """Adding a new file and deleting an existing file must accurately update
    postings, tombstones, live_doc_count, and search results.
    """
    repo = tmp_path / "repo"
    index_dir = tmp_path / "idx"

    _write_py(
        repo / "keep_a.py",
        "def keep_alpha():\n    return 'stablealpha'\n",
    )
    _write_py(
        repo / "keep_b.py",
        "def keep_beta():\n    return 'stablebeta'\n",
    )
    _write_py(
        repo / "obsolete.py",
        "def remove_me():\n    return 'vanishingomega'\n",
    )

    indexer = IncrementalIndexer(repo, index_dir=index_dir)
    init_report = indexer.update(mode="fs", auto_compact=False)
    assert init_report.docs_added == 3

    # Delete obsolete.py and add brand_new.py
    (repo / "obsolete.py").unlink()
    _write_py(
        repo / "brand_new.py",
        "def fresh_entrypoint():\n    return 'arrivalzeta'\n",
    )

    report = indexer.update(mode="fs", auto_compact=False)
    assert report.files_added == ["brand_new.py"]
    assert report.files_modified == []
    assert report.files_deleted == ["obsolete.py"]
    assert report.files_unchanged == 2
    assert report.docs_added == 1
    assert report.docs_tombstoned == 1

    with InvertedIndexReader.open(index_dir) as reader:
        assert reader.manifest.live_doc_count == 3
        assert len(reader.manifest.tombstones) == 1
        assert reader.bm25_search("vanishingomega") == []
        new_hits = reader.bm25_search("arrivalzeta")
        assert len(new_hits) == 1
        assert new_hits[0][1]["symbol_name"] == "fresh_entrypoint"
        assert len(reader.bm25_search("stablealpha")) == 1


def test_noop_rerun_and_touch_identical_content(tmp_path: Path):
    """No-op re-run AND os.utime touch with identical content must parse 0 files
    and touch 0 terms.
    """
    repo = tmp_path / "repo"
    index_dir = tmp_path / "idx"

    for i in range(4):
        _write_py(
            repo / f"svc_{i}.py",
            f"def service_fn_{i}():\n    return 'constantval{i}'\n",
        )

    indexer = IncrementalIndexer(repo, index_dir=index_dir)
    indexer.update(mode="fs", auto_compact=False)

    # 1. Pure no-op re-run
    noop = indexer.update(mode="fs", auto_compact=False)
    assert noop.files_added == []
    assert noop.files_modified == []
    assert noop.files_deleted == []
    assert noop.files_unchanged == 4
    assert noop.docs_added == 0
    assert noop.docs_tombstoned == 0
    assert noop.terms_touched == 0
    assert noop.terms_untouched > 0

    # 2. Touch svc_1.py with future mtime but identical bytes
    target = repo / "svc_1.py"
    future = time.time() + 120.0
    os.utime(target, (future, future))

    touched_report = indexer.update(mode="fs", auto_compact=False)
    assert touched_report.files_added == []
    assert touched_report.files_modified == []
    assert touched_report.files_deleted == []
    assert touched_report.files_unchanged == 4
    assert touched_report.docs_added == 0
    assert touched_report.docs_tombstoned == 0
    assert touched_report.terms_touched == 0
    assert touched_report.terms_untouched > 0


def test_git_fast_path_delta_detection(tmp_path: Path):
    """Git fast-path (mode='git') must detect committed diffs, working-tree edits,
    untracked additions, and deletions on a real temporary git repository.
    """
    repo = tmp_path / "git_repo"
    index_dir = tmp_path / "git_idx"
    repo.mkdir()

    _run_git(repo, "init")
    _run_git(repo, "config", "user.name", "Test User")
    _run_git(repo, "config", "user.email", "test@example.com")

    _write_py(repo / "committed_edit.py", "def v1_func():\n    return 'oldcommitval'\n")
    _write_py(repo / "dirty_edit.py", "def dirty_fn():\n    return 'olddirtyval'\n")
    _write_py(repo / "to_delete.py", "def gone_fn():\n    return 'deletedgitval'\n")
    _write_py(repo / "untouched.py", "def steady_fn():\n    return 'steadygitval'\n")

    _run_git(repo, "add", ".")
    _run_git(repo, "commit", "-m", "initial")

    indexer = IncrementalIndexer(repo, index_dir=index_dir)
    init_rep = indexer.update(mode="auto", auto_compact=False)
    assert init_rep.mode == "full"

    manifest_before = IndexManifest.load(index_dir / "manifest.json")
    assert manifest_before.last_indexed_commit is not None
    assert len(manifest_before.last_indexed_commit) == 40

    # 1. Committed modification + committed deletion
    _write_py(repo / "committed_edit.py", "def v2_func():\n    return 'newcommitval'\n")
    (repo / "to_delete.py").unlink()
    _run_git(repo, "add", "-A")
    _run_git(repo, "commit", "-m", "update and delete")

    # 2. Uncommitted working-tree modification + untracked addition
    _write_py(repo / "dirty_edit.py", "def dirty_fn():\n    return 'newdirtyval'\n")
    _write_py(repo / "untracked_new.py", "def untracked_fn():\n    return 'untrackedgitval'\n")

    report = indexer.update(mode="git", auto_compact=False)
    assert report.mode == "git"
    assert report.files_added == ["untracked_new.py"]
    assert report.files_modified == ["committed_edit.py", "dirty_edit.py"]
    assert report.files_deleted == ["to_delete.py"]
    assert report.files_unchanged == 1

    with InvertedIndexReader.open(index_dir) as reader:
        assert reader.bm25_search("oldcommitval") == []
        assert reader.bm25_search("olddirtyval") == []
        assert reader.bm25_search("deletedgitval") == []
        assert len(reader.bm25_search("newcommitval")) == 1
        assert len(reader.bm25_search("newdirtyval")) == 1
        assert len(reader.bm25_search("untrackedgitval")) == 1
        assert len(reader.bm25_search("steadygitval")) == 1


def test_compaction_reclaims_tombstones_and_preserves_search(tmp_path: Path):
    """Compaction must eliminate tombstones, shrink on-disk index size, preserve
    file_fingerprints, and preserve exact BM25 search rankings & scores.
    """
    repo = tmp_path / "compact_repo"
    index_dir = tmp_path / "compact_idx"

    keep_markers = [
        "compactzero",
        "compactone",
        "compacttwo",
        "compactthree",
        "compactfour",
        "compactfive",
    ]
    for i, marker in enumerate(keep_markers):
        _write_py(
            repo / f"file_{i}.py",
            (
                f"def handler_{i}(arg_{i}):\n"
                f"    # payload marker {marker}\n"
                f"    data = '{'x' * 300}'\n"
                f"    return data\n"
            ),
        )

    indexer = IncrementalIndexer(repo, index_dir=index_dir)
    indexer.update(mode="fs", auto_compact=False)

    # Repeatedly modify file_0 and file_1, and delete file_5 to accumulate dead space
    for rev in range(4):
        _write_py(
            repo / "file_0.py",
            f"def handler_0(arg_0):\n    # rev{rev} payload\n    return '{'y' * 400}'\n",
        )
        _write_py(
            repo / "file_1.py",
            f"def handler_1(arg_1):\n    # rev{rev} payload\n    return '{'z' * 400}'\n",
        )
        indexer.update(mode="fs", auto_compact=False)

    (repo / "file_5.py").unlink()
    indexer.update(mode="fs", auto_compact=False)

    pre_manifest = IndexManifest.load(index_dir / "manifest.json")
    assert len(pre_manifest.tombstones) >= 9
    assert pre_manifest.doc_count > pre_manifest.live_doc_count
    pre_bytes = _dir_size_bytes(index_dir)

    with InvertedIndexReader.open(index_dir) as reader:
        pre_hits = reader.bm25_search("compactthree")
        assert len(pre_hits) == 1
        pre_score = pre_hits[0][0]
        pre_symbol = pre_hits[0][1]["symbol_name"]

    # Run compaction via PersistentSearchEngine.compact()
    with PersistentSearchEngine(str(repo), index_dir=str(index_dir)) as engine:
        post_manifest = engine.compact()
        assert post_manifest.tombstones == []
        assert post_manifest.doc_count == post_manifest.live_doc_count == 5
        assert set(post_manifest.file_fingerprints.keys()) == set(
            pre_manifest.file_fingerprints.keys()
        )

        post_bytes = _dir_size_bytes(index_dir)
        assert post_bytes < pre_bytes

        post_hits = engine.reader.bm25_search("compactthree")
        assert len(post_hits) == 1
        assert post_hits[0][1]["symbol_name"] == pre_symbol
        assert post_hits[0][0] == pytest.approx(pre_score, rel=1e-6)
        assert engine.reader.bm25_search("compactfive") == []


def test_scaling_benchmark_120_files(tmp_path: Path):
    """On a synthetic 120-file Python codebase, a 1-file incremental update must be
    dramatically faster than a full rebuild and touch < 10% of total terms.
    """
    repo = tmp_path / "bench_120"
    index_dir = tmp_path / "bench_idx"
    num_files = 120

    for i in range(num_files):
        pkg = f"pkg_{i // 10:02d}"
        _write_py(
            repo / pkg / f"mod_{i:03d}.py",
            (
                f"class ServiceNode{i:03d}:\n"
                f'    """Manages uniqdomain{i:03d} state transitions."""\n'
                f"    def execute_step_{i:03d}(self, payload_{i:03d}):\n"
                f"        token = 'sigalpha{i:03d}'\n"
                f"        return (payload_{i:03d}, token)\n\n"
                f"def helper_transform_{i:03d}(value_{i:03d}):\n"
                f"    return f'auxbeta{i:03d}:{{value_{i:03d}}}'\n"
            ),
        )

    indexer = IncrementalIndexer(repo, index_dir=index_dir)

    # Full initial build
    full_report = indexer.update(mode="fs", auto_compact=False)
    assert full_report.mode == "full"
    assert len(full_report.files_added) == num_files
    full_ms = full_report.elapsed_ms

    # Modify exactly 1 function in 1 file
    target_rel = "pkg_00/mod_000.py"
    _write_py(
        repo / target_rel,
        (
            "class ServiceNode000:\n"
            '    """Manages benchupdatedomega state transitions."""\n'
            "    def execute_step_000(self, payload_000):\n"
            "        token = 'sigalpha000'\n"
            "        return (payload_000, token)\n\n"
            "def helper_transform_000(value_000):\n"
            "    return f'auxbeta000:{value_000}'\n"
        ),
    )

    inc_report = indexer.update(mode="fs", auto_compact=False)
    inc_ms = inc_report.elapsed_ms

    assert inc_report.files_modified == [target_rel]
    assert inc_report.files_unchanged == num_files - 1

    total_terms = inc_report.terms_touched + inc_report.terms_untouched
    touched_ratio = inc_report.terms_touched / total_terms
    assert touched_ratio < 0.10, (
        f"Expected < 10% terms touched, got {touched_ratio:.2%} "
        f"({inc_report.terms_touched}/{total_terms})"
    )
    assert inc_ms < full_ms, (
        f"Expected incremental ({inc_ms:.2f}ms) faster than full ({full_ms:.2f}ms)"
    )

    with InvertedIndexReader.open(index_dir) as reader:
        hits = reader.bm25_search("benchupdatedomega")
        assert len(hits) >= 1
        assert hits[0][1]["relative_path"] == target_rel


def test_watcher_live_edit_and_cli_update_compact(tmp_path: Path):
    """Verify IncrementalWatcher detects a live file modification in the background
    AND CLI update/compact subprocesses work end-to-end.
    """
    # --- Part A: IncrementalWatcher live edit detection ---
    watch_repo = tmp_path / "watch_repo"
    watch_idx = tmp_path / "watch_idx"
    _write_py(watch_repo / "app.py", "def live_fn():\n    return 'beforewatch'\n")
    _write_py(watch_repo / "other.py", "def other_fn():\n    return 'otherval'\n")

    indexer = IncrementalIndexer(watch_repo, index_dir=watch_idx)
    indexer.update(mode="fs", auto_compact=False)

    observed: list[IncrementalUpdateReport] = []
    fired = threading.Event()

    def _on_update(rep: IncrementalUpdateReport) -> None:
        observed.append(rep)
        fired.set()

    with IncrementalWatcher(
        indexer, interval_sec=0.05, on_update=_on_update, mode="fs", auto_compact=False
    ):
        time.sleep(0.08)
        _write_py(watch_repo / "app.py", "def live_fn():\n    return 'afterwatchlive'\n")
        assert fired.wait(timeout=5.0), "IncrementalWatcher did not fire within 5s"

    assert len(observed) >= 1
    assert "app.py" in observed[0].files_modified

    with InvertedIndexReader.open(watch_idx) as reader:
        assert reader.bm25_search("beforewatch") == []
        hits = reader.bm25_search("afterwatchlive")
        assert len(hits) == 1
        assert hits[0][1]["symbol_name"] == "live_fn"

    # --- Part B: CLI update & compact subprocess demo ---
    cli_repo = tmp_path / "cli_repo"
    cli_idx = tmp_path / "cli_idx"
    _write_py(cli_repo / "alpha.py", "def alpha_fn():\n    return 'clioriginaltoken'\n")
    _write_py(cli_repo / "beta.py", "def beta_fn():\n    return 'clibetastable'\n")

    # 1. Initial CLI index
    p_idx = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "index",
            str(cli_repo),
            "--index-dir",
            str(cli_idx),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_idx.returncode == 0, f"CLI index failed:\n{p_idx.stdout}\n{p_idx.stderr}"

    # 2. Modify alpha.py and run CLI update (--no-compact so tombstones exist for compact step)
    _write_py(cli_repo / "alpha.py", "def alpha_fn():\n    return 'cliupdatedtoken'\n")
    p_upd = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "update",
            str(cli_repo),
            "--mode",
            "fs",
            "--no-compact",
            "--index-dir",
            str(cli_idx),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_upd.returncode == 0, f"CLI update failed:\n{p_upd.stdout}\n{p_upd.stderr}"
    assert "~1 modified" in p_upd.stdout
    assert "touched" in p_upd.stdout

    # 3. Search via fresh CLI process confirms updated term
    p_search = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "search",
            str(cli_repo),
            "cliupdatedtoken",
            "--index-dir",
            str(cli_idx),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_search.returncode == 0, f"CLI search failed:\n{p_search.stdout}\n{p_search.stderr}"
    assert "alpha_fn" in p_search.stdout

    # 4. Run CLI compact and verify tombstones reclaimed
    p_compact = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "compact",
            str(cli_repo),
            "--index-dir",
            str(cli_idx),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_compact.returncode == 0, f"CLI compact failed:\n{p_compact.stdout}\n{p_compact.stderr}"

    final_manifest = IndexManifest.load(cli_idx / "manifest.json")
    assert final_manifest.tombstones == []
    assert final_manifest.doc_count == final_manifest.live_doc_count == 2
