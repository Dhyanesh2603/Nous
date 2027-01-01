import os
import stat
import subprocess
from pathlib import Path
import pytest
from app.scanner import RepoScanner
from app.git_cloner import GitCloner, _force_rmtree
from app.config import settings
from app.state import app_state


def test_single_file_scan():
    single_file = str((settings.FIXTURES_DIR / "python_project" / "main.py").resolve())
    scanner = RepoScanner(single_file)
    assert scanner.is_single_file is True

    result = scanner.scan_and_index()
    assert result["is_single_file"] is True
    assert result["total_files_parsed"] == 1
    assert result["total_symbols"] >= 1
    assert result["total_facts"] >= 5

    # Check graph store nodes
    graph_res = scanner.graph_store.get_react_flow_graph(view_mode="file")
    assert len(graph_res.nodes) >= 1
    assert any(n.data.get("relativePath") == "main.py" for n in graph_res.nodes)
    scanner.close()


def test_git_cloner_url_detection_and_tree_branch():
    cloner = GitCloner()
    assert cloner.is_git_url("https://github.com/fastapi/fastapi") is True
    assert cloner.is_git_url("https://gitlab.com/owner/repo.git") is True
    assert cloner.is_git_url("github.com/Dhyanesh2603/Nous") is True
    assert cloner.is_git_url("D:\\local\\folder") is False
    assert cloner.is_git_url("C:/Users/app") is False

    assert cloner.normalize_url("github.com/owner/repo/") == "https://github.com/owner/repo"
    assert cloner.normalize_url("https://github.com/owner/repo/tree/feature-x") == "https://github.com/owner/repo"
    assert cloner.extract_branch_from_url("https://github.com/owner/repo/tree/feature-x") == "feature-x"
    assert cloner.extract_branch_from_url("https://github.com/owner/repo") is None


def test_force_rmtree_removes_windows_readonly_files(tmp_path: Path):
    """Verify _force_rmtree deletes directories containing Windows read-only .git pack files."""
    repo_dir = tmp_path / "ro_repo"
    pack_dir = repo_dir / ".git" / "objects" / "pack"
    pack_dir.mkdir(parents=True)
    ro_file = pack_dir / "pack-test.idx"
    ro_file.write_bytes(b"readonly-pack-bytes")
    os.chmod(ro_file, stat.S_IREAD)

    assert _force_rmtree(repo_dir) is True
    assert not repo_dir.exists()


def test_scanner_falls_back_when_ripex_times_out(tmp_path: Path, monkeypatch):
    """Verify RepoScanner falls back to MultiLanguageASTParser when RipEx times out on a file."""
    ts_file = tmp_path / "store.ts"
    ts_file.write_text(
        "export interface StoreState { count: number; }\n"
        "export function increment(n: number) { return n + 1; }\n",
        encoding="utf-8",
    )

    scanner = RepoScanner(str(tmp_path))
    if scanner.factory.ripex_parser is not None:
        def _raise_timeout(*_args, **_kwargs):
            raise subprocess.TimeoutExpired(cmd=["ripex.exe"], timeout=3)

        monkeypatch.setattr(scanner.factory.ripex_parser, "run_raw", _raise_timeout)

    stats = scanner.scan_and_index()
    try:
        assert stats["total_files_parsed"] == 1
        assert str(ts_file.resolve()) in scanner.file_asts
    finally:
        scanner.close()


def test_state_load_single_file():
    single_file = str((settings.FIXTURES_DIR / "python_project" / "main.py").resolve())
    stats = app_state.load_repository(single_file)
    assert stats["is_single_file"] is True
    assert stats["total_files_parsed"] == 1
    assert app_state.scanner.is_single_file is True
    app_state.reset()
