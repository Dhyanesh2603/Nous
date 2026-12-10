"""Phase 9 tests: Task-Aware, Token-Budgeted Context Compiler Engine."""

from __future__ import annotations

import shutil
from pathlib import Path

from fastapi.testclient import TestClient

from app.config import settings
from app.context_compiler import (
    ContextCompileRequest,
    ContextCompiler,
    estimate_tokens,
)
from app.main import app
from app.memory import MemoryCreateRequest, RepositoryMemoryStore
from app.scanner import RepoScanner
from app.state import app_state


def test_context_compiler_budget_enforcement_and_sections(tmp_path: Path):
    """Verify hard token budget enforcement, AST chunks, call chains, and memory injection."""
    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "repo"
    shutil.copytree(src_fixture, repo_dir)

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()

    # Seed an architectural memory so the Context Compiler injects it
    mem_store = RepositoryMemoryStore(repo_dir)
    mem_store.add(
        MemoryCreateRequest(
            memory_type="architecture",
            title="JWT Authentication Policy",
            content="Authentication uses stateless HS256 JWT tokens in auth/jwt_utils.py.",
            rationale="OAuth2 migration was deferred to avoid external IdP dependency.",
            linked_files=["auth/jwt_utils.py", "auth/service.py"],
            linked_symbols=["decode_token", "AuthService"],
        )
    )

    compiler = ContextCompiler(scanner, memory_store=mem_store)

    for task_type in ("feature", "bugfix", "refactor", "migration", "debug", "security"):
        pkg = compiler.compile(
            ContextCompileRequest(
                task="Add OAuth authentication alongside JWT token verification",
                task_type=task_type,
                token_budget=1200,
            )
        )
        assert pkg.budget_report.compiled_tokens <= 1200
        assert estimate_tokens(pkg.compiled_markdown) <= 1200
        assert len(pkg.sections) == 6
        assert len(pkg.relevant_files) >= 1
        assert any("auth" in f for f in pkg.relevant_files)
        assert len(pkg.memories) >= 1
        assert any("JWT" in m["title"] for m in pkg.memories)

    scanner.search_engine.close()


def test_context_compiler_token_compression_on_larger_repo(tmp_path: Path):
    """Prove compiled context achieves major token savings vs reading an entire repo."""
    repo_dir = tmp_path / "large_repo"
    repo_dir.mkdir()
    # Create 40 realistic Python modules (~60k+ chars -> ~15k+ raw tokens)
    (repo_dir / "auth_service.py").write_text(
        '"""Authentication & session verification module."""\n'
        "def verify_oauth_session(token: str, issuer: str) -> bool:\n"
        '    """Verify OAuth bearer token and issuer claims."""\n'
        "    return bool(token and issuer)\n",
        encoding="utf-8",
    )
    filler_body = "\n".join(
        f"    acc += (val * {k}) % 97  # deterministic business calculation step {k}"
        for k in range(1, 22)
    )
    for idx in range(40):
        (repo_dir / f"inventory_module_{idx:02d}.py").write_text(
            f'"""Inventory warehouse module {idx}."""\n'
            f"def compute_warehouse_stock_{idx}(val: int) -> int:\n"
            f"    acc = 0\n{filler_body}\n    return acc\n",
            encoding="utf-8",
        )

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()

    compiler = ContextCompiler(scanner)
    pkg = compiler.compile(
        ContextCompileRequest(
            task="Add OAuth session verification",
            task_type="feature",
            token_budget=1500,
        )
    )
    assert pkg.budget_report.raw_repo_tokens > 8000
    assert pkg.budget_report.compiled_tokens <= 1500
    assert pkg.budget_report.tokens_saved_pct >= 80.0
    assert pkg.budget_report.compression_ratio >= 5.0
    assert "auth_service.py" in pkg.relevant_files

    scanner.search_engine.close()


def test_context_compiler_api_endpoints(tmp_path: Path):
    """Verify /api/context/task-types and /api/context/compile over HTTP."""
    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "api_repo"
    shutil.copytree(src_fixture, repo_dir)

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()
    prev_scanner = app_state.scanner
    app_state.scanner = scanner

    try:
        client = TestClient(app)

        r_types = client.get("/api/context/task-types")
        assert r_types.status_code == 200
        ids = {t["id"] for t in r_types.json()["task_types"]}
        assert ids == {"feature", "bugfix", "refactor", "migration", "debug", "security"}

        r_compile = client.post(
            "/api/context/compile",
            json={
                "task": "Refactor AuthService token verification",
                "task_type": "refactor",
                "token_budget": 2000,
                "focus_files": ["auth/service.py"],
            },
        )
        assert r_compile.status_code == 200, r_compile.text
        data = r_compile.json()
        assert data["budget_report"]["compiled_tokens"] <= 2000
        assert "auth/service.py" in data["relevant_files"]
        assert "# Nous Compiled Context Package" in data["compiled_markdown"]
    finally:
        scanner.search_engine.close()
        app_state.scanner = prev_scanner
