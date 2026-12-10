"""Regression tests for bugs identified and fixed during the parallel audit PR."""

from __future__ import annotations

import os
import shutil
import subprocess
from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from app.analysts import AnalystsRunRequest, AutonomousAnalystsHub
from app.config import settings
from app.context_compiler import ContextCompileRequest, ContextCompiler
from app.main import app
from app.mcp_server import MCPServer, NousMCPToolbox
from app.memory import MemoryCreateRequest, RepositoryMemoryStore
from app.retrieval.incremental import ChangeDetector
from app.retrieval.inverted_index import IndexManifest, _normalize_path_key
from app.retrieval.service import RetrievalService
from app.scanner import RepoScanner
from app.state import app_state


def test_spa_path_traversal_blocked_and_api_404_not_shadowed():
    """Verify /api/* unknown routes return 404 (not SPA HTML) and path traversal cannot read backend files."""
    client = TestClient(app)

    r_api = client.get("/api/nonexistent-endpoint-audit-check")
    assert r_api.status_code == 404

    for probe in (
        "/..%2f..%2fbackend%2fapp%2fconfig.py",
        "/../backend/app/config.py",
        "/%2e%2e/%2e%2e/backend/app/config.py",
    ):
        r = client.get(probe)
        assert "class Settings" not in r.text
        assert "FIXTURES_DIR" not in r.text


def test_file_upload_rejects_path_traversal():
    """Verify /api/ingest/file-upload rejects directory traversal filenames."""
    client = TestClient(app)
    r = client.post(
        "/api/ingest/file-upload",
        files={"file": ("../../evil_escape.py", b"print('escaped')\n", "text/x-python")},
    )
    assert r.status_code == 400
    assert "invalid" in r.json().get("detail", "").lower() or "path" in r.json().get("detail", "").lower()


def test_memory_update_with_null_fields_preserves_record(tmp_path: Path):
    """Verify PUT /api/memory/{id} with explicit null values does not corrupt or erase the record."""
    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "repo"
    shutil.copytree(src_fixture, repo_dir)

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()
    prev_scanner = app_state.scanner
    app_state.scanner = scanner
    app_state._memory_store = None

    try:
        client = TestClient(app)
        created = client.post(
            "/api/memory",
            json={
                "memory_type": "decision",
                "title": "Keep custom mmap index",
                "content": "Initial content",
                "tags": ["retrieval", "mmap"],
            },
        )
        assert created.status_code == 200, created.text
        rec_id = created.json()["id"]

        # Send explicit nulls for non-nullable fields alongside a valid partial update
        updated = client.put(
            f"/api/memory/{rec_id}",
            json={
                "title": None,
                "tags": None,
                "content": "Updated content safely",
            },
        )
        assert updated.status_code == 200, updated.text
        body = updated.json()
        assert body["title"] == "Keep custom mmap index"
        assert body["tags"] == ["retrieval", "mmap"]
        assert body["content"] == "Updated content safely"

        # Reload fresh from disk to prove record was NOT corrupted or dropped
        reloaded = RepositoryMemoryStore(repo_dir)
        persisted = reloaded.get(rec_id)
        assert persisted is not None
        assert persisted.title == "Keep custom mmap index"
        assert persisted.tags == ["retrieval", "mmap"]
        assert persisted.content == "Updated content safely"
    finally:
        scanner.close()
        app_state._memory_store = None
        app_state.scanner = prev_scanner


def test_mcp_rpc_non_dict_params_returns_32602_and_history_blocks_traversal(tmp_path: Path):
    """Verify JSON-RPC non-dict params return -32602 and nous.history blocks path traversal."""
    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "repo"
    shutil.copytree(src_fixture, repo_dir)

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()
    prev_scanner = app_state.scanner
    app_state.scanner = scanner
    app_state._retrieval_service = None
    app_state._memory_store = None

    try:
        client = TestClient(app)

        # Non-dict params must return JSON-RPC -32602 (Invalid params), not HTTP 500
        r_bad = client.post(
            "/api/mcp/rpc",
            json={
                "jsonrpc": "2.0",
                "id": 99,
                "method": "tools/call",
                "params": ["invalid-list-params"],
            },
        )
        assert r_bad.status_code == 200, r_bad.text
        err = r_bad.json().get("error")
        assert err is not None
        assert err["code"] == -32602

        # Path traversal via nous.history must be rejected cleanly over MCP JSON-RPC
        r_trav = client.post(
            "/api/mcp/rpc",
            json={
                "jsonrpc": "2.0",
                "id": 100,
                "method": "tools/call",
                "params": {
                    "name": "nous.history",
                    "arguments": {"file_path": "../../backend/app/config.py"},
                },
            },
        )
        assert r_trav.status_code == 200, r_trav.text
        payload = r_trav.json()
        # Either returned as isError result or clean JSON-RPC error, never leaking config.py
        raw_text = str(payload)
        assert "FIXTURES_DIR" not in raw_text
        assert "class Settings" not in raw_text
        assert "outside" in raw_text.lower() or "invalid" in raw_text.lower() or "error" in raw_text.lower()
    finally:
        if app_state._retrieval_service is not None:
            app_state._retrieval_service.close()
            app_state._retrieval_service = None
        app_state._memory_store = None
        scanner.close()
        app_state.scanner = prev_scanner


def test_ripple_simulate_rejects_invalid_enum_values(tmp_path: Path):
    """Verify /api/analysis/ripple/simulate validates target_type and change_type via Pydantic Literal."""
    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "repo"
    shutil.copytree(src_fixture, repo_dir)

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()
    prev_scanner = app_state.scanner
    app_state.scanner = scanner

    try:
        client = TestClient(app)
        r = client.post(
            "/api/analysis/ripple/simulate",
            json={
                "target_id": "auth/service.py",
                "target_type": "invalid_type",
                "change_type": "explode",
            },
        )
        assert r.status_code == 422
    finally:
        scanner.close()
        app_state.scanner = prev_scanner


def test_analysts_detect_real_dead_code_and_clones(tmp_path: Path):
    """Verify Refactoring Analyst reads DeadCodeDetector.items and CloneDetector.clone_groups properly."""
    repo_dir = tmp_path / "refactor_repo"
    repo_dir.mkdir()

    shared_body = (
        "    total = 0\n"
        "    for idx, val in enumerate(items):\n"
        "        if val > 0:\n"
        "            total += val * (idx + 1)\n"
        "        elif val < -10:\n"
        "            total -= val\n"
        "        else:\n"
        "            total += 1\n"
        "    return total\n"
    )
    (repo_dir / "module_a.py").write_text(
        "def compute_score_alpha(items):\n"
        + shared_body
        + "\n"
        + "def orphaned_dead_helper_xyz(x):\n"
        + "    return x * 42\n",
        encoding="utf-8",
    )
    (repo_dir / "module_b.py").write_text(
        "def compute_score_beta(items):\n"
        + shared_body,
        encoding="utf-8",
    )

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()
    try:
        hub = AutonomousAnalystsHub(scanner)
        report = hub.run(AnalystsRunRequest(analysts=["refactoring"], record_to_memory=False))
        assert len(report.analysts) == 1
        ref_verdict = report.analysts[0]
        finding_ids = [f.id for f in ref_verdict.findings]
        assert any(fid.startswith("ref_dead_") or fid.startswith("ref_clone_") for fid in finding_ids)
        assert ref_verdict.findings_count >= 1
    finally:
        scanner.close()


def test_context_compiler_strict_token_budget_and_clean_style_label(tmp_path: Path):
    """Verify ContextCompiler never exceeds tight token_budget and formats ArchitectureStyle cleanly."""
    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "repo"
    shutil.copytree(src_fixture, repo_dir)

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()
    compiler = ContextCompiler(scanner)
    try:
        pkg = compiler.compile(
            ContextCompileRequest(
                task="Add OAuth authentication alongside JWT verification",
                task_type="feature",
                token_budget=500,
                fusion_method="rrf",
            )
        )
        assert pkg.budget_report.compiled_tokens <= 500
        assert "ArchitectureStyle." not in pkg.compiled_markdown
        for sec in pkg.sections:
            assert "ArchitectureStyle." not in sec.content_markdown
    finally:
        compiler.close()
        scanner.close()


def test_query_dsl_windows_backslash_path_and_candidate_pool(tmp_path: Path):
    """Verify path: filter normalizes Windows backslashes and searches beyond top-40 candidate pool."""
    repo_dir = tmp_path / "dsl_repo"
    pkg_dir = repo_dir / "pkg"
    pkg_dir.mkdir(parents=True)

    # Create 45 filler functions in alpha.py so beta.py sits past a naive top-40 cutoff
    alpha_lines = [
        f"def filler_helper_{i}(x):\n    '''shared_token_query filler {i}'''\n    return x + {i}\n"
        for i in range(45)
    ]
    (pkg_dir / "alpha.py").write_text("\n".join(alpha_lines), encoding="utf-8")
    (pkg_dir / "beta.py").write_text(
        "def unique_beta_handler(payload):\n"
        "    '''shared_token_query beta handler'''\n"
        "    return payload\n",
        encoding="utf-8",
    )

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()
    svc = RetrievalService(scanner)
    try:
        # Use Windows backslash inside path: filter alongside free-text term
        resp = svc.dsl_search(r"path:pkg\beta.py shared_token_query", limit=10)
        names = [h["symbol_name"] for h in resp["results"]]
        assert "unique_beta_handler" in names
    finally:
        svc.close()
        scanner.close()


def test_change_detector_git_subdirectory_diff(tmp_path: Path):
    """Verify ChangeDetector.detect_git() detects modified files when root_dir is a git subdirectory."""
    git_root = tmp_path / "monorepo"
    sub_dir = git_root / "services" / "billing"
    sub_dir.mkdir(parents=True)

    target_file = sub_dir / "invoice.py"
    target_file.write_text("def calc():\n    return 1\n", encoding="utf-8")

    env = os.environ.copy()
    env.setdefault("GIT_AUTHOR_NAME", "Test User")
    env.setdefault("GIT_AUTHOR_EMAIL", "test@example.com")
    env.setdefault("GIT_COMMITTER_NAME", "Test User")
    env.setdefault("GIT_COMMITTER_EMAIL", "test@example.com")

    subprocess.run(["git", "init"], cwd=str(git_root), check=True, capture_output=True)
    subprocess.run(["git", "add", "."], cwd=str(git_root), check=True, capture_output=True)
    subprocess.run(
        ["git", "-c", "user.name=Test", "-c", "user.email=test@example.com", "commit", "-m", "init"],
        cwd=str(git_root),
        check=True,
        capture_output=True,
        env=env,
    )
    base_commit = subprocess.run(
        ["git", "rev-parse", "HEAD"],
        cwd=str(git_root),
        check=True,
        capture_output=True,
        text=True,
    ).stdout.strip()

    # Modify file inside subdirectory
    target_file.write_text("def calc():\n    return 2\n", encoding="utf-8")

    manifest = IndexManifest(
        last_indexed_commit=base_commit,
        file_fingerprints={"invoice.py": {"mtime_ns": 0, "size": 0, "sha256": "old"}},
    )
    detector = ChangeDetector()
    changes = detector.detect_git(sub_dir, manifest)
    assert "invoice.py" in changes.modified


def test_windows_drive_case_and_semantic_mmap_incremental_compaction(tmp_path: Path):
    """Verify drive-letter case normalization and Windows-safe compaction when SemanticIndex was open."""
    if os.name == "nt":
        assert _normalize_path_key(r"d:\SampleRepo\src\app.py") == _normalize_path_key(
            r"D:\SampleRepo\src\app.py"
        )

    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "compact_repo"
    shutil.copytree(src_fixture, repo_dir)

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()
    svc = RetrievalService(scanner)
    try:
        # Build & query semantic index so its mmap doc_store handle is actively open
        svc.build_semantic_index(provider="hashing")
        hybrid = svc.hybrid_search("verify token", method="rrf", limit=3)
        assert len(hybrid["results"]) >= 1
        assert svc.index_status()["has_semantic_index"] is True

        # Modify a file and run incremental update with auto_compact=True (previously crashed with Errno 22 on Windows)
        target = repo_dir / "utils" / "helpers.py"
        original = target.read_text(encoding="utf-8")
        target.write_text(original + "\n\ndef newly_added_audit_fn():\n    return 'ok'\n", encoding="utf-8")

        report = svc.incremental_update(auto_compact=True)
        assert report["docs_added"] >= 1
        # Semantic index should be marked stale until rebuilt rather than reopening mismatched vectors
        assert report["semantic_stale"] is True
        assert svc._semantic_index() is None
    finally:
        svc.close()
        scanner.close()
