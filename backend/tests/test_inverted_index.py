"""Comprehensive test suite for Phase 1: Custom Persistent Inverted Index.

Covers:
1. CodeTokenizer splitting, compound preservation, punctuation stripping, positions
2. Binary postings packing, DocStore mmap O(1) lookup, TermDict binary search
3. Index build and lexical/symbol recall on realistic AST CodeChunks
4. True cross-process restart persistence (separate Python subprocess, no re-indexing)
5. Okapi BM25 mathematical properties (TF, IDF, length normalization)
6. Incremental append and tombstone updates across reloads
7. RepoScanner integration and end-to-end CLI index/inspect/search restart demo
"""

from __future__ import annotations

import json
import math
import subprocess
import sys
from pathlib import Path

import pytest

from app.config import settings
from app.retrieval.engine import PersistentSearchEngine
from app.retrieval.inverted_index import InvertedIndexReader, InvertedIndexWriter
from app.retrieval.storage import (
    DOC_IDX_STRUCT,
    FORMAT_VERSION,
    MAGIC,
    DocStoreReader,
    DocStoreWriter,
    IndexManifest,
    Posting,
    PostingsReader,
    PostingsWriter,
    TermDictReader,
    TermDictWriter,
    TermEntry,
    pack_postings,
    unpack_postings,
)
from app.retrieval.tokenizer import CodeTokenizer
from app.scanner import RepoScanner
from app.search.chunker import CodeChunk

BACKEND_DIR = Path(__file__).resolve().parent.parent


def _make_chunk(
    chunk_id: str,
    file_path: str,
    relative_path: str,
    content: str,
    symbol_name: str | None = None,
    symbol_kind: str | None = "function",
    context_header: str = "",
    start_line: int = 1,
    end_line: int = 10,
    language: str = "python",
) -> CodeChunk:
    return CodeChunk(
        id=chunk_id,
        file_path=file_path,
        relative_path=relative_path,
        symbol_id=f"{file_path}::{symbol_name}" if symbol_name else None,
        symbol_name=symbol_name,
        symbol_kind=symbol_kind,
        start_line=start_line,
        end_line=end_line,
        context_header=context_header,
        content=content,
        tokens_estimate=len(content.split()),
        language=language,
    )


def test_code_tokenizer_splitting_and_positions():
    """Verify camelCase, PascalCase, snake_case, kebab-case, compound preservation,
    punctuation stripping, and accurate 0-indexed positions.
    """
    tok = CodeTokenizer()

    # camelCase & acronym splitting + compound preservation
    assert tok.tokenize("parseAST") == ["parseast", "parse", "ast"]
    assert tok.tokenize("getUserById") == ["getuserbyid", "get", "user", "by", "id"]

    # PascalCase & acronym boundary
    assert tok.tokenize("AuthService") == ["authservice", "auth", "service"]
    assert tok.tokenize("XMLHttpRequest") == ["xmlhttprequest", "xml", "http", "request"]

    # snake_case & SCREAMING_SNAKE_CASE
    assert tok.tokenize("get_user_by_id") == ["getuserbyid", "get", "user", "by", "id"]
    assert tok.tokenize("MAX_RETRY_COUNT") == ["maxretrycount", "max", "retry", "count"]

    # kebab-case
    assert tok.tokenize("custom-header-value") == [
        "customheadervalue",
        "custom",
        "header",
        "value",
    ]

    # Punctuation stripping and path/dot splitting
    punct_tokens = tok.tokenize("app/auth/jwt_utils.py:decode_token(raw_jwt) != None;")
    assert "jwtutils" in punct_tokens
    assert "decodetoken" in punct_tokens
    assert "decode" in punct_tokens
    assert "token" in punct_tokens
    assert "rawjwt" in punct_tokens
    assert "none" in punct_tokens
    for bad in ("/", ":", "(", ")", ".", "!=", ";"):
        assert bad not in punct_tokens

    # Accurate 0-indexed positions
    sample = "def parseFile(path): return parseFile(path)"
    # Expected stream:
    # 0: def, 1: parsefile, 2: parse, 3: file, 4: path,
    # 5: return, 6: parsefile, 7: parse, 8: file, 9: path
    positions = tok.tokenize_with_positions(sample)
    assert positions["def"] == [0]
    assert positions["parsefile"] == [1, 6]
    assert positions["parse"] == [2, 7]
    assert positions["file"] == [3, 8]
    assert positions["path"] == [4, 9]
    assert positions["return"] == [5]

    # Empty input
    assert tok.tokenize("") == []
    assert tok.tokenize_with_positions("") == {}


def test_binary_postings_and_doc_store_roundtrip(tmp_path: Path):
    """Verify pack_postings/unpack_postings, DocStore mmap O(1) lookup & append,
    TermDict binary search (including miss cases), and PostingsReader mmap slicing.
    """
    # 1. Postings binary packing/unpacking round-trip
    assert unpack_postings(pack_postings([])) == []

    postings = [
        Posting(doc_id=0, tf=3, positions=[0, 12, 45]),
        Posting(doc_id=7, tf=1, positions=[65535]),
        Posting(doc_id=42, tf=0, positions=[]),
    ]
    packed = pack_postings(postings)
    unpacked = unpack_postings(packed)
    assert unpacked == postings

    # 2. DocStoreWriter / DocStoreReader round-trip + O(1) lookup + append
    docs = [
        {"doc_id": 0, "symbol_name": "alpha", "content": "def alpha(): pass"},
        {"doc_id": 1, "symbol_name": "beta", "content": "def beta(): return 'café'"},
        {"doc_id": 2, "symbol_name": "gamma", "content": "class Gamma: ..."},
    ]
    with DocStoreWriter(tmp_path, append=False) as dw:
        for d in docs:
            dw.write_doc(d["doc_id"], d)

    # Append a 4th doc
    extra_doc = {"doc_id": 3, "symbol_name": "delta", "content": "def delta(): return 4"}
    with DocStoreWriter(tmp_path, append=True) as dw:
        dw.write_doc(extra_doc["doc_id"], extra_doc)

    assert (tmp_path / "doc_store.idx").stat().st_size == 4 * DOC_IDX_STRUCT.size

    with DocStoreReader(tmp_path) as dr:
        assert dr.doc_count == 4
        for expected in docs + [extra_doc]:
            assert dr.get_doc(expected["doc_id"]) == expected
        assert dr.get_doc(-1) is None
        assert dr.get_doc(4) is None
        assert dr.get_doc(9999) is None

    # 3. PostingsWriter + TermDictWriter -> TermDictReader binary search + PostingsReader
    term_postings = {
        "foxtrot": [Posting(doc_id=2, tf=2, positions=[4, 9])],
        "banana": [Posting(doc_id=0, tf=1, positions=[1]), Posting(doc_id=3, tf=1, positions=[0])],
        "juliet": [Posting(doc_id=1, tf=4, positions=[0, 1, 2, 3])],
        "delta": [Posting(doc_id=3, tf=1, positions=[5])],
        "hotel": [Posting(doc_id=0, tf=2, positions=[7, 8])],
    }

    entries: list[TermEntry] = []
    with PostingsWriter(tmp_path, append=False) as pw:
        for term, plist in term_postings.items():
            offset, length = pw.write_postings(plist)
            entries.append(
                TermEntry(
                    term=term,
                    doc_freq=len(plist),
                    postings_offset=offset,
                    postings_len=length,
                )
            )

    # Supply unsorted entries to verify TermDictWriter sorts them lexicographically
    with TermDictWriter(tmp_path) as tw:
        written = tw.write_entries(entries)
        assert written == len(term_postings)

    with TermDictReader(tmp_path) as tr, PostingsReader(tmp_path) as pr:
        assert tr.term_count == len(term_postings)

        # Verify hits and postings round-trip
        for term, expected_postings in term_postings.items():
            entry = tr.lookup(term)
            assert entry is not None
            assert entry.term == term
            assert entry.doc_freq == len(expected_postings)
            assert pr.read_postings(entry.postings_offset, entry.postings_len) == expected_postings

        # Miss cases: before first, between existing terms, after last
        assert tr.lookup("alpha") is None
        assert tr.lookup("charlie") is None
        assert tr.lookup("echo") is None
        assert tr.lookup("golf") is None
        assert tr.lookup("india") is None
        assert tr.lookup("zulu") is None

    # 4. Manifest save/load round-trip
    manifest = IndexManifest(
        doc_count=4,
        live_doc_count=4,
        term_count=5,
        avg_doc_len=12.5,
        total_tokens=50,
        next_doc_id=4,
        tombstones=[],
        file_to_doc_ids={"a.py": [0, 1]},
    )
    manifest_path = tmp_path / "manifest.json"
    manifest.save(manifest_path)
    loaded = IndexManifest.load(manifest_path)
    assert loaded.magic == MAGIC
    assert loaded.version == FORMAT_VERSION
    assert loaded == manifest


def test_index_build_and_lexical_recall(tmp_path: Path):
    """Build an index on realistic AST CodeChunks and verify exact symbol,
    content, and kind-filtered queries rank the expected chunks first.
    """
    chunks = [
        _make_chunk(
            chunk_id="chunk::auth_service",
            file_path="/repo/auth/service.py",
            relative_path="auth/service.py",
            symbol_name="AuthService",
            symbol_kind="class",
            context_header="File: auth/service.py | Kind: class | Name: AuthService",
            content=(
                "class AuthService:\n"
                "    def authenticate(self, username, password):\n"
                "        return self.verify_credentials(username, password)\n"
            ),
            start_line=1,
            end_line=15,
        ),
        _make_chunk(
            chunk_id="chunk::decode_jwt",
            file_path="/repo/auth/jwt_utils.py",
            relative_path="auth/jwt_utils.py",
            symbol_name="decode_jwt_token",
            symbol_kind="function",
            context_header="File: auth/jwt_utils.py | Kind: function | Name: decode_jwt_token",
            content=(
                "def decode_jwt_token(raw_token: str, secret_key: str):\n"
                "    # Validate cryptographic signature and expiration timestamp\n"
                "    header, payload, signature = raw_token.split('.')\n"
                "    return verify_hmac_signature(payload, signature, secret_key)\n"
            ),
            start_line=10,
            end_line=25,
        ),
        _make_chunk(
            chunk_id="chunk::db_pool",
            file_path="/repo/db/pool.py",
            relative_path="db/pool.py",
            symbol_name="ConnectionPool",
            symbol_kind="class",
            context_header="File: db/pool.py | Kind: class | Name: ConnectionPool",
            content=(
                "class ConnectionPool:\n"
                "    def acquire_connection(self, timeout_ms=5000):\n"
                "        return self._queue.get(timeout=timeout_ms)\n"
            ),
            start_line=1,
            end_line=20,
        ),
        _make_chunk(
            chunk_id="chunk::rate_limiter",
            file_path="/repo/middleware/rate_limit.py",
            relative_path="middleware/rate_limit.py",
            symbol_name="sliding_window_limiter",
            symbol_kind="function",
            context_header="File: middleware/rate_limit.py | Kind: function | Name: sliding_window_limiter",
            content=(
                "def sliding_window_limiter(client_ip: str, max_requests: int):\n"
                "    # Enforce per-IP request quota using Redis sorted sets\n"
                "    return check_quota(client_ip, max_requests)\n"
            ),
            start_line=5,
            end_line=18,
        ),
    ]

    index_dir = tmp_path / "index"
    writer = InvertedIndexWriter(index_dir)
    manifest = writer.build(chunks)

    assert manifest.doc_count == 4
    assert manifest.live_doc_count == 4
    assert manifest.term_count > 20
    assert manifest.avg_doc_len > 0.0

    for filename in (
        "manifest.json",
        "doc_store.idx",
        "doc_store.bin",
        "terms.dict",
        "terms.idx",
        "postings.bin",
    ):
        assert (index_dir / filename).is_file()

    with InvertedIndexReader.open(index_dir) as reader:
        # Exact symbol lookup ranks AuthService #1
        sym_hits = reader.bm25_search("AuthService")
        assert len(sym_hits) >= 1
        assert sym_hits[0][1]["symbol_name"] == "AuthService"

        # Content/conceptual query ranks decode_jwt_token #1
        content_hits = reader.bm25_search("cryptographic signature expiration")
        assert len(content_hits) >= 1
        assert content_hits[0][1]["symbol_name"] == "decode_jwt_token"

        # Sub-token query from camelCase / snake_case
        sub_hits = reader.bm25_search("acquire connection timeout")
        assert len(sub_hits) >= 1
        assert sub_hits[0][1]["symbol_name"] == "ConnectionPool"

        # Kind filtering
        class_only = reader.bm25_search("AuthService", kind_filter="class")
        assert len(class_only) >= 1
        assert all(doc["symbol_kind"] == "class" for _, doc in class_only)

        func_only = reader.bm25_search("AuthService", kind_filter="function")
        assert all(doc["symbol_name"] != "AuthService" for _, doc in func_only)


def test_true_process_restart_persistence(tmp_path: Path):
    """Build an index in tmp_path, then spawn a completely separate Python subprocess
    that imports ONLY InvertedIndexReader & PersistentSearchEngine, opens the index
    from disk without re-indexing, runs queries, and asserts exact results match.
    """
    chunks = [
        _make_chunk(
            chunk_id="chunk::tokenizer_cls",
            file_path="/proj/core/tokenizer.py",
            relative_path="core/tokenizer.py",
            symbol_name="LexicalTokenizer",
            symbol_kind="class",
            context_header="File: core/tokenizer.py | Kind: class | Name: LexicalTokenizer",
            content="class LexicalTokenizer:\n    def split_camel_case(self, text): pass\n",
            start_line=1,
            end_line=12,
        ),
        _make_chunk(
            chunk_id="chunk::bm25_fn",
            file_path="/proj/core/ranking.py",
            relative_path="core/ranking.py",
            symbol_name="compute_okapi_bm25",
            symbol_kind="function",
            context_header="File: core/ranking.py | Kind: function | Name: compute_okapi_bm25",
            content=(
                "def compute_okapi_bm25(tf, df, doc_len, avg_dl):\n"
                "    # Inverse document frequency with length normalization\n"
                "    return idf * tf\n"
            ),
            start_line=20,
            end_line=35,
        ),
    ]

    index_dir = tmp_path / "persisted_index"
    writer = InvertedIndexWriter(index_dir)
    expected_manifest = writer.build(chunks)

    # Fresh subprocess: NEVER imports writer/scanner/chunker, only reader & engine.
    probe_code = """
import json
import sys
from app.retrieval.inverted_index import InvertedIndexReader
from app.retrieval.engine import PersistentSearchEngine

index_dir = sys.argv[1]
root_dir = sys.argv[2]

with InvertedIndexReader.open(index_dir) as reader:
    reader_hits = reader.bm25_search("LexicalTokenizer")
    bm25_hits = reader.bm25_search("inverse document frequency")
    manifest_stats = {
        "doc_count": reader.manifest.doc_count,
        "live_doc_count": reader.manifest.live_doc_count,
        "term_count": reader.manifest.term_count,
    }

with PersistentSearchEngine(root_dir, index_dir=index_dir) as engine:
    loaded = engine.load_existing_index()
    resp_sym = engine.search("LexicalTokenizer")
    resp_content = engine.search("inverse document frequency")

output = {
    "loaded": loaded,
    "manifest_stats": manifest_stats,
    "reader_top_symbol": reader_hits[0][1]["symbol_name"] if reader_hits else None,
    "reader_content_top": bm25_hits[0][1]["symbol_name"] if bm25_hits else None,
    "engine_sym_total": resp_sym.total_matches,
    "engine_sym_top": resp_sym.results[0].symbol_name if resp_sym.results else None,
    "engine_sym_match_type": resp_sym.results[0].match_type if resp_sym.results else None,
    "engine_sym_score": resp_sym.results[0].score if resp_sym.results else 0.0,
    "engine_content_top": resp_content.results[0].symbol_name if resp_content.results else None,
    "engine_content_score": resp_content.results[0].score if resp_content.results else 0.0,
}
print(json.dumps(output))
"""

    proc = subprocess.run(
        [sys.executable, "-c", probe_code, str(index_dir), str(tmp_path)],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc.returncode == 0, f"Subprocess failed:\nSTDOUT: {proc.stdout}\nSTDERR: {proc.stderr}"

    payload = json.loads(proc.stdout.strip())
    assert payload["loaded"] is True
    assert payload["manifest_stats"] == {
        "doc_count": expected_manifest.doc_count,
        "live_doc_count": expected_manifest.live_doc_count,
        "term_count": expected_manifest.term_count,
    }
    assert payload["reader_top_symbol"] == "LexicalTokenizer"
    assert payload["reader_content_top"] == "compute_okapi_bm25"
    assert payload["engine_sym_total"] >= 1
    assert payload["engine_sym_top"] == "LexicalTokenizer"
    assert payload["engine_sym_match_type"] == "exact_symbol"
    assert payload["engine_sym_score"] > 0.0
    assert payload["engine_content_top"] == "compute_okapi_bm25"
    assert payload["engine_content_score"] > 0.0


def test_bm25_mathematical_properties(tmp_path: Path):
    """Prove Okapi BM25 mathematical invariants with controlled corpora:
    1. Higher TF scores higher (with doc length held constant) and matches exact formula.
    2. Rarer terms (lower DF / higher IDF) score higher than common terms.
    3. Shorter documents with equal TF score higher than longer documents (b > 0).
    """
    k1 = 1.2
    b = 0.75

    # --- Property 1: Higher TF scores higher (length controlled) ---
    tf_dir = tmp_path / "bm25_tf"
    tf_chunks = [
        _make_chunk(
            chunk_id="high_tf",
            file_path="/bm25/a.py",
            relative_path="a.py",
            symbol_name=None,
            context_header="",
            content="quantum quantum quantum quantum alpha beta gamma delta epsilon zeta",
        ),
        _make_chunk(
            chunk_id="low_tf",
            file_path="/bm25/b.py",
            relative_path="b.py",
            symbol_name=None,
            context_header="",
            content="quantum alpha beta gamma delta epsilon zeta eta theta iota",
        ),
        _make_chunk(
            chunk_id="filler",
            file_path="/bm25/c.py",
            relative_path="c.py",
            symbol_name=None,
            context_header="",
            content="omega psi chi phi upsilon tau sigma rho pi omicron",
        ),
    ]
    InvertedIndexWriter(tf_dir).build(tf_chunks)

    with InvertedIndexReader.open(tf_dir) as reader:
        hits = reader.bm25_search("quantum", k1=k1, b=b)
        assert len(hits) == 2
        score_high, doc_high = hits[0]
        score_low, doc_low = hits[1]

        assert doc_high["id"] == "high_tf"
        assert doc_low["id"] == "low_tf"
        assert doc_high["doc_len"] == doc_low["doc_len"]
        assert score_high > score_low > 0.0

        # Verify exact Okapi BM25 formula match
        n_docs = 3
        df = 2
        avg_dl = reader.manifest.avg_doc_len
        idf = math.log(1.0 + (n_docs - df + 0.5) / (df + 0.5))
        expected_high = idf * (4.0 * (k1 + 1.0)) / (
            4.0 + k1 * (1.0 - b + b * (doc_high["doc_len"] / avg_dl))
        )
        expected_low = idf * (1.0 * (k1 + 1.0)) / (
            1.0 + k1 * (1.0 - b + b * (doc_low["doc_len"] / avg_dl))
        )
        assert score_high == pytest.approx(expected_high, rel=1e-6)
        assert score_low == pytest.approx(expected_low, rel=1e-6)

    # --- Property 2: Rarer terms (lower DF / higher IDF) score higher ---
    idf_dir = tmp_path / "bm25_idf"
    idf_chunks = [
        _make_chunk(
            chunk_id="doc_rare",
            file_path="/idf/d0.py",
            relative_path="d0.py",
            symbol_name=None,
            context_header="",
            content="rareterm padone padtwo padthree padfour",
        ),
        _make_chunk(
            chunk_id="doc_common_1",
            file_path="/idf/d1.py",
            relative_path="d1.py",
            symbol_name=None,
            context_header="",
            content="commonterm padone padtwo padthree padfour",
        ),
        _make_chunk(
            chunk_id="doc_common_2",
            file_path="/idf/d2.py",
            relative_path="d2.py",
            symbol_name=None,
            context_header="",
            content="commonterm padfive padsix padseven padeight",
        ),
        _make_chunk(
            chunk_id="doc_common_3",
            file_path="/idf/d3.py",
            relative_path="d3.py",
            symbol_name=None,
            context_header="",
            content="commonterm padnine padten padeleven padtwelve",
        ),
        _make_chunk(
            chunk_id="doc_common_4",
            file_path="/idf/d4.py",
            relative_path="d4.py",
            symbol_name=None,
            context_header="",
            content="commonterm alpha beta gamma delta",
        ),
        _make_chunk(
            chunk_id="doc_common_5",
            file_path="/idf/d5.py",
            relative_path="d5.py",
            symbol_name=None,
            context_header="",
            content="commonterm epsilon zeta eta theta",
        ),
    ]
    InvertedIndexWriter(idf_dir).build(idf_chunks)

    with InvertedIndexReader.open(idf_dir) as reader:
        rare_hits = reader.bm25_search("rareterm", k1=k1, b=b)
        common_hits = reader.bm25_search("commonterm", k1=k1, b=b)
        assert len(rare_hits) == 1
        assert len(common_hits) == 5
        assert rare_hits[0][0] > common_hits[0][0] > 0.0

        # Combined query must rank the rare-term document above common-term documents
        combined_hits = reader.bm25_search("rareterm commonterm", k1=k1, b=b)
        assert combined_hits[0][1]["id"] == "doc_rare"

    # --- Property 3: Shorter document with equal TF scores higher (b > 0) ---
    len_dir = tmp_path / "bm25_len"
    long_filler = " ".join(f"word{i}" for i in range(40))
    len_chunks = [
        _make_chunk(
            chunk_id="short_doc",
            file_path="/len/s.py",
            relative_path="s.py",
            symbol_name=None,
            context_header="",
            content="merkle tree",
        ),
        _make_chunk(
            chunk_id="long_doc",
            file_path="/len/l.py",
            relative_path="l.py",
            symbol_name=None,
            context_header="",
            content=f"merkle {long_filler}",
        ),
        _make_chunk(
            chunk_id="other_doc",
            file_path="/len/o.py",
            relative_path="o.py",
            symbol_name=None,
            context_header="",
            content="unrelated filler content here",
        ),
    ]
    InvertedIndexWriter(len_dir).build(len_chunks)

    with InvertedIndexReader.open(len_dir) as reader:
        hits_norm = reader.bm25_search("merkle", k1=k1, b=0.75)
        assert len(hits_norm) == 2
        assert hits_norm[0][1]["id"] == "short_doc"
        assert hits_norm[1][1]["id"] == "long_doc"
        assert hits_norm[0][0] > hits_norm[1][0] > 0.0

        # Sanity check: with b=0.0 (length normalization disabled), equal TF => equal score
        hits_no_norm = reader.bm25_search("merkle", k1=k1, b=0.0)
        assert hits_no_norm[0][0] == pytest.approx(hits_no_norm[1][0], rel=1e-6)


def test_incremental_append_and_tombstone_update(tmp_path: Path):
    """Build an initial index, incrementally update an existing file (tombstoning old
    doc_ids) and append a new file, then verify removed terms vanish, new terms are
    searchable, untouched docs persist, and live_doc_count is accurate across reload.
    """
    index_dir = tmp_path / "inc_index"
    writer = InvertedIndexWriter(index_dir)

    initial_chunks = [
        _make_chunk(
            chunk_id="chunk::a1",
            file_path="/repo/a.py",
            relative_path="a.py",
            symbol_name="legacy_handler",
            content="def legacy_handler(): return obsoletealpha",
        ),
        _make_chunk(
            chunk_id="chunk::a2",
            file_path="/repo/a.py",
            relative_path="a.py",
            symbol_name="legacy_helper",
            content="def legacy_helper(): return deprecatedbeta",
        ),
        _make_chunk(
            chunk_id="chunk::b1",
            file_path="/repo/b.py",
            relative_path="b.py",
            symbol_name="stable_worker",
            content="def stable_worker(): return stablegamma",
        ),
    ]

    m1 = writer.build(initial_chunks)
    assert m1.doc_count == 3
    assert m1.live_doc_count == 3
    assert m1.tombstones == []

    with InvertedIndexReader.open(index_dir) as reader:
        assert len(reader.bm25_search("obsoletealpha")) == 1
        assert len(reader.bm25_search("stablegamma")) == 1

    # Incremental update: replace a.py (2 old chunks -> 1 new chunk) and add c.py (1 new chunk)
    delta_chunks = [
        _make_chunk(
            chunk_id="chunk::a_v2",
            file_path="/repo/a.py",
            relative_path="a.py",
            symbol_name="modern_handler",
            content="def modern_handler(): return modernzeta",
        ),
        _make_chunk(
            chunk_id="chunk::c1",
            file_path="/repo/c.py",
            relative_path="c.py",
            symbol_name="brand_new_service",
            content="def brand_new_service(): return brandnewomega",
        ),
    ]
    m2 = writer.append_chunks(delta_chunks)

    assert m2.doc_count == 5
    assert m2.live_doc_count == 3
    assert sorted(m2.tombstones) == [0, 1]
    assert m2.next_doc_id == 5

    # Reload from disk and verify tombstone filtering + new terms + untouched terms
    with InvertedIndexReader.open(index_dir) as reader:
        assert reader.manifest.live_doc_count == 3
        assert reader.manifest.doc_count == 5
        assert reader.get_document(0) is None
        assert reader.get_document(1) is None
        assert reader.get_document(2) is not None

        # Removed terms from tombstoned docs must return no results
        assert reader.bm25_search("obsoletealpha") == []
        assert reader.bm25_search("deprecatedbeta") == []

        # Updated a.py term is searchable
        modern_hits = reader.bm25_search("modernzeta")
        assert len(modern_hits) == 1
        assert modern_hits[0][1]["symbol_name"] == "modern_handler"

        # Newly appended c.py term is searchable
        new_hits = reader.bm25_search("brandnewomega")
        assert len(new_hits) == 1
        assert new_hits[0][1]["symbol_name"] == "brand_new_service"

        # Untouched b.py chunk remains searchable
        stable_hits = reader.bm25_search("stablegamma")
        assert len(stable_hits) == 1
        assert stable_hits[0][1]["symbol_name"] == "stable_worker"


def test_repo_scanner_and_cli_restart_demo(tmp_path: Path):
    """Verify RepoScanner uses PersistentSearchEngine on python_project fixture AND
    run the CLI (index -> inspect -> search) in separate subprocesses to prove
    end-to-end before/after process restart works cleanly.
    """
    fixture_dir = str((settings.FIXTURES_DIR / "python_project").resolve())

    # 1. RepoScanner integration check
    scanner = RepoScanner(fixture_dir)
    try:
        scanner.scan_and_index()
        assert isinstance(scanner.search_engine, PersistentSearchEngine)
        assert len(scanner.search_engine.chunks) > 0
        assert len(scanner.search_engine.symbols) > 0

        resp_sym = scanner.search_engine.search("AuthService")
        assert resp_sym.total_matches >= 1
        assert resp_sym.results[0].symbol_name == "AuthService"

        resp_concept = scanner.search_engine.search("token decode validate")
        assert resp_concept.total_matches >= 1
        assert any(
            "jwt_utils" in r.relative_path or "service" in r.relative_path
            for r in resp_concept.results
        )
    finally:
        scanner.search_engine.close()

    # 2. End-to-end CLI restart demo in isolated temp index directory
    cli_index_dir = tmp_path / "cli_index"

    # Process 1: index
    proc_index = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "index",
            fixture_dir,
            "--index-dir",
            str(cli_index_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc_index.returncode == 0, (
        f"CLI index failed:\nSTDOUT: {proc_index.stdout}\nSTDERR: {proc_index.stderr}"
    )
    assert (cli_index_dir / "manifest.json").is_file()
    assert (cli_index_dir / "postings.bin").is_file()

    # Process 2: inspect
    proc_inspect = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "inspect",
            fixture_dir,
            "--index-dir",
            str(cli_index_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc_inspect.returncode == 0, (
        f"CLI inspect failed:\nSTDOUT: {proc_inspect.stdout}\nSTDERR: {proc_inspect.stderr}"
    )
    for expected_file in ("doc_store.idx", "doc_store.bin", "terms.dict", "postings.bin"):
        assert expected_file in proc_inspect.stdout

    # Process 3: search (completely fresh Python process, zero re-indexing)
    proc_search = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "search",
            fixture_dir,
            "AuthService",
            "--limit",
            "5",
            "--index-dir",
            str(cli_index_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc_search.returncode == 0, (
        f"CLI search failed:\nSTDOUT: {proc_search.stdout}\nSTDERR: {proc_search.stderr}"
    )
    assert "AuthService" in proc_search.stdout

    # Process 4: search against missing index exits non-zero with clear message
    missing_dir = tmp_path / "does_not_exist"
    proc_missing = subprocess.run(
        [
            sys.executable,
            "-m",
            "app.retrieval.cli",
            "search",
            fixture_dir,
            "AuthService",
            "--index-dir",
            str(missing_dir),
        ],
        cwd=str(BACKEND_DIR),
        capture_output=True,
        text=True,
        check=False,
    )
    assert proc_missing.returncode != 0
