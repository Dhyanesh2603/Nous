"""Phase 8 tests: Persistent Repository Memory System & Auto-Miner."""

from __future__ import annotations

import shutil
from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from app.config import settings
from app.main import app
from app.memory import (
    DevelopmentMemoryMiner,
    MemoryCreateRequest,
    MemoryUpdateRequest,
    RepositoryMemoryStore,
)
from app.scanner import RepoScanner
from app.state import app_state


def test_memory_store_persistence_crud_and_ranking(tmp_path: Path):
    """Verify atomic disk persistence across reload, CRUD, and hybrid lexical+link ranking."""
    store = RepositoryMemoryStore(tmp_path)

    arch = store.add(
        MemoryCreateRequest(
            memory_type="architecture",
            title="Authentication uses stateless JWT",
            content="Authentication uses HS256 JWT tokens because OAuth migration was rejected.",
            rationale="Avoids third-party IdP latency for local-first deployments.",
            alternatives=["OAuth2 OIDC", "Session cookies"],
            tradeoffs=["Requires explicit token revocation list if needed"],
            linked_files=["auth/jwt_utils.py", "auth/service.py"],
            linked_symbols=["decode_token", "AuthService"],
            tags=["auth", "jwt"],
        )
    )
    bug = store.add(
        MemoryCreateRequest(
            memory_type="bug",
            title="Expired tokens accepted on clock skew",
            content="Previously decode_token did not validate leeway on exp claims.",
            root_cause="Missing exp check when payload lacked timestamp.",
            fix_summary="Validate expiration strictly inside decode_token.",
            linked_files=["auth/jwt_utils.py"],
            linked_symbols=["decode_token"],
            tags=["bug", "security"],
        )
    )
    dev = store.add(
        MemoryCreateRequest(
            memory_type="development",
            title="DataProcessor batch ordering note",
            content="process_batch must preserve input order for downstream reporting.",
            linked_files=["pipeline/processor.py"],
            linked_symbols=["process_batch"],
        )
    )

    assert store.count() == 3
    assert (tmp_path / ".nous" / "memory" / "memories.json").is_file()

    # Reload from disk in a brand new instance (simulates process restart)
    reloaded = RepositoryMemoryStore(tmp_path)
    assert reloaded.count() == 3
    assert reloaded.get(arch.id) is not None
    assert reloaded.get(arch.id).rationale == arch.rationale

    # Search by query + linked file ranks JWT architecture/bug memories above unrelated ones
    hits = reloaded.search(
        query="Why JWT instead of OAuth authentication",
        files=["auth/jwt_utils.py"],
        limit=5,
    )
    assert len(hits) >= 2
    assert hits[0].record.id == arch.id
    assert "linked_file" in hits[0].match_reason

    # Update & delete
    updated = reloaded.update(
        bug.id,
        MemoryUpdateRequest(tags=["bug", "security", "resolved"]),
    )
    assert updated is not None
    assert "resolved" in updated.tags

    assert reloaded.delete(dev.id) is True
    assert reloaded.count() == 2
    assert RepositoryMemoryStore(tmp_path).count() == 2


def test_development_memory_miner_idempotency(tmp_path: Path):
    """Verify DevelopmentMemoryMiner extracts legacy flags & cycles idempotently."""
    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "repo"
    shutil.copytree(src_fixture, repo_dir)

    # Add a legacy safety marker so LegacyFlagDetector definitely finds one
    target_file = repo_dir / "auth" / "jwt_utils.py"
    target_file.write_text(
        target_file.read_text(encoding="utf-8")
        + "\n# DO NOT REMOVE: legacy token compatibility header required by mobile v1\n",
        encoding="utf-8",
    )

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()

    store = RepositoryMemoryStore(repo_dir)
    miner = DevelopmentMemoryMiner(scanner, store)

    report1 = miner.mine()
    assert report1.added_count >= 1
    assert report1.sources_scanned["legacy_flags"] >= 1
    assert any("DO_NOT_REMOVE" in r.title for r in store.list_all())
    # Fixture also contains cycles/ folder -> circular dependency architecture memory
    assert report1.sources_scanned["dependency_cycles"] >= 1
    assert any("Circular Dependency" in r.title for r in store.list_all())

    # Second run must be 100% idempotent (0 new duplicates)
    report2 = miner.mine()
    assert report2.added_count == 0
    assert report2.skipped_existing >= report1.added_count
    assert report2.total_memories == report1.total_memories

    scanner.search_engine.close()


def test_memory_api_endpoints(tmp_path: Path):
    """Verify /api/memory CRUD, search, and auto-mine endpoints end-to-end."""
    src_fixture = (settings.FIXTURES_DIR / "python_project").resolve()
    repo_dir = tmp_path / "api_repo"
    shutil.copytree(src_fixture, repo_dir)

    scanner = RepoScanner(str(repo_dir))
    scanner.scan_and_index()
    prev_scanner = app_state.scanner
    app_state.scanner = scanner

    try:
        client = TestClient(app)

        # Create
        r_create = client.post(
            "/api/memory",
            json={
                "memory_type": "decision",
                "title": "Keep HS256 for internal tokens",
                "content": "HS256 avoids RSA key rotation overhead for single-node deployments.",
                "linked_files": ["auth/jwt_utils.py"],
                "linked_symbols": ["decode_token"],
                "tags": ["adr", "auth"],
            },
        )
        assert r_create.status_code == 200, r_create.text
        mem_id = r_create.json()["id"]

        # List
        r_list = client.get("/api/memory", params={"memory_type": "decision"})
        assert r_list.status_code == 200
        assert r_list.json()["total"] == 1

        # Search
        r_search = client.post(
            "/api/memory/search",
            json={"query": "HS256 token rotation", "files": ["auth/jwt_utils.py"]},
        )
        assert r_search.status_code == 200
        assert r_search.json()["total_matches"] >= 1
        assert r_search.json()["results"][0]["record"]["id"] == mem_id

        # Auto-mine
        r_mine = client.post("/api/memory/mine")
        assert r_mine.status_code == 200
        assert r_mine.json()["total_memories"] >= 1

        # Delete
        r_del = client.delete(f"/api/memory/{mem_id}")
        assert r_del.status_code == 200
        assert r_del.json()["deleted"] is True
    finally:
        scanner.search_engine.close()
        app_state.scanner = prev_scanner
