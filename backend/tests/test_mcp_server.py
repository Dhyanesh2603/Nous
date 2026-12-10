"""Phase 10 tests: Standards-compliant MCP JSON-RPC 2.0 server (stdio + HTTP)."""

from __future__ import annotations

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.scanner import RepoScanner
from app.state import app_state


def test_mcp_stdio_subprocess_full_workflow(tmp_path: Path):
    """Spawn `python -m app.mcp_server` as a real subprocess and execute the
    entire Nous Ultimate loop over stdio JSON-RPC 2.0:
    initialize -> tools/list -> nous.search -> nous.explain -> nous.remember ->
    nous.context -> nous.impact -> nous.history -> nous.review -> resources/read.
    """
    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "mcp_repo"
    shutil.copytree(src_fixture, repo_dir)

    backend_dir = str(Path(__file__).resolve().parent.parent)
    env = dict(os.environ)
    env["PYTHONPATH"] = backend_dir

    requests = [
        {"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {"clientInfo": {"name": "pytest"}}},
        {"jsonrpc": "2.0", "method": "notifications/initialized"},
        {"jsonrpc": "2.0", "id": 2, "method": "tools/list"},
        {
            "jsonrpc": "2.0",
            "id": 3,
            "method": "tools/call",
            "params": {"name": "nous.search", "arguments": {"query": "calls:decode_token lang:py"}},
        },
        {
            "jsonrpc": "2.0",
            "id": 4,
            "method": "tools/call",
            "params": {"name": "nous.explain", "arguments": {"target": "decode_token"}},
        },
        {
            "jsonrpc": "2.0",
            "id": 5,
            "method": "tools/call",
            "params": {
                "name": "nous.remember",
                "arguments": {
                    "memory_type": "architecture",
                    "title": "JWT stays local",
                    "content": "AuthService relies on HS256 JWT in auth/jwt_utils.py.",
                    "linked_files": ["auth/jwt_utils.py"],
                    "linked_symbols": ["decode_token"],
                },
            },
        },
        {
            "jsonrpc": "2.0",
            "id": 6,
            "method": "tools/call",
            "params": {
                "name": "nous.context",
                "arguments": {"task": "Add OAuth support alongside JWT", "task_type": "feature", "token_budget": 1500},
            },
        },
        {
            "jsonrpc": "2.0",
            "id": 7,
            "method": "tools/call",
            "params": {"name": "nous.impact", "arguments": {"target": "decode_token", "change_type": "breaking"}},
        },
        {
            "jsonrpc": "2.0",
            "id": 8,
            "method": "tools/call",
            "params": {"name": "nous.history", "arguments": {"query": "JWT", "target": "auth/jwt_utils.py"}},
        },
        {
            "jsonrpc": "2.0",
            "id": 9,
            "method": "tools/call",
            "params": {"name": "nous.review", "arguments": {}},
        },
        {
            "jsonrpc": "2.0",
            "id": 10,
            "method": "resources/read",
            "params": {"uri": "nous://architecture/overview"},
        },
    ]

    stdin_payload = "\n".join(json.dumps(r) for r in requests) + "\n"
    proc = subprocess.run(
        [sys.executable, "-m", "app.mcp_server", "--repo", str(repo_dir)],
        input=stdin_payload,
        capture_output=True,
        text=True,
        env=env,
        timeout=60,
    )
    assert proc.returncode == 0, f"MCP stdio failed: stderr={proc.stderr}"

    responses = [json.loads(line) for line in proc.stdout.splitlines() if line.strip()]
    by_id = {r["id"]: r for r in responses}
    assert set(by_id.keys()) == set(range(1, 11))

    # 1. initialize
    assert by_id[1]["result"]["serverInfo"]["name"] == "nous"
    # 2. tools/list has all 7 tools
    tool_names = {t["name"] for t in by_id[2]["result"]["tools"]}
    assert tool_names == {
        "nous.search",
        "nous.explain",
        "nous.context",
        "nous.impact",
        "nous.history",
        "nous.remember",
        "nous.review",
    }
    # 3. nous.search DSL hit
    search_data = by_id[3]["result"]["structuredContent"]
    assert search_data["mode"] == "dsl"
    assert search_data["results"][0]["symbol_name"] == "AuthService"
    # 4. nous.explain
    explain_data = by_id[4]["result"]["structuredContent"]
    assert explain_data["target_type"] == "symbol"
    assert explain_data["name"] == "decode_token"
    assert any(c["symbol"] == "AuthService" for c in explain_data["callers"])
    # 5. nous.remember
    assert by_id[5]["result"]["structuredContent"]["saved"] is True
    # 6. nous.context includes the newly remembered ADR & obeys token budget
    ctx_data = by_id[6]["result"]["structuredContent"]
    assert ctx_data["budget_report"]["compiled_tokens"] <= 1500
    assert any("JWT stays local" in m["title"] for m in ctx_data["memories"])
    # 7. nous.impact
    impact_data = by_id[7]["result"]["structuredContent"]
    assert impact_data["grounded_explanation"]["total_retrieval_calls"] >= 2
    # 8. nous.history
    hist_data = by_id[8]["result"]["structuredContent"]
    assert any("JWT stays local" in m["title"] for m in hist_data["memories"])
    # 9. nous.review
    review_data = by_id[9]["result"]["structuredContent"]
    assert review_data["ship_verdict"] in ("PASS", "WARN", "BLOCK")
    assert len(review_data["analysts"]) == 5
    # 10. resources/read
    res_text = by_id[10]["result"]["contents"][0]["text"]
    assert "total_files" in json.loads(res_text)


def test_mcp_http_bridge_and_client_configs(tmp_path: Path):
    """Verify FastAPI /api/mcp/tools, /api/mcp/rpc, /api/mcp/call, and /api/mcp/config."""
    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "http_repo"
    shutil.copytree(src_fixture, repo_dir)

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()
    prev_scanner = app_state.scanner
    app_state.scanner = scanner

    try:
        client = TestClient(app)

        r_tools = client.get("/api/mcp/tools")
        assert r_tools.status_code == 200
        assert len(r_tools.json()["tools"]) == 7

        r_rpc = client.post(
            "/api/mcp/rpc",
            json={"jsonrpc": "2.0", "id": 42, "method": "ping"},
        )
        assert r_rpc.status_code == 200
        assert r_rpc.json()["id"] == 42

        r_call = client.post(
            "/api/mcp/call",
            json={"name": "nous.explain", "arguments": {"target": "AuthService"}},
        )
        assert r_call.status_code == 200
        assert r_call.json()["structuredContent"]["name"] == "AuthService"

        r_cfg = client.get("/api/mcp/config")
        assert r_cfg.status_code == 200
        clients = r_cfg.json()["clients"]
        assert {"claude_code", "cursor", "vscode_copilot", "gemini_cli"}.issubset(set(clients.keys()))
    finally:
        scanner.search_engine.close()
        app_state.scanner = prev_scanner
