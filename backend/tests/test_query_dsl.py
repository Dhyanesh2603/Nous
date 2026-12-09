"""Comprehensive Phase 5 test suite: Structured Code Query Language (DSL).

Covers:
1. Hand-written CodeQueryLexer & recursive-descent CodeQueryParser (all 7 canonical
   filters, aliases, quoted values, AND, parens, negation, and DSLParseError cases)
2. All 7 filter types independently against tests/fixtures/python_project with zero
   false positives (func:, lang:, calls:, called_by:, path:, kind:, imports:)
3. Multi-filter AND composition, negation (-filter / NOT filter), and combined
   structured + free-text ranking
4. End-to-end CLI dsl-search subprocess verification (valid query + invalid syntax)
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

import pytest

from app.config import settings
from app.retrieval.inverted_index import InvertedIndexReader, InvertedIndexWriter
from app.retrieval.query_dsl import (
    CodeQueryExecutor,
    CodeQueryLexer,
    CodeQueryParser,
    DSLParseError,
    is_structured_query,
)
from app.scanner import RepoScanner

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _setup_fixture_index(index_dir: Path):
    fixture_dir = str((settings.FIXTURES_DIR / "python_project").resolve())
    scanner = RepoScanner(fixture_dir, index_dir=str(index_dir))
    scanner.scan_and_index()
    chunks = list(scanner.search_engine.chunks)
    scanner.search_engine.close()
    InvertedIndexWriter(index_dir).build(chunks)
    return fixture_dir, scanner.graph_store


def test_dsl_lexer_and_parser_all_features_and_errors():
    """Verify hand-written lexer + parser for all aliases, language normalization,
    AND, negation (- and NOT), quoted strings, grouping, and DSLParseError cases.
    """
    lexer = CodeQueryLexer()
    parser = CodeQueryParser()

    # 1. All aliases + language normalization + negation + free text
    q = (
        '(symbol:verify_token AND language:py) '
        'calls:decode_token callers:bootstrap_app '
        '-file:utils/ NOT type:class imports:jwt_utils '
        '"active session" bearer'
    )
    tokens = lexer.tokenize(q)
    assert any(t.kind == "LPAREN" for t in tokens)
    assert any(t.kind == "AND" for t in tokens)
    assert any(t.kind == "NEGATION" for t in tokens)
    assert any(t.kind == "PHRASE" and t.value == "active session" for t in tokens)

    parsed = parser.parse(q)
    by_field = [(f.field, f.value, f.negated) for f in parsed.filters]
    assert ("func", "verify_token", False) in by_field
    assert ("lang", "python", False) in by_field
    assert ("calls", "decode_token", False) in by_field
    assert ("called_by", "bootstrap_app", False) in by_field
    assert ("path", "utils/", True) in by_field
    assert ("kind", "class", True) in by_field
    assert ("imports", "jwt_utils", False) in by_field
    assert parsed.free_text == "active session bearer"

    # Language aliases: ts, js, rs
    p_langs = parser.parse("lang:ts lang:js lang:rs")
    assert [f.value for f in p_langs.filters] == ["typescript", "javascript", "rust"]

    # Quoted filter value
    p_quoted = parser.parse('func:"AuthService" path:"auth/service.py"')
    assert [(f.field, f.value) for f in p_quoted.filters] == [
        ("func", "AuthService"),
        ("path", "auth/service.py"),
    ]

    # is_structured_query detection
    assert is_structured_query("calls:decode_token lang:py") is True
    assert is_structured_query("how does authentication work") is False
    assert is_structured_query("unknownkey:foo") is False

    # Error cases with position tracking
    with pytest.raises(DSLParseError) as exc_unknown:
        parser.parse("lang:py boguskey:abc")
    assert exc_unknown.value.position == 8

    with pytest.raises(DSLParseError):
        parser.parse('func:"unterminated')

    with pytest.raises(DSLParseError):
        parser.parse("func: lang:py")

    with pytest.raises(DSLParseError):
        parser.parse("(lang:py")

    with pytest.raises(DSLParseError):
        parser.parse("lang:py)")

    with pytest.raises(DSLParseError):
        parser.parse("lang:py AND")

    with pytest.raises(DSLParseError):
        parser.parse("NOT plaintext")


def test_dsl_all_seven_filters_on_python_project(tmp_path: Path):
    """Test all 7 filter types independently against tests/fixtures/python_project
    and assert exact expected symbols with zero false positives.
    """
    index_dir = tmp_path / "dsl_idx"
    _, graph_store = _setup_fixture_index(index_dir)

    with InvertedIndexReader.open(index_dir) as reader:
        executor = CodeQueryExecutor(reader, graph_store=graph_store)

        # 1. func: exact + glob
        r_func = executor.execute("func:verify_token")
        assert r_func.total_matches == 1
        assert r_func.results[0].symbol_name == "verify_token"
        assert "func:verify_token" in r_func.results[0].matched_constraints

        r_glob = executor.execute("func:*_token")
        glob_syms = {r.symbol_name for r in r_glob.results}
        assert glob_syms == {"generate_token", "decode_token", "verify_token"}

        # 2. lang:
        r_py = executor.execute("lang:py", limit=50)
        assert r_py.total_matches == 18
        assert all(r.language == "python" for r in r_py.results)
        assert executor.execute("lang:rust").total_matches == 0

        # 3. calls: (outgoing call_graph edges: AuthService -> decode_token)
        r_calls = executor.execute("calls:decode_token")
        call_syms = {r.symbol_name for r in r_calls.results}
        assert call_syms == {"AuthService"}

        # 4. called_by: (incoming call_graph edges: bootstrap_app -> AuthService, login, ...)
        r_called_by = executor.execute("called_by:bootstrap_app")
        callee_syms = {r.symbol_name for r in r_called_by.results}
        assert {"AuthService", "login", "DataProcessor", "process_batch"}.issubset(callee_syms)
        assert "format_currency" not in callee_syms
        assert "dead_unreferenced_exporter" not in callee_syms

        # 5. path: (glob and substring)
        r_path = executor.execute("path:auth/*.py")
        assert r_path.total_matches >= 4
        assert all(r.relative_path.startswith("auth/") for r in r_path.results)

        # 6. kind:
        r_kind = executor.execute("kind:class")
        class_syms = {r.symbol_name for r in r_kind.results}
        assert {"AuthService", "UserRole", "User", "DataProcessor"}.issubset(class_syms)
        assert "decode_token" not in class_syms
        assert all(r.symbol_kind == "class" for r in r_kind.results)

        # 7. imports: (dep_graph outgoing edges)
        r_imports = executor.execute("imports:jwt_utils")
        assert r_imports.total_matches >= 1
        assert all(r.relative_path == "auth/service.py" for r in r_imports.results)


def test_dsl_and_composition_negation_and_free_text(tmp_path: Path):
    """Verify multi-filter AND composition, negation (-path:), and combined
    structured + free-text ranking with matched_constraints explanations.
    """
    index_dir = tmp_path / "dsl_comp_idx"
    _, graph_store = _setup_fixture_index(index_dir)

    with InvertedIndexReader.open(index_dir) as reader:
        executor = CodeQueryExecutor(reader, graph_store=graph_store)

        # 1. Multi-filter AND composition
        r_and = executor.execute("calls:generate_token AND lang:py AND path:auth/")
        assert r_and.total_matches == 1
        assert r_and.results[0].symbol_name == "AuthService"
        assert set(r_and.results[0].matched_constraints) == {
            "calls:generate_token",
            "lang:python",
            "path:auth/",
        }

        # 2. Negation (-path: and NOT kind:)
        r_neg = executor.execute("lang:py -path:utils/ -path:cycles/ NOT kind:class", limit=50)
        assert r_neg.total_matches >= 5
        for item in r_neg.results:
            assert not item.relative_path.startswith("utils/")
            assert not item.relative_path.startswith("cycles/")
            assert item.symbol_kind != "class"
            assert "-path:utils/" in item.matched_constraints
            assert "-kind:class" in item.matched_constraints

        # 3. Combined structured filters + free-text BM25 ranking
        r_combo = executor.execute('lang:python path:auth/ "active session"')
        assert r_combo.total_matches >= 1
        assert r_combo.results[0].symbol_name == "verify_token"
        assert 'text:"active session"' in r_combo.results[0].matched_constraints
        assert all(r.relative_path.startswith("auth/") for r in r_combo.results)


def test_cli_dsl_search_valid_and_invalid(tmp_path: Path):
    """Verify CLI dsl-search on both a valid structured query and invalid syntax."""
    fixture_dir = str((settings.FIXTURES_DIR / "python_project").resolve())
    idx_dir = tmp_path / "cli_dsl_idx"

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

    # Valid DSL query
    p_ok = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "dsl-search",
            fixture_dir,
            "calls:decode_token lang:py",
            "--limit",
            "5",
            "--index-dir",
            str(idx_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_ok.returncode == 0, f"dsl-search failed:\n{p_ok.stdout}\n{p_ok.stderr}"
    assert "AuthService" in p_ok.stdout
    assert "calls:decode_token" in p_ok.stdout

    # Invalid DSL syntax must exit non-zero with helpful error
    p_bad = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "dsl-search",
            fixture_dir,
            "bogusfield:xyz",
            "--index-dir",
            str(idx_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert p_bad.returncode != 0
    combined = (p_bad.stdout + p_bad.stderr).lower()
    assert "unknown filter" in combined or "error" in combined
