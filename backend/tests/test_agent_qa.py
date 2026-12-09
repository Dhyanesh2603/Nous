"""Comprehensive Phase 6 test suite: Multi-Step Agentic Q&A & Ripple Impact Layer.

Covers:
1. Impact / signature-breakage question ("What would break if I change decode_token's signature?")
   verifying multi-step trace (>= 2 retrieval calls), AuthService caller citation, and
   strict filesystem grounding of every cited path and line range
2. Flow ("How does authentication flow in this codebase?") and dependency
   ("Which modules import jwt_utils?") multi-step Q&A with grounded citations
3. Dedicated explain_ripple_impact("decode_token", change_type="breaking") helper
4. End-to-end CLI `ask` subprocess demo verifying visible RETRIEVAL TRACE, ANSWER, CITATIONS
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

from app.config import settings
from app.retrieval.agent_qa import CodebaseQAAgent
from app.retrieval.inverted_index import InvertedIndexReader, InvertedIndexWriter
from app.scanner import RepoScanner

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _setup_fixture_index(index_dir: Path):
    fixture_root = (settings.FIXTURES_DIR / "python_project").resolve()
    scanner = RepoScanner(str(fixture_root), index_dir=str(index_dir))
    scanner.scan_and_index()
    chunks = list(scanner.search_engine.chunks)
    scanner.search_engine.close()
    InvertedIndexWriter(index_dir).build(chunks)
    return fixture_root, scanner.graph_store


def _assert_all_citations_grounded(fixture_root: Path, citations) -> None:
    """Verify every cited relative_path exists on disk with valid 1-based line bounds."""
    assert len(citations) >= 1
    for c in citations:
        disk_path = (fixture_root / c.relative_path).resolve()
        assert disk_path.is_file(), f"Cited file does not exist on disk: {c.relative_path}"
        total_lines = len(disk_path.read_text(encoding="utf-8").splitlines())
        assert 1 <= c.start_line <= c.end_line <= max(1, total_lines), (
            f"Invalid line range {c.start_line}-{c.end_line} for {c.relative_path} "
            f"(file has {total_lines} lines)"
        )


def test_impact_question_multi_step_trace_and_grounding(tmp_path: Path):
    """Ask a signature-change impact question and verify multi-step trace,
    AuthService caller retrieval, and 100% grounded citations.
    """
    index_dir = tmp_path / "qa_impact_idx"
    fixture_root, graph_store = _setup_fixture_index(index_dir)

    with InvertedIndexReader.open(index_dir) as reader:
        agent = CodebaseQAAgent(lexical_reader=reader, graph_store=graph_store)
        resp = agent.ask(
            "What would break if I change decode_token's signature?",
            max_steps=5,
            use_llm=False,
        )

        assert resp.intent == "impact"
        assert resp.total_retrieval_calls >= 2
        assert len(resp.trace) == resp.total_retrieval_calls
        assert resp.is_fallback is True
        assert resp.answer.strip()

        _assert_all_citations_grounded(fixture_root, resp.citations)

        cited_symbols = {c.symbol_name for c in resp.citations if c.symbol_name}
        assert "decode_token" in cited_symbols
        assert "AuthService" in cited_symbols
        assert "AuthService" in resp.answer

        # Verify structured serialization
        payload = resp.to_dict()
        assert payload["intent"] == "impact"
        assert len(payload["trace"]) == resp.total_retrieval_calls
        assert len(payload["citations"]) == len(resp.citations)


def test_flow_and_dependency_questions(tmp_path: Path):
    """Verify multi-step retrieval traces and grounded citations for architectural
    flow and module dependency questions.
    """
    index_dir = tmp_path / "qa_flow_dep_idx"
    fixture_root, graph_store = _setup_fixture_index(index_dir)

    with InvertedIndexReader.open(index_dir) as reader:
        agent = CodebaseQAAgent(lexical_reader=reader, graph_store=graph_store)

        # 1. Flow question
        flow_resp = agent.ask(
            "How does authentication flow in this codebase?",
            max_steps=5,
            use_llm=False,
        )
        assert flow_resp.intent == "flow"
        assert flow_resp.total_retrieval_calls >= 2
        assert len(flow_resp.trace) == flow_resp.total_retrieval_calls
        _assert_all_citations_grounded(fixture_root, flow_resp.citations)
        flow_syms = {c.symbol_name for c in flow_resp.citations if c.symbol_name}
        assert flow_syms & {"AuthService", "login", "verify_token", "decode_token"}

        # 2. Dependency question
        dep_resp = agent.ask(
            "Which modules import jwt_utils?",
            max_steps=5,
            use_llm=False,
        )
        assert dep_resp.intent == "dependencies"
        assert dep_resp.total_retrieval_calls >= 2
        assert len(dep_resp.trace) == dep_resp.total_retrieval_calls
        _assert_all_citations_grounded(fixture_root, dep_resp.citations)
        dep_paths = {c.relative_path for c in dep_resp.citations}
        assert "auth/service.py" in dep_paths
        assert "auth/service.py" in dep_resp.answer


def test_explain_ripple_impact_grounded(tmp_path: Path):
    """Verify explain_ripple_impact executes blast-radius + caller retrieval steps
    and produces grounded citations for decode_token.
    """
    index_dir = tmp_path / "qa_ripple_idx"
    fixture_root, graph_store = _setup_fixture_index(index_dir)

    with InvertedIndexReader.open(index_dir) as reader:
        agent = CodebaseQAAgent(lexical_reader=reader, graph_store=graph_store)
        resp = agent.explain_ripple_impact(
            "decode_token", change_type="breaking", use_llm=False
        )

        assert resp.intent == "impact"
        assert resp.total_retrieval_calls >= 2
        tools_used = {step.tool for step in resp.trace}
        assert "blast_radius" in tools_used
        _assert_all_citations_grounded(fixture_root, resp.citations)
        cited_symbols = {c.symbol_name for c in resp.citations if c.symbol_name}
        assert "AuthService" in cited_symbols
        assert "AuthService" in resp.answer


def test_cli_ask_subprocess_demo(tmp_path: Path):
    """Run CLI `ask` in a subprocess and verify visible RETRIEVAL TRACE, ANSWER,
    and CITATIONS sections.
    """
    fixture_dir = str((settings.FIXTURES_DIR / "python_project").resolve())
    idx_dir = tmp_path / "cli_ask_idx"

    p_idx = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "index",
            fixture_dir,
            "--index-dir",
            str(idx_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_idx.returncode == 0, f"index failed:\n{p_idx.stdout}\n{p_idx.stderr}"

    p_ask = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "ask",
            fixture_dir,
            "What would break if I change decode_token's signature?",
            "--no-llm",
            "--max-steps",
            "5",
            "--provider",
            "hashing",
            "--index-dir",
            str(idx_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_ask.returncode == 0, f"cli ask failed:\n{p_ask.stdout}\n{p_ask.stderr}"
    assert "RETRIEVAL TRACE" in p_ask.stdout
    assert "ANSWER" in p_ask.stdout
    assert "CITATIONS" in p_ask.stdout
    assert "AuthService" in p_ask.stdout
