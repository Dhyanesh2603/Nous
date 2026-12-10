"""Phase 7 FastAPI integration tests for the unified Code Intelligence & Retrieval API.

Covers:
1. /api/search/index/status, /api/search/index/update, /api/search/index/embed
2. /api/search/hybrid (rrf, linear, lexical) & /api/search/query (auto DSL vs Hybrid)
3. /api/search/dsl (valid query + HTTP 422 with position on DSLParseError)
4. /api/search/ask (multi-step trace + citations) & /api/analysis/ripple/explain
"""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app
from app.scanner import RepoScanner
from app.state import app_state


@pytest.fixture()
def loaded_client(tmp_path: Path):
    """Load tests/fixtures/python_project into app_state with an isolated index_dir."""
    fixture_dir = str((settings.FIXTURES_DIR / "python_project").resolve())
    index_dir = tmp_path / "api_idx"

    prev_scanner = app_state.scanner
    prev_path = app_state.current_repo_path

    scanner = RepoScanner(fixture_dir, index_dir=str(index_dir))
    scanner.scan_and_index()
    app_state.scanner = scanner
    app_state.current_repo_path = fixture_dir

    client = TestClient(app)
    try:
        yield client
    finally:
        if scanner.search_engine is not None:
            scanner.search_engine.close()
        app_state.scanner = prev_scanner
        app_state.current_repo_path = prev_path


def test_index_status_update_and_embed_endpoints(loaded_client: TestClient):
    """Verify /api/search/index/status, /update, and /embed endpoints."""
    r_status = loaded_client.get("/api/search/index/status")
    assert r_status.status_code == 200, r_status.text
    status = r_status.json()
    assert status["doc_count"] == 18
    assert status["live_doc_count"] == 18
    assert status["term_count"] > 100
    assert status["has_semantic_index"] is False

    # No-op incremental update
    r_upd = loaded_client.post(
        "/api/search/index/update", json={"mode": "fs", "auto_compact": True}
    )
    assert r_upd.status_code == 200, r_upd.text
    upd = r_upd.json()
    assert upd["terms_touched"] == 0
    assert upd["files_unchanged"] == 8

    # Build HNSW semantic index using fast deterministic hashing provider
    r_emb = loaded_client.post(
        "/api/search/index/embed", json={"provider": "hashing"}
    )
    assert r_emb.status_code == 200, r_emb.text
    emb = r_emb.json()
    assert emb["count"] == 18
    assert emb["dim"] > 0

    # Status now reflects active semantic HNSW index
    r_status2 = loaded_client.get("/api/search/index/status")
    assert r_status2.status_code == 200
    status2 = r_status2.json()
    assert status2["has_semantic_index"] is True
    assert status2["semantic_vectors"] == 18


def test_hybrid_and_smart_query_endpoints(loaded_client: TestClient):
    """Verify /api/search/hybrid (rrf, linear, lexical) and /api/search/query
    auto-routing between natural-language Hybrid Fusion and structured DSL.
    """
    # Build semantic index so all 3 signals are active
    r_emb = loaded_client.post("/api/search/index/embed", json={"provider": "hashing"})
    assert r_emb.status_code == 200

    for method in ("rrf", "linear", "lexical"):
        r = loaded_client.post(
            "/api/search/hybrid",
            json={
                "query": "AuthService",
                "method": method,
                "limit": 5,
                "context_file": "main.py",
            },
        )
        assert r.status_code == 200, f"method={method} failed: {r.text}"
        data = r.json()
        assert data["fusion_method"] == method
        assert len(data["results"]) >= 1
        top = data["results"][0]
        top_symbols = [item["symbol_name"] for item in data["results"][:3]]
        assert "AuthService" in top_symbols
        if method == "lexical":
            assert top["symbol_name"] == "AuthService"
        assert "signals" in top
        assert top["explanation"]

    # Smart query: natural language -> hybrid mode
    r_nl = loaded_client.post(
        "/api/search/query",
        json={"query": "AuthService", "method": "rrf", "limit": 5},
    )
    assert r_nl.status_code == 200, r_nl.text
    nl_data = r_nl.json()
    assert nl_data["mode"] == "hybrid"
    assert "AuthService" in [item["symbol_name"] for item in nl_data["results"][:3]]
    assert nl_data["results"][0]["explanation"]

    # Smart query: structured DSL -> dsl mode
    r_dsl = loaded_client.post(
        "/api/search/query",
        json={"query": "calls:decode_token lang:py", "limit": 5},
    )
    assert r_dsl.status_code == 200, r_dsl.text
    dsl_data = r_dsl.json()
    assert dsl_data["mode"] == "dsl"
    assert dsl_data["total_matches"] == 1
    assert dsl_data["results"][0]["symbol_name"] == "AuthService"
    assert "calls:decode_token" in dsl_data["results"][0]["matched_constraints"]


def test_dsl_endpoint_valid_and_422_error(loaded_client: TestClient):
    """Verify /api/search/dsl returns exact matches on valid queries and HTTP 422
    with position metadata on invalid DSL syntax.
    """
    r_ok = loaded_client.post(
        "/api/search/dsl",
        json={"query": "calls:decode_token lang:py", "limit": 10},
    )
    assert r_ok.status_code == 200, r_ok.text
    data = r_ok.json()
    assert data["total_matches"] == 1
    assert data["results"][0]["symbol_name"] == "AuthService"
    assert len(data["parsed_query"]["filters"]) == 2

    # Invalid DSL syntax -> HTTP 422 with position
    r_bad = loaded_client.post(
        "/api/search/dsl",
        json={"query": "lang:py boguskey:abc", "limit": 10},
    )
    assert r_bad.status_code == 422, r_bad.text
    err = r_bad.json()
    pos = err.get("position")
    if pos is None and isinstance(err.get("detail"), dict):
        pos = err["detail"].get("position")
    assert pos == 8


def test_agentic_qa_and_ripple_explain_endpoints(loaded_client: TestClient):
    """Verify /api/search/ask and /api/analysis/ripple/explain return multi-step
    retrieval traces and grounded citations.
    """
    # 1. Agentic Q&A
    r_ask = loaded_client.post(
        "/api/search/ask",
        json={
            "question": "What would break if I change decode_token's signature?",
            "max_steps": 5,
            "use_llm": False,
        },
    )
    assert r_ask.status_code == 200, r_ask.text
    qa = r_ask.json()
    assert qa["intent"] == "impact"
    assert qa["total_retrieval_calls"] >= 2
    assert len(qa["trace"]) == qa["total_retrieval_calls"]
    assert len(qa["citations"]) >= 1
    cited_syms = {c["symbol_name"] for c in qa["citations"] if c.get("symbol_name")}
    assert "AuthService" in cited_syms
    assert "AuthService" in qa["answer"]

    # 2. Ripple impact explanation
    r_rip = loaded_client.post(
        "/api/analysis/ripple/explain",
        json={
            "target_id": "decode_token",
            "change_type": "breaking",
            "use_llm": False,
        },
    )
    assert r_rip.status_code == 200, r_rip.text
    rip = r_rip.json()
    assert rip["intent"] == "impact"
    assert rip["total_retrieval_calls"] >= 2
    tools = {step["tool"] for step in rip["trace"]}
    assert "blast_radius" in tools
    rip_syms = {c["symbol_name"] for c in rip["citations"] if c.get("symbol_name")}
    assert "AuthService" in rip_syms
