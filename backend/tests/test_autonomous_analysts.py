"""Phase 11 tests: Autonomous Software Analysts Hub."""

from __future__ import annotations

import shutil
from pathlib import Path

from fastapi.testclient import TestClient

from app.analysts import AnalystsRunRequest, AutonomousAnalystsHub
from app.config import settings
from app.main import app
from app.memory import RepositoryMemoryStore
from app.scanner import RepoScanner
from app.state import app_state


def test_autonomous_analysts_full_and_scoped_and_memory_writeback(tmp_path: Path):
    """Verify all 5 analysts coordinate cleanly, escalate BLOCK on critical secrets, and record to memory."""
    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "repo"
    shutil.copytree(src_fixture, repo_dir)

    # Plant an obvious critical SAST finding (hardcoded AWS key + eval) in a new file
    (repo_dir / "insecure_runner.py").write_text(
        'AWS_KEY = "AKIA1234567890ABCDEF"\n'
        "def run_user_code(expr: str):\n"
        "    return eval(expr)\n",
        encoding="utf-8",
    )

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()
    mem_store = RepositoryMemoryStore(repo_dir)
    hub = AutonomousAnalystsHub(scanner, memory_store=mem_store)

    # 1. Full repo run across all 5 analysts with memory writeback
    report = hub.run(AnalystsRunRequest(record_to_memory=True))
    assert report.scope_mode == "full_repo"
    assert len(report.analysts) == 5
    names = {v.analyst for v in report.analysts}
    assert names == {"architecture", "security", "performance", "refactoring", "testing"}
    assert report.ship_verdict == "BLOCK"
    assert report.critical_count >= 1
    assert report.memories_recorded >= 1
    assert mem_store.count() >= 1

    # 2. Scoped run on clean utils/helpers.py should NOT see insecure_runner.py criticals
    scoped = hub.run(
        AnalystsRunRequest(
            analysts=["security", "performance"],
            scope_files=["utils/helpers.py"],
        )
    )
    assert scoped.scope_mode == "scoped"
    assert len(scoped.analysts) == 2
    assert scoped.critical_count == 0
    assert scoped.ship_verdict in ("PASS", "WARN")

    scanner.search_engine.close()


def test_autonomous_analysts_api_endpoints(tmp_path: Path):
    """Verify /api/analysts/catalog and /api/analysts/run endpoints."""
    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "api_repo"
    shutil.copytree(src_fixture, repo_dir)

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()
    prev_scanner = app_state.scanner
    app_state.scanner = scanner

    try:
        client = TestClient(app)

        r_cat = client.get("/api/analysts/catalog")
        assert r_cat.status_code == 200
        assert len(r_cat.json()["analysts"]) == 5

        r_run = client.post("/api/analysts/run", json={"record_to_memory": False})
        assert r_run.status_code == 200, r_run.text
        data = r_run.json()
        assert data["ship_verdict"] in ("PASS", "WARN", "BLOCK")
        assert len(data["analysts"]) == 5
        assert 0 <= data["overall_score"] <= 100
    finally:
        scanner.search_engine.close()
        app_state.scanner = prev_scanner
