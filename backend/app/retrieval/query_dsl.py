"""Phase 5 Structured Code Query Language (DSL) for Nous.

Hand-written Lexer -> Recursive-Descent Parser -> Query AST -> Constraint Executor
supporting 7 composable filter predicates evaluated directly against Nous's
on-disk inverted index (``InvertedIndexReader``), ``HybridFusionEngine``, and
structural code graphs (``GraphStore.call_graph`` & ``GraphStore.dep_graph``).

Supported filters:
- ``func:<name>`` (aliases: ``symbol``, ``name``)
- ``lang:<language>`` (alias: ``language``; normalizes ``py``, ``ts``, ``js``, ``rs``, etc.)
- ``calls:<target>`` (outgoing edges in ``call_graph``)
- ``called_by:<caller>`` (aliases: ``calledby``, ``callers``; incoming edges in ``call_graph``)
- ``path:<pattern>`` (alias: ``file``; substring or ``fnmatch`` glob)
- ``kind:<symbol_kind>`` (alias: ``type``)
- ``imports:<module_or_file>`` (outgoing edges in ``dep_graph``)
"""

from __future__ import annotations

import math
import os
import re
import time
from dataclasses import dataclass, field
from typing import Any, Optional

from app.graph.graph_store import GraphStore
from app.retrieval.fusion import HybridFusionEngine
from app.retrieval.inverted_index import InvertedIndexReader

FIELD_ALIASES: dict[str, str] = {
    "func": "func",
    "symbol": "func",
    "name": "func",
    "lang": "lang",
    "language": "lang",
    "calls": "calls",
    "called_by": "called_by",
    "calledby": "called_by",
    "callers": "called_by",
    "path": "path",
    "file": "path",
    "kind": "kind",
    "type": "kind",
    "imports": "imports",
}

LANG_ALIASES: dict[str, str] = {
    "py": "python",
    "python": "python",
    "ts": "typescript",
    "tsx": "typescript",
    "typescript": "typescript",
    "js": "javascript",
    "jsx": "javascript",
    "javascript": "javascript",
    "rs": "rust",
    "rust": "rust",
    "go": "go",
    "golang": "go",
    "java": "java",
    "cpp": "cpp",
    "c++": "cpp",
    "c": "c",
}


class DSLParseError(ValueError):
    """Raised when a structured code query contains invalid DSL syntax."""

    def __init__(self, message: str, position: int = 0) -> None:
        self.message = message
        self.position = int(position)
        super().__init__(f"{message} (at position {self.position})")


@dataclass
class Token:
    """Single lexical token produced by ``CodeQueryLexer``."""

    kind: str  # FILTER, NEGATION, AND, TEXT, PHRASE, LPAREN, RPAREN
    value: str
    position: int


@dataclass
class QueryFilter:
    """Normalized structured filter predicate."""

    field: str
    value: str
    negated: bool = False

    def to_dict(self) -> dict[str, Any]:
        return {
            "field": self.field,
            "value": self.value,
            "negated": self.negated,
        }

    def format(self) -> str:
        prefix = "-" if self.negated else ""
        val = f'"{self.value}"' if " " in self.value else self.value
        return f"{prefix}{self.field}:{val}"


@dataclass
class ParsedCodeQuery:
    """AST representation of a parsed DSL query."""

    filters: list[QueryFilter] = field(default_factory=list)
    free_text: str = ""
    raw_query: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "raw_query": self.raw_query,
            "filters": [f.to_dict() for f in self.filters],
            "free_text": self.free_text,
        }


@dataclass
class DSLResultItem:
    """Single constraint-satisfying search hit with matched constraint explanations."""

    doc_id: int
    chunk_id: str
    symbol_id: Optional[str]
    symbol_name: Optional[str]
    symbol_kind: Optional[str]
    file_path: str
    relative_path: str
    language: str
    start_line: int
    end_line: int
    snippet: str
    context_header: str
    score: float
    matched_constraints: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "doc_id": self.doc_id,
            "chunk_id": self.chunk_id,
            "symbol_id": self.symbol_id,
            "symbol_name": self.symbol_name,
            "symbol_kind": self.symbol_kind,
            "file_path": self.file_path,
            "relative_path": self.relative_path,
            "language": self.language,
            "start_line": self.start_line,
            "end_line": self.end_line,
            "snippet": self.snippet,
            "context_header": self.context_header,
            "score": round(float(self.score), 6),
            "matched_constraints": list(self.matched_constraints),
        }


@dataclass
class DSLSearchResponse:
    """Response returned by ``CodeQueryExecutor.execute()``."""

    raw_query: str
    parsed_query: ParsedCodeQuery
    total_matches: int
    elapsed_ms: float
    results: list[DSLResultItem] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "raw_query": self.raw_query,
            "parsed_query": self.parsed_query.to_dict(),
            "total_matches": self.total_matches,
            "elapsed_ms": round(float(self.elapsed_ms), 2),
            "results": [r.to_dict() for r in self.results],
        }


class CodeQueryLexer:
    """Hand-written character-by-character lexer for Nous's code query DSL."""

    def _read_quoted(self, text: str, start: int) -> tuple[str, int]:
        """Read a double-quoted string starting at ``start`` (the opening ``"``)."""
        pos = start + 1
        n = len(text)
        chars: list[str] = []
        while pos < n:
            ch = text[pos]
            if ch == "\\" and pos + 1 < n:
                nxt = text[pos + 1]
                if nxt in ('"', "\\"):
                    chars.append(nxt)
                    pos += 2
                    continue
            if ch == '"':
                return "".join(chars), pos + 1
            chars.append(ch)
            pos += 1
        raise DSLParseError("Unterminated quoted string", start)

    def tokenize(self, text: str) -> list[Token]:
        """Scan ``text`` into a list of ``Token`` objects."""
        tokens: list[Token] = []
        pos = 0
        n = len(text)

        while pos < n:
            ch = text[pos]

            if ch.isspace():
                pos += 1
                continue

            if ch == "(":
                tokens.append(Token("LPAREN", "(", pos))
                pos += 1
                continue

            if ch == ")":
                tokens.append(Token("RPAREN", ")", pos))
                pos += 1
                continue

            if ch == '"':
                phrase, new_pos = self._read_quoted(text, pos)
                tokens.append(Token("PHRASE", phrase, pos))
                pos = new_pos
                continue

            # Leading '-' before a non-whitespace token acts as negation.
            if ch == "-" and pos + 1 < n and not text[pos + 1].isspace() and text[pos + 1] not in ("(", ")"):
                tokens.append(Token("NEGATION", "-", pos))
                pos += 1
                continue

            # Read word / potential filter key up to delimiter.
            start = pos
            while pos < n and not text[pos].isspace() and text[pos] not in ("(", ")", ":", '"'):
                pos += 1
            word = text[start:pos]

            if pos < n and text[pos] == ":":
                # Filter token: <key>:<value>
                if not word:
                    raise DSLParseError("Missing filter key before ':'", start)
                pos += 1  # consume ':'
                if pos >= n or text[pos].isspace() or text[pos] in ("(", ")"):
                    raise DSLParseError(f"Empty filter value for '{word}:'", start)

                if text[pos] == '"':
                    val, new_pos = self._read_quoted(text, pos)
                    pos = new_pos
                else:
                    val_start = pos
                    while pos < n and not text[pos].isspace() and text[pos] not in ("(", ")"):
                        if text[pos] == '"':
                            raise DSLParseError("Unexpected quote inside unquoted filter value", pos)
                        pos += 1
                    val = text[val_start:pos]

                if not val:
                    raise DSLParseError(f"Empty filter value for '{word}:'", start)

                tokens.append(Token("FILTER", f"{word}:{val}", start))
                continue

            if word == "AND":
                tokens.append(Token("AND", "AND", start))
            elif word == "NOT":
                tokens.append(Token("NEGATION", "NOT", start))
            else:
                tokens.append(Token("TEXT", word, start))

        return tokens


_MAX_PAREN_DEPTH = 32


class CodeQueryParser:
    """Recursive-descent parser converting ``CodeQueryLexer`` tokens into ``ParsedCodeQuery``."""

    def __init__(self) -> None:
        self.lexer = CodeQueryLexer()

    def parse(self, query: str) -> ParsedCodeQuery:
        tokens = self.lexer.tokenize(query)
        self._tokens = tokens
        self._pos = 0
        self._depth = 0
        self._filters: list[QueryFilter] = []
        self._free_parts: list[str] = []

        self._parse_expr_list(in_parens=False)

        return ParsedCodeQuery(
            filters=self._filters,
            free_text=" ".join(self._free_parts).strip(),
            raw_query=query,
        )

    def _peek(self) -> Optional[Token]:
        if self._pos < len(self._tokens):
            return self._tokens[self._pos]
        return None

    def _advance(self) -> Token:
        tok = self._tokens[self._pos]
        self._pos += 1
        return tok

    def _parse_expr_list(self, in_parens: bool) -> None:
        seen_expr = False
        while self._peek() is not None:
            tok = self._peek()
            assert tok is not None

            if tok.kind == "RPAREN":
                if not in_parens:
                    raise DSLParseError("Unmatched ')'", tok.position)
                return

            if tok.kind == "AND":
                if not seen_expr:
                    raise DSLParseError("Unexpected leading 'AND'", tok.position)
                self._advance()
                nxt = self._peek()
                if nxt is None or nxt.kind in ("RPAREN", "AND"):
                    raise DSLParseError("Expected expression after 'AND'", tok.position)
                continue

            self._parse_term()
            seen_expr = True

    def _parse_term(self) -> None:
        tok = self._peek()
        assert tok is not None

        if tok.kind == "LPAREN":
            lparen = self._advance()
            self._depth += 1
            if self._depth > _MAX_PAREN_DEPTH:
                raise DSLParseError(
                    f"Parenthesis nesting exceeds maximum depth ({_MAX_PAREN_DEPTH})",
                    lparen.position,
                )
            try:
                self._parse_expr_list(in_parens=True)
                closing = self._peek()
                if closing is None or closing.kind != "RPAREN":
                    raise DSLParseError("Unclosed '('", lparen.position)
                self._advance()
            finally:
                self._depth -= 1
            return

        negated = False
        neg_tok: Optional[Token] = None
        if tok.kind == "NEGATION":
            negated = True
            neg_tok = self._advance()
            tok = self._peek()
            if tok is None or tok.kind in ("RPAREN", "AND", "NEGATION"):
                raise DSLParseError(
                    f"Expected filter after negation '{neg_tok.value}'",
                    neg_tok.position,
                )

        if tok.kind == "FILTER":
            f_tok = self._advance()
            raw_key, raw_val = f_tok.value.split(":", 1)
            canonical = FIELD_ALIASES.get(raw_key.lower())
            if canonical is None:
                valid = ", ".join(sorted(set(FIELD_ALIASES.values())))
                raise DSLParseError(
                    f"Unknown filter key '{raw_key}'. Supported filters: {valid}",
                    f_tok.position,
                )
            norm_val = raw_val
            if canonical == "lang":
                norm_val = LANG_ALIASES.get(raw_val.lower(), raw_val.lower())
            self._filters.append(
                QueryFilter(field=canonical, value=norm_val, negated=negated)
            )
            return

        if tok.kind in ("TEXT", "PHRASE"):
            if negated and neg_tok is not None:
                raise DSLParseError(
                    f"Negation '{neg_tok.value}' must be applied to a filter (e.g. -path:tests/)",
                    neg_tok.position,
                )
            t_tok = self._advance()
            if t_tok.value:
                self._free_parts.append(t_tok.value)
            return

        raise DSLParseError(f"Unexpected token '{tok.value}'", tok.position)


def is_structured_query(query: str) -> bool:
    """Return ``True`` if ``query`` parses cleanly and contains at least one DSL filter."""
    if not query or ":" not in query:
        return False
    try:
        parsed = CodeQueryParser().parse(query)
        return len(parsed.filters) > 0
    except DSLParseError:
        return False


def _norm_path(p: str) -> str:
    return os.path.normpath(p).replace("\\", "/").lower()


def _matches_pattern(candidate: str, pattern: str) -> bool:
    """Case-insensitive glob (if ``*``/``?`` present; brackets escaped) or substring match."""
    cand_l = candidate.lower()
    pat_l = pattern.lower()
    if "*" in pat_l or "?" in pat_l:
        regex_parts: list[str] = []
        for ch in pat_l:
            if ch == "*":
                regex_parts.append(".*")
            elif ch == "?":
                regex_parts.append(".")
            else:
                regex_parts.append(re.escape(ch))
        return re.fullmatch("".join(regex_parts), cand_l, flags=re.DOTALL) is not None
    return pat_l in cand_l


def _symbol_node_matches(node_id: str, pattern: str) -> bool:
    """Match a ``call_graph`` node ID (``file_path::symbol_name``) against ``pattern``."""
    sym_name = node_id.rsplit("::", 1)[-1]
    if _matches_pattern(sym_name, pattern):
        return True
    return _matches_pattern(node_id, pattern)


def _file_node_matches(file_node: str, pattern: str) -> bool:
    """Match a ``dep_graph`` file path node against an ``imports:`` pattern."""
    norm_node = _norm_path(file_node)
    norm_pat = pattern.replace("\\", "/").lower()
    if _matches_pattern(norm_node, norm_pat):
        return True
    # Also match module stem (e.g. imports:jwt_utils -> .../auth/jwt_utils.py)
    stem = os.path.splitext(os.path.basename(norm_node))[0]
    return _matches_pattern(stem, norm_pat)


class CodeQueryExecutor:
    """Executes parsed DSL queries against Nous's inverted index and code graphs."""

    def __init__(
        self,
        lexical_reader: InvertedIndexReader,
        graph_store: Optional[GraphStore] = None,
        fusion_engine: Optional[HybridFusionEngine] = None,
    ) -> None:
        self.lexical_reader = lexical_reader
        self.graph_store = graph_store
        self.fusion_engine = fusion_engine
        self.parser = CodeQueryParser()

    def _iter_live_docs(self) -> list[tuple[int, dict[str, Any]]]:
        if self.lexical_reader.doc_store is None:
            return []
        tombstones = self.lexical_reader._tombstones
        docs: list[tuple[int, dict[str, Any]]] = []
        for doc_id, doc in self.lexical_reader.doc_store.iter_docs():
            if doc_id not in tombstones:
                docs.append((doc_id, doc))
        return docs

    def _resolve_calls_set(self, target_pattern: str) -> set[str]:
        """Return ``symbol_id``s in ``call_graph`` that call a symbol matching ``target_pattern``."""
        if self.graph_store is None:
            return set()
        cg = self.graph_store.call_graph
        matched_targets = [
            str(n) for n in cg.nodes if _symbol_node_matches(str(n), target_pattern)
        ]
        callers: set[str] = set()
        for tgt in matched_targets:
            for caller in cg.predecessors(tgt):
                callers.add(str(caller))
        return callers

    def _resolve_called_by_set(self, caller_pattern: str) -> set[str]:
        """Return ``symbol_id``s in ``call_graph`` called by a symbol matching ``caller_pattern``."""
        if self.graph_store is None:
            return set()
        cg = self.graph_store.call_graph
        matched_callers = [
            str(n) for n in cg.nodes if _symbol_node_matches(str(n), caller_pattern)
        ]
        callees: set[str] = set()
        for caller in matched_callers:
            for callee in cg.successors(caller):
                callees.add(str(callee))
        return callees

    def _resolve_imports_set(self, target_pattern: str) -> set[str]:
        """Return normalized file paths in ``dep_graph`` that import ``target_pattern``."""
        if self.graph_store is None:
            return set()
        dg = self.graph_store.dep_graph
        matched_targets = [
            str(n) for n in dg.nodes if _file_node_matches(str(n), target_pattern)
        ]
        importers: set[str] = set()
        for tgt in matched_targets:
            for importer in dg.predecessors(tgt):
                importers.add(_norm_path(str(importer)))
        return importers

    def execute(self, query: str, limit: int = 20) -> DSLSearchResponse:
        """Parse and execute a structured DSL query, returning ranked ``DSLSearchResponse``."""
        t0 = time.perf_counter()
        parsed = self.parser.parse(query)

        if limit <= 0 or (not parsed.filters and not parsed.free_text):
            return DSLSearchResponse(
                raw_query=query,
                parsed_query=parsed,
                total_matches=0,
                elapsed_ms=round((time.perf_counter() - t0) * 1000.0, 2),
                results=[],
            )

        # Precompute graph filter sets once per query.
        graph_sets: list[Optional[set[str]]] = []
        for flt in parsed.filters:
            if flt.field == "calls":
                graph_sets.append(self._resolve_calls_set(flt.value))
            elif flt.field == "called_by":
                graph_sets.append(self._resolve_called_by_set(flt.value))
            elif flt.field == "imports":
                graph_sets.append(self._resolve_imports_set(flt.value))
            else:
                graph_sets.append(None)

        live_docs = self._iter_live_docs()
        surviving: list[tuple[int, dict[str, Any], list[str], float]] = []

        for doc_id, doc in live_docs:
            sym_name = str(doc.get("symbol_name") or "")
            sym_id = str(doc.get("symbol_id") or "")
            sym_kind = str(doc.get("symbol_kind") or "")
            rel_path = str(doc.get("relative_path") or "").replace("\\", "/")
            file_path = str(doc.get("file_path") or "")
            lang = str(doc.get("language") or "").lower()
            norm_lang = LANG_ALIASES.get(lang, lang)

            all_ok = True
            matched_tags: list[str] = []
            specificity_bonus = 0.0

            for flt, gset in zip(parsed.filters, graph_sets):
                if flt.field == "func":
                    raw_match = bool(sym_name) and _matches_pattern(sym_name, flt.value)
                    if raw_match and not flt.negated and sym_name.lower() == flt.value.lower():
                        specificity_bonus += 2.0
                elif flt.field == "lang":
                    raw_match = norm_lang == flt.value.lower()
                elif flt.field == "path":
                    raw_match = bool(rel_path) and _matches_pattern(rel_path, flt.value.replace("\\", "/"))
                elif flt.field == "kind":
                    raw_match = sym_kind.lower() == flt.value.lower()
                elif flt.field in ("calls", "called_by"):
                    assert gset is not None
                    raw_match = bool(sym_id) and (sym_id in gset)
                elif flt.field == "imports":
                    assert gset is not None
                    raw_match = bool(file_path) and (_norm_path(file_path) in gset)
                else:
                    raw_match = False

                passed = (not raw_match) if flt.negated else raw_match
                if not passed:
                    all_ok = False
                    break
                matched_tags.append(flt.format())

            if all_ok:
                surviving.append((doc_id, doc, matched_tags, specificity_bonus))

        if not surviving:
            return DSLSearchResponse(
                raw_query=query,
                parsed_query=parsed,
                total_matches=0,
                elapsed_ms=round((time.perf_counter() - t0) * 1000.0, 2),
                results=[],
            )

        # Rank surviving candidates.
        scored_items: list[tuple[float, int, dict[str, Any], list[str]]] = []

        if parsed.free_text:
            text_scores: dict[int, float] = {}
            pool_limit = max(len(live_docs), 100)
            if self.fusion_engine is not None:
                fusion_k = min(pool_limit, max(limit * 5, 200))
                f_resp = self.fusion_engine.search(
                    parsed.free_text,
                    limit=fusion_k,
                    method="rrf",
                    candidate_k=fusion_k,
                )
                for item in f_resp.results:
                    text_scores[item.doc_id] = item.final_score
            else:
                bm25_hits = self.lexical_reader.bm25_search(
                    parsed.free_text, limit=pool_limit
                )
                for score, doc in bm25_hits:
                    text_scores[int(doc.get("doc_id", -1))] = float(score)

            for doc_id, doc, tags, spec_bonus in surviving:
                t_score = text_scores.get(doc_id)
                if t_score is not None and t_score > 0.0:
                    scored_items.append(
                        (
                            t_score + (0.01 * spec_bonus),
                            doc_id,
                            doc,
                            tags + [f'text:"{parsed.free_text}"'],
                        )
                    )
        else:
            cg = self.graph_store.call_graph if self.graph_store is not None else None
            for doc_id, doc, tags, spec_bonus in surviving:
                sym_id = doc.get("symbol_id")
                deg = int(cg.degree(sym_id)) if (cg is not None and sym_id in cg) else 0
                base = float(len(parsed.filters)) + spec_bonus + 0.1 * math.log1p(deg)
                scored_items.append((base, doc_id, doc, tags))

        scored_items.sort(key=lambda item: (-item[0], item[1]))
        total_matches = len(scored_items)

        results: list[DSLResultItem] = []
        for score, doc_id, doc, tags in scored_items[:limit]:
            content = str(doc.get("content") or "")
            snippet = "\n".join(content.splitlines()[:5])
            results.append(
                DSLResultItem(
                    doc_id=doc_id,
                    chunk_id=str(doc.get("id", f"doc::{doc_id}")),
                    symbol_id=doc.get("symbol_id"),
                    symbol_name=doc.get("symbol_name"),
                    symbol_kind=doc.get("symbol_kind") or "code_block",
                    file_path=str(doc.get("file_path") or ""),
                    relative_path=str(doc.get("relative_path") or ""),
                    language=str(doc.get("language") or "unknown"),
                    start_line=int(doc.get("start_line", 1)),
                    end_line=int(doc.get("end_line", 1)),
                    snippet=snippet,
                    context_header=str(doc.get("context_header") or ""),
                    score=round(float(score), 6),
                    matched_constraints=tags,
                )
            )

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return DSLSearchResponse(
            raw_query=query,
            parsed_query=parsed,
            total_matches=total_matches,
            elapsed_ms=elapsed_ms,
            results=results,
        )
