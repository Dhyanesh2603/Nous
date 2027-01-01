"""Phase 6 Multi-Step Agentic Q&A & Ripple Impact Explanation Layer for Nous.

Implements a Retrieve -> Reason -> Respond multi-step loop over Phases 1–5:
- ``HybridFusionEngine`` (BM25 + HNSW Semantic ANN + Graph Proximity)
- ``CodeQueryExecutor`` (Structured Code Query DSL: ``func:``, ``calls:``,
  ``called_by:``, ``imports:``, ``path:``, ``kind:``, ``lang:``)
- Transitive ``blast_radius`` traversal over ``GraphStore.call_graph`` & ``dep_graph``

Every retrieval tool call is logged and recorded in ``AgentQAResponse.trace``.
Answers are strictly grounded in the retrieved AST evidence pool with verbatim
``[relative_path:start-end]`` citations and zero hallucinated files or symbols.
"""

from __future__ import annotations

import logging
import os
import re
import time
from collections import deque
from dataclasses import dataclass, field
from typing import Any, Optional

from app.ai.llm_client import LLMClient, LLMMessage
from app.graph.graph_store import GraphStore
from app.retrieval.fusion import HybridFusionEngine
from app.retrieval.inverted_index import InvertedIndexReader
from app.retrieval.query_dsl import CodeQueryExecutor, DSLParseError
from app.retrieval.semantic_index import SemanticIndex

logger = logging.getLogger(__name__)

_IDENT_RE = re.compile(r"`([^`]+)`|([A-Za-z_][A-Za-z0-9_./-]{2,})")

_IMPACT_KEYWORDS = (
    "break",
    "impact",
    "blast radius",
    "ripple",
    "affect",
    "signature",
    "remove",
    "delete",
    "rename",
    "change",
    "modify",
    "refactor",
)
_DEP_KEYWORDS = (
    "import",
    "imports",
    "depend",
    "depends",
    "dependency",
    "dependencies",
    "referencing",
)
_FLOW_KEYWORDS = (
    "how does",
    "how do",
    "flow",
    "trace",
    "work",
    "end to end",
    "end-to-end",
    "pipeline",
    "lifecycle",
    "call chain",
    "execution",
)
_LOOKUP_KEYWORDS = (
    "where is",
    "find",
    "locate",
    "definition",
    "defined",
    "show me",
    "what is",
)


@dataclass
class RetrievalStep:
    """Auditable record of a single retrieval tool call in the agentic loop."""

    step_num: int
    tool: str  # "hybrid_search" | "dsl_search" | "blast_radius" | "context_expand"
    query: str
    reason: str
    num_hits: int
    top_hits: list[str] = field(default_factory=list)
    elapsed_ms: float = 0.0

    def to_dict(self) -> dict[str, Any]:
        return {
            "step_num": self.step_num,
            "tool": self.tool,
            "query": self.query,
            "reason": self.reason,
            "num_hits": self.num_hits,
            "top_hits": list(self.top_hits),
            "elapsed_ms": round(float(self.elapsed_ms), 2),
        }


@dataclass
class CitedChunk:
    """Grounded AST evidence chunk cited in an ``AgentQAResponse``."""

    doc_id: int
    symbol_name: Optional[str]
    symbol_kind: Optional[str]
    relative_path: str
    start_line: int
    end_line: int
    score: float
    snippet: str
    source_tool: str

    def citation_ref(self) -> str:
        return f"{self.relative_path}:{self.start_line}-{self.end_line}"

    def label(self) -> str:
        if self.symbol_name:
            return f"{self.symbol_name} ({self.citation_ref()})"
        return self.citation_ref()

    def to_dict(self) -> dict[str, Any]:
        return {
            "doc_id": self.doc_id,
            "symbol_name": self.symbol_name,
            "symbol_kind": self.symbol_kind,
            "relative_path": self.relative_path,
            "start_line": self.start_line,
            "end_line": self.end_line,
            "score": round(float(self.score), 6),
            "snippet": self.snippet,
            "source_tool": self.source_tool,
        }


@dataclass
class AgentQAResponse:
    """Structured multi-step Q&A response with visible retrieval trace and citations."""

    question: str
    intent: str  # "impact" | "flow" | "dependencies" | "lookup" | "general"
    answer: str
    citations: list[CitedChunk]
    trace: list[RetrievalStep]
    provider: str
    model: str
    is_fallback: bool
    total_retrieval_calls: int
    elapsed_ms: float

    def to_dict(self) -> dict[str, Any]:
        return {
            "question": self.question,
            "intent": self.intent,
            "answer": self.answer,
            "citations": [c.to_dict() for c in self.citations],
            "trace": [t.to_dict() for t in self.trace],
            "provider": self.provider,
            "model": self.model,
            "is_fallback": self.is_fallback,
            "total_retrieval_calls": self.total_retrieval_calls,
            "elapsed_ms": round(float(self.elapsed_ms), 2),
        }


def _norm_path(p: str) -> str:
    return os.path.normpath(p).replace("\\", "/").lower()


def _quote_dsl_value(value: str) -> str:
    """Quote and escape a DSL filter value when it contains delimiters."""
    if not value:
        return '""'
    if any(ch.isspace() or ch in '()"' for ch in value):
        escaped = value.replace("\\", "\\\\").replace('"', '\\"')
        return f'"{escaped}"'
    return value


class CodebaseQAAgent:
    """Multi-step Retrieve -> Reason -> Respond agent grounded in Nous's retrieval stack."""

    def __init__(
        self,
        lexical_reader: InvertedIndexReader,
        semantic_index: Optional[SemanticIndex] = None,
        graph_store: Optional[GraphStore] = None,
        llm_client: Optional[LLMClient] = None,
    ) -> None:
        self.lexical_reader = lexical_reader
        self.semantic_index = semantic_index
        self.graph_store = graph_store
        self.llm_client = llm_client
        self.fusion_engine = HybridFusionEngine(
            lexical_reader,
            semantic_index=semantic_index,
            graph_store=graph_store,
        )
        self.dsl_executor = CodeQueryExecutor(
            lexical_reader,
            graph_store=graph_store,
            fusion_engine=self.fusion_engine,
        )

    def _classify_intent(self, question: str) -> str:
        q = question.lower()

        def _matches_any(keywords: tuple[str, ...]) -> bool:
            return any(re.search(rf"\b{re.escape(kw)}\b", q) for kw in keywords)

        if _matches_any(_IMPACT_KEYWORDS):
            return "impact"
        if _matches_any(_DEP_KEYWORDS):
            return "dependencies"
        if _matches_any(_FLOW_KEYWORDS):
            return "flow"
        if _matches_any(_LOOKUP_KEYWORDS):
            return "lookup"
        return "general"

    def _collect_known_symbols_and_files(
        self,
    ) -> tuple[dict[str, str], dict[str, str], dict[str, int]]:
        """Build quick lookup tables from live docs for entity resolution."""
        sym_lower_to_exact: dict[str, str] = {}
        file_stem_to_rel: dict[str, str] = {}
        sym_id_to_doc_id: dict[str, int] = {}

        if self.lexical_reader.doc_store is None:
            return sym_lower_to_exact, file_stem_to_rel, sym_id_to_doc_id

        tombstones = self.lexical_reader._tombstones
        for doc_id, doc in self.lexical_reader.doc_store.iter_docs():
            if doc_id in tombstones:
                continue
            sym_name = doc.get("symbol_name")
            if sym_name:
                sym_lower_to_exact[str(sym_name).lower()] = str(sym_name)
            sym_id = doc.get("symbol_id")
            if sym_id:
                sym_id_to_doc_id[str(sym_id)] = doc_id
            rel_path = str(doc.get("relative_path") or "").replace("\\", "/")
            if rel_path:
                file_stem_to_rel[rel_path.lower()] = rel_path
                base = os.path.basename(rel_path).lower()
                stem = os.path.splitext(base)[0]
                file_stem_to_rel[base] = rel_path
                file_stem_to_rel[stem] = rel_path

        return sym_lower_to_exact, file_stem_to_rel, sym_id_to_doc_id

    def _extract_entities(
        self,
        question: str,
        sym_lower_to_exact: dict[str, str],
        file_stem_to_rel: dict[str, str],
    ) -> tuple[list[str], list[str]]:
        """Extract verified symbol names and file/module names mentioned in ``question``."""
        symbol_entities: list[str] = []
        file_entities: list[str] = []
        seen_syms: set[str] = set()
        seen_files: set[str] = set()

        for match in _IDENT_RE.finditer(question):
            raw = (match.group(1) or match.group(2) or "").strip()
            if not raw:
                continue
            # Strip trailing punctuation / possessive "'s"
            cleaned = re.sub(r"('s|[.,?!:;()]+)$", "", raw)
            key = cleaned.lower()
            if not key:
                continue

            if key in sym_lower_to_exact:
                exact = sym_lower_to_exact[key]
                if exact not in seen_syms:
                    seen_syms.add(exact)
                    symbol_entities.append(exact)

            if key in file_stem_to_rel:
                rel = file_stem_to_rel[key]
                if rel not in seen_files:
                    seen_files.add(rel)
                    file_entities.append(rel)

        return symbol_entities, file_entities

    def _add_evidence(
        self,
        evidence: dict[int, CitedChunk],
        doc_id: int,
        symbol_name: Optional[str],
        symbol_kind: Optional[str],
        relative_path: str,
        start_line: int,
        end_line: int,
        score: float,
        snippet: str,
        source_tool: str,
    ) -> None:
        existing = evidence.get(doc_id)
        if existing is None or score > existing.score:
            evidence[doc_id] = CitedChunk(
                doc_id=doc_id,
                symbol_name=symbol_name,
                symbol_kind=symbol_kind,
                relative_path=relative_path.replace("\\", "/"),
                start_line=start_line,
                end_line=end_line,
                score=score,
                snippet=snippet,
                source_tool=source_tool,
            )

    def _run_hybrid_step(
        self,
        trace: list[RetrievalStep],
        evidence: dict[int, CitedChunk],
        query: str,
        reason: str,
        tool_name: str = "hybrid_search",
        limit: int = 5,
        context_file_path: Optional[str] = None,
        context_symbol_id: Optional[str] = None,
    ) -> list[Any]:
        t0 = time.perf_counter()
        resp = self.fusion_engine.search(
            query,
            limit=limit,
            method="rrf",
            context_file_path=context_file_path,
            context_symbol_id=context_symbol_id,
        )
        elapsed = round((time.perf_counter() - t0) * 1000.0, 2)
        top_hits: list[str] = []
        for item in resp.results:
            label = (
                f"{item.symbol_name} ({item.relative_path}:{item.start_line}-{item.end_line})"
                if item.symbol_name
                else f"{item.relative_path}:{item.start_line}-{item.end_line}"
            )
            top_hits.append(label)
            self._add_evidence(
                evidence=evidence,
                doc_id=item.doc_id,
                symbol_name=item.symbol_name,
                symbol_kind=item.symbol_kind,
                relative_path=item.relative_path,
                start_line=item.start_line,
                end_line=item.end_line,
                score=item.final_score,
                snippet=item.snippet,
                source_tool=tool_name,
            )

        step = RetrievalStep(
            step_num=len(trace) + 1,
            tool=tool_name,
            query=query,
            reason=reason,
            num_hits=len(resp.results),
            top_hits=top_hits[:5],
            elapsed_ms=elapsed,
        )
        trace.append(step)
        logger.info(
            "[AgentQA step %d] %s(%r) -> %d hits in %.2f ms",
            step.step_num,
            step.tool,
            step.query,
            step.num_hits,
            step.elapsed_ms,
        )
        return resp.results

    def _run_dsl_step(
        self,
        trace: list[RetrievalStep],
        evidence: dict[int, CitedChunk],
        dsl_query: str,
        reason: str,
        limit: int = 10,
    ) -> list[Any]:
        t0 = time.perf_counter()
        try:
            resp = self.dsl_executor.execute(dsl_query, limit=limit)
            results = resp.results
        except DSLParseError as exc:
            logger.warning("[AgentQA] DSL error for %r: %s", dsl_query, exc)
            results = []
        elapsed = round((time.perf_counter() - t0) * 1000.0, 2)

        top_hits: list[str] = []
        for item in results:
            label = (
                f"{item.symbol_name} ({item.relative_path}:{item.start_line}-{item.end_line})"
                if item.symbol_name
                else f"{item.relative_path}:{item.start_line}-{item.end_line}"
            )
            top_hits.append(label)
            self._add_evidence(
                evidence=evidence,
                doc_id=item.doc_id,
                symbol_name=item.symbol_name,
                symbol_kind=item.symbol_kind,
                relative_path=item.relative_path,
                start_line=item.start_line,
                end_line=item.end_line,
                score=item.score,
                snippet=item.snippet,
                source_tool="dsl_search",
            )

        step = RetrievalStep(
            step_num=len(trace) + 1,
            tool="dsl_search",
            query=dsl_query,
            reason=reason,
            num_hits=len(results),
            top_hits=top_hits[:5],
            elapsed_ms=elapsed,
        )
        trace.append(step)
        logger.info(
            "[AgentQA step %d] dsl_search(%r) -> %d hits in %.2f ms",
            step.step_num,
            dsl_query,
            step.num_hits,
            step.elapsed_ms,
        )
        return results

    def _run_blast_radius_step(
        self,
        trace: list[RetrievalStep],
        evidence: dict[int, CitedChunk],
        target_sym_id: Optional[str],
        target_file_path: Optional[str],
        sym_id_to_doc_id: dict[str, int],
        reason: str,
        max_hops: int = 4,
    ) -> list[dict[str, Any]]:
        """Compute transitive incoming impact hops over ``call_graph`` and ``dep_graph``."""
        t0 = time.perf_counter()
        impacted: list[dict[str, Any]] = []
        top_hits: list[str] = []
        query_label = target_sym_id or target_file_path or "unknown"

        if self.graph_store is not None:
            cg = self.graph_store.call_graph
            dg = self.graph_store.dep_graph

            # 1. Transitive callers in call_graph (predecessors = callers)
            if target_sym_id and target_sym_id in cg:
                visited: dict[str, int] = {target_sym_id: 0}
                q: deque[tuple[str, int]] = deque([(target_sym_id, 0)])
                while q:
                    node, hop = q.popleft()
                    if hop >= max_hops:
                        continue
                    for caller in cg.predecessors(node):
                        caller_s = str(caller)
                        if caller_s not in visited:
                            visited[caller_s] = hop + 1
                            q.append((caller_s, hop + 1))
                            doc_id = sym_id_to_doc_id.get(caller_s)
                            doc = (
                                self.lexical_reader.get_document(doc_id)
                                if doc_id is not None
                                else None
                            )
                            if doc is not None and doc_id is not None:
                                rel = str(doc.get("relative_path") or "").replace("\\", "/")
                                sym_n = doc.get("symbol_name")
                                s_line = int(doc.get("start_line", 1))
                                e_line = int(doc.get("end_line", 1))
                                snip = "\n".join(str(doc.get("content") or "").splitlines()[:5])
                                score = round(0.8 ** (hop + 1), 4)
                                self._add_evidence(
                                    evidence=evidence,
                                    doc_id=doc_id,
                                    symbol_name=sym_n,
                                    symbol_kind=doc.get("symbol_kind"),
                                    relative_path=rel,
                                    start_line=s_line,
                                    end_line=e_line,
                                    score=score,
                                    snippet=snip,
                                    source_tool="blast_radius",
                                )
                                impacted.append(
                                    {
                                        "symbol_name": sym_n,
                                        "relative_path": rel,
                                        "start_line": s_line,
                                        "end_line": e_line,
                                        "hop": hop + 1,
                                        "kind": "caller",
                                    }
                                )
                                top_hits.append(f"{sym_n} ({rel}:{s_line}-{e_line}, hop {hop + 1})")

            # 2. Transitive importing files in dep_graph (predecessors = importers)
            if target_file_path:
                matched_file_node: Optional[str] = None
                if target_file_path in dg:
                    matched_file_node = target_file_path
                else:
                    norm_t = _norm_path(target_file_path)
                    for n in dg.nodes:
                        if _norm_path(str(n)) == norm_t or _norm_path(str(n)).endswith("/" + norm_t):
                            matched_file_node = str(n)
                            break

                if matched_file_node is not None:
                    seen_files = {matched_file_node: 0}
                    fq: deque[tuple[str, int]] = deque([(matched_file_node, 0)])
                    while fq:
                        fnode, hop = fq.popleft()
                        if hop >= max_hops:
                            continue
                        for importer in dg.predecessors(fnode):
                            imp_s = str(importer)
                            if imp_s not in seen_files:
                                seen_files[imp_s] = hop + 1
                                fq.append((imp_s, hop + 1))
                                try:
                                    rel_imp = os.path.relpath(
                                        imp_s, self.graph_store.root_dir
                                    ).replace("\\", "/")
                                except ValueError:
                                    rel_imp = imp_s.replace("\\", "/")
                                synthetic_doc_id = -(100000 + len(impacted))
                                self._add_evidence(
                                    evidence=evidence,
                                    doc_id=synthetic_doc_id,
                                    symbol_name=None,
                                    symbol_kind="file",
                                    relative_path=rel_imp,
                                    start_line=1,
                                    end_line=1,
                                    score=round(0.7 ** (hop + 1), 4),
                                    snippet=f"Imported dependency (hop {hop + 1})",
                                    source_tool="blast_radius",
                                )
                                impacted.append(
                                    {
                                        "symbol_name": None,
                                        "relative_path": rel_imp,
                                        "start_line": 1,
                                        "end_line": 1,
                                        "hop": hop + 1,
                                        "kind": "importer_file",
                                    }
                                )
                                if len(top_hits) < 8:
                                    top_hits.append(f"{rel_imp} (import hop {hop + 1})")

        elapsed = round((time.perf_counter() - t0) * 1000.0, 2)
        step = RetrievalStep(
            step_num=len(trace) + 1,
            tool="blast_radius",
            query=query_label,
            reason=reason,
            num_hits=len(impacted),
            top_hits=top_hits[:5],
            elapsed_ms=elapsed,
        )
        trace.append(step)
        logger.info(
            "[AgentQA step %d] blast_radius(%r) -> %d impacted in %.2f ms",
            step.step_num,
            query_label,
            step.num_hits,
            step.elapsed_ms,
        )
        return impacted

    def _synthesize_deterministic(
        self,
        question: str,
        intent: str,
        citations: list[CitedChunk],
        anchor_label: Optional[str],
        callers: list[str],
        callees: list[str],
        importers: list[str],
        blast_hops: list[dict[str, Any]],
    ) -> str:
        """Build a grounded, citation-backed answer strictly from retrieved evidence."""
        if not citations:
            return (
                f"No matching code chunks were found in the indexed repository for: "
                f'"{question}".'
            )

        lines: list[str] = []
        if intent == "impact":
            target = anchor_label or citations[0].label()
            lines.append(f"**Impact Analysis for `{target}`**\n")
            if callers:
                lines.append(
                    "- **Direct callers at risk**: " + ", ".join(f"`{c}`" for c in callers)
                )
            else:
                lines.append("- **Direct callers**: None detected in the call graph.")
            if importers:
                lines.append(
                    "- **Importing files/symbols**: "
                    + ", ".join(f"`{i}`" for i in importers[:8])
                )
            if blast_hops:
                hop_strs = []
                for h in blast_hops[:8]:
                    if h.get("symbol_name"):
                        hop_strs.append(
                            f"`{h['symbol_name']}` [{h['relative_path']}:{h['start_line']}-{h['end_line']}] (hop {h['hop']})"
                        )
                    else:
                        hop_strs.append(f"`{h['relative_path']}` (import hop {h['hop']})")
                lines.append("- **Transitive blast radius**: " + ", ".join(hop_strs))
        elif intent == "dependencies":
            target = anchor_label or citations[0].label()
            lines.append(f"**Dependency Analysis for `{target}`**\n")
            if importers:
                lines.append(
                    "- **Modules / symbols importing this target**: "
                    + ", ".join(f"`{i}`" for i in importers[:10])
                )
            if callers:
                lines.append(
                    "- **Callers invoking symbols in this target**: "
                    + ", ".join(f"`{c}`" for c in callers[:10])
                )
        elif intent == "flow":
            target = anchor_label or citations[0].label()
            lines.append(f"**Execution Flow around `{target}`**\n")
            if callers:
                lines.append(
                    "- **Upstream entry points / callers**: "
                    + ", ".join(f"`{c}`" for c in callers[:8])
                )
            if callees:
                lines.append(
                    "- **Downstream callees invoked**: "
                    + ", ".join(f"`{c}`" for c in callees[:8])
                )
        else:
            lines.append(f"**Grounded Codebase Findings for:** *{question}*\n")

        lines.append("\n**Retrieved Evidence & Citations:**")
        for idx, chunk in enumerate(citations[:8], start=1):
            sym_part = (
                f"`{chunk.symbol_name}` ({chunk.symbol_kind or 'symbol'})"
                if chunk.symbol_name
                else "file chunk"
            )
            first_line = (chunk.snippet.splitlines()[0] if chunk.snippet else "").strip()
            preview = f" — `{first_line[:90]}`" if first_line else ""
            lines.append(
                f"{idx}. {sym_part} at `[{chunk.citation_ref()}]` (via `{chunk.source_tool}`){preview}"
            )

        return "\n".join(lines)

    def _synthesize_with_llm(
        self,
        question: str,
        intent: str,
        citations: list[CitedChunk],
        trace: list[RetrievalStep],
    ) -> Optional[tuple[str, str, str]]:
        """Attempt grounded LLM synthesis via ``LLMClient``; return ``(text, provider, model)`` or ``None``."""
        client = self.llm_client if self.llm_client is not None else LLMClient()
        try:
            avail = client.get_available_providers()
            if avail.get("active_default") == "offline" and self.llm_client is None:
                return None
        except Exception:
            return None

        evidence_blocks: list[str] = []
        for idx, c in enumerate(citations[:10], start=1):
            evidence_blocks.append(
                f"[{idx}] {c.label()} (via {c.source_tool})\n```\n{c.snippet}\n```"
            )
        trace_summary = "\n".join(
            f"- Step {s.step_num}: {s.tool}({s.query!r}) -> {s.num_hits} hits ({s.reason})"
            for s in trace
        )

        system_prompt = (
            "You are Nous, a grounded codebase intelligence assistant. "
            "Answer the developer's question using ONLY the numbered retrieved code chunks "
            "provided below. Cite exact file paths and line numbers like `[relative_path:start-end]` "
            "and `[1]`, `[2]`. Never invent or mention files or symbols that do not appear in the evidence."
        )
        user_prompt = (
            f"Question (intent={intent}): {question}\n\n"
            f"Retrieval Trace:\n{trace_summary}\n\n"
            f"Retrieved Evidence:\n" + "\n\n".join(evidence_blocks)
        )

        try:
            resp = client.generate(
                [
                    LLMMessage(role="system", content=system_prompt),
                    LLMMessage(role="user", content=user_prompt),
                ]
            )
            if resp.is_fallback or not resp.content.strip():
                return None
            return resp.content.strip(), resp.provider, resp.model
        except Exception as exc:
            logger.warning("[AgentQA] LLM synthesis failed, falling back: %s", exc)
            return None

    @staticmethod
    def _imports_target(rel_path: str) -> str:
        norm = rel_path.replace("\\", "/")
        base = os.path.basename(norm)
        stem = os.path.splitext(base)[0]
        if stem.lower() in ("__init__", "index"):
            parent = os.path.dirname(norm)
            if parent:
                return norm
        return stem

    def ask(
        self,
        question: str,
        max_steps: int = 5,
        use_llm: bool = True,
        anchor_symbol_id: Optional[str] = None,
        anchor_file_override: Optional[str] = None,
    ) -> AgentQAResponse:
        """Run the multi-step Retrieve -> Reason -> Respond Q&A loop."""
        t0 = time.perf_counter()
        max_steps = max(1, int(max_steps))
        intent = self._classify_intent(question)

        sym_map, file_map, sym_id_to_doc_id = self._collect_known_symbols_and_files()
        sym_entities, file_entities = self._extract_entities(question, sym_map, file_map)

        trace: list[RetrievalStep] = []
        evidence: dict[int, CitedChunk] = {}

        anchor_sym: Optional[str] = sym_entities[0] if sym_entities else None
        anchor_sym_id: Optional[str] = anchor_symbol_id
        anchor_file: Optional[str] = anchor_file_override or (
            file_entities[0] if file_entities else None
        )
        anchor_file_path: Optional[str] = None
        anchor_label: Optional[str] = None

        callers: list[str] = []
        callees: list[str] = []
        importers: list[str] = []
        blast_hops: list[dict[str, Any]] = []

        # --- Step 1: Anchor Discovery ---
        if anchor_sym_id and anchor_sym_id in sym_id_to_doc_id:
            doc_id = sym_id_to_doc_id[anchor_sym_id]
            doc = self.lexical_reader.get_document(doc_id)
            if doc is not None:
                anchor_sym = doc.get("symbol_name")
                anchor_file = str(doc.get("relative_path") or "").replace("\\", "/") or anchor_file
                anchor_file_path = doc.get("file_path")
                s_line = int(doc.get("start_line", 1))
                e_line = int(doc.get("end_line", 1))
                snip = "\n".join(str(doc.get("content") or "").splitlines()[:5])
                anchor_label = (
                    f"{anchor_sym} ({anchor_file}:{s_line}-{e_line})"
                    if anchor_sym
                    else f"{anchor_file}:{s_line}-{e_line}"
                )
                self._add_evidence(
                    evidence=evidence,
                    doc_id=doc_id,
                    symbol_name=anchor_sym,
                    symbol_kind=doc.get("symbol_kind"),
                    relative_path=anchor_file or "",
                    start_line=s_line,
                    end_line=e_line,
                    score=1.0,
                    snippet=snip,
                    source_tool="dsl_search",
                )
                trace.append(
                    RetrievalStep(
                        step_num=len(trace) + 1,
                        tool="dsl_search",
                        query=f"symbol_id:{anchor_sym_id}",
                        reason=f"Resolved exact symbol_id '{anchor_sym_id}'",
                        num_hits=1,
                        top_hits=[anchor_label],
                        elapsed_ms=0.0,
                    )
                )
        elif intent == "dependencies" and anchor_file:
            imp_target = self._imports_target(anchor_file)
            imp_hits = self._run_dsl_step(
                trace,
                evidence,
                f"imports:{_quote_dsl_value(imp_target)}",
                reason=f"Find all files and symbols importing '{imp_target}'",
            )
            importers.extend(
                f"{h.symbol_name} ({h.relative_path}:{h.start_line}-{h.end_line})"
                if h.symbol_name
                else h.relative_path
                for h in imp_hits
            )
            anchor_label = anchor_file
        elif anchor_sym:
            sym_hits = self._run_dsl_step(
                trace,
                evidence,
                f"func:{_quote_dsl_value(anchor_sym)}",
                reason=f"Locate exact AST definition for symbol '{anchor_sym}'",
            )
            if sym_hits:
                top = sym_hits[0]
                anchor_sym = top.symbol_name or anchor_sym
                anchor_sym_id = top.symbol_id
                anchor_file = top.relative_path
                anchor_file_path = top.file_path
                anchor_label = (
                    f"{top.symbol_name} ({top.relative_path}:{top.start_line}-{top.end_line})"
                    if top.symbol_name
                    else top.relative_path
                )
            else:
                hyb_hits = self._run_hybrid_step(
                    trace,
                    evidence,
                    question,
                    reason="Fallback hybrid search to discover primary anchor chunks",
                )
                if hyb_hits:
                    top = hyb_hits[0]
                    anchor_sym = top.symbol_name
                    anchor_sym_id = top.symbol_id
                    anchor_file = top.relative_path
                    anchor_file_path = top.file_path
                    anchor_label = (
                        f"{top.symbol_name} ({top.relative_path}:{top.start_line}-{top.end_line})"
                        if top.symbol_name
                        else top.relative_path
                    )
        elif anchor_file:
            file_hits = self._run_dsl_step(
                trace,
                evidence,
                f"path:{_quote_dsl_value(anchor_file)}",
                reason=f"Locate AST chunks inside target file '{anchor_file}'",
            )
            if file_hits:
                top = file_hits[0]
                anchor_file = top.relative_path
                anchor_file_path = top.file_path
                anchor_sym = top.symbol_name
                anchor_sym_id = top.symbol_id
                anchor_label = anchor_file
        else:
            hyb_hits = self._run_hybrid_step(
                trace,
                evidence,
                question,
                reason="Initial 3-signal hybrid search to locate primary anchor chunks",
            )
            if hyb_hits:
                top = hyb_hits[0]
                anchor_sym = top.symbol_name
                anchor_sym_id = top.symbol_id
                anchor_file = top.relative_path
                anchor_file_path = top.file_path
                anchor_label = (
                    f"{top.symbol_name} ({top.relative_path}:{top.start_line}-{top.end_line})"
                    if top.symbol_name
                    else top.relative_path
                )

        anchor_imp_target = self._imports_target(anchor_file) if anchor_file else None

        # --- Steps 2..max_steps: Reason & Structural Follow-up Expansion ---
        if intent == "impact":
            if anchor_sym and len(trace) < max_steps:
                caller_hits = self._run_dsl_step(
                    trace,
                    evidence,
                    f"calls:{_quote_dsl_value(anchor_sym)}",
                    reason=f"Find direct callers of '{anchor_sym}' that may break",
                )
                callers.extend(
                    f"{h.symbol_name} ({h.relative_path}:{h.start_line}-{h.end_line})"
                    for h in caller_hits
                    if h.symbol_name
                )

            if (anchor_sym_id or anchor_file_path or anchor_file) and len(trace) < max_steps:
                blast_hops = self._run_blast_radius_step(
                    trace,
                    evidence,
                    target_sym_id=anchor_sym_id,
                    target_file_path=anchor_file_path or anchor_file,
                    sym_id_to_doc_id=sym_id_to_doc_id,
                    reason=f"Compute transitive call-graph & import blast radius for '{anchor_sym or anchor_file}'",
                )

            if anchor_imp_target and len(trace) < max_steps:
                imp_hits = self._run_dsl_step(
                    trace,
                    evidence,
                    f"imports:{_quote_dsl_value(anchor_imp_target)}",
                    reason=f"Identify modules importing '{anchor_imp_target}'",
                )
                for h in imp_hits:
                    lbl = (
                        f"{h.symbol_name} ({h.relative_path}:{h.start_line}-{h.end_line})"
                        if h.symbol_name
                        else h.relative_path
                    )
                    if lbl not in importers:
                        importers.append(lbl)

        elif intent == "flow":
            if anchor_sym and len(trace) < max_steps:
                callee_hits = self._run_dsl_step(
                    trace,
                    evidence,
                    f"called_by:{_quote_dsl_value(anchor_sym)}",
                    reason=f"Trace downstream callees invoked by '{anchor_sym}'",
                )
                callees.extend(
                    f"{h.symbol_name} ({h.relative_path}:{h.start_line}-{h.end_line})"
                    for h in callee_hits
                    if h.symbol_name
                )
            if anchor_sym and len(trace) < max_steps:
                caller_hits = self._run_dsl_step(
                    trace,
                    evidence,
                    f"calls:{_quote_dsl_value(anchor_sym)}",
                    reason=f"Trace upstream callers invoking '{anchor_sym}'",
                )
                callers.extend(
                    f"{h.symbol_name} ({h.relative_path}:{h.start_line}-{h.end_line})"
                    for h in caller_hits
                    if h.symbol_name
                )
            if anchor_file and len(trace) < max_steps:
                self._run_hybrid_step(
                    trace,
                    evidence,
                    question,
                    reason=f"Context-anchored hybrid expansion around '{anchor_file}'",
                    tool_name="context_expand",
                    limit=5,
                    context_file_path=anchor_file,
                    context_symbol_id=anchor_sym_id,
                )

        elif intent == "dependencies":
            if anchor_file and len(trace) < max_steps:
                self._run_dsl_step(
                    trace,
                    evidence,
                    f"path:{_quote_dsl_value(anchor_file)}",
                    reason=f"Retrieve definitions inside target module '{anchor_file}'",
                )
            if anchor_sym and len(trace) < max_steps:
                caller_hits = self._run_dsl_step(
                    trace,
                    evidence,
                    f"calls:{_quote_dsl_value(anchor_sym)}",
                    reason=f"Find direct callers of '{anchor_sym}'",
                )
                callers.extend(
                    f"{h.symbol_name} ({h.relative_path}:{h.start_line}-{h.end_line})"
                    for h in caller_hits
                    if h.symbol_name
                )
            elif anchor_file and len(trace) < max_steps:
                self._run_hybrid_step(
                    trace,
                    evidence,
                    question,
                    reason=f"Context-anchored hybrid search around '{anchor_file}'",
                    tool_name="context_expand",
                    limit=5,
                    context_file_path=anchor_file,
                )

        else:  # lookup / general
            if anchor_sym and len(trace) < max_steps:
                caller_hits = self._run_dsl_step(
                    trace,
                    evidence,
                    f"calls:{_quote_dsl_value(anchor_sym)}",
                    reason=f"Gather usage sites calling '{anchor_sym}'",
                )
                callers.extend(
                    f"{h.symbol_name} ({h.relative_path}:{h.start_line}-{h.end_line})"
                    for h in caller_hits
                    if h.symbol_name
                )
            if len(trace) < max_steps and (anchor_file or anchor_sym_id):
                self._run_hybrid_step(
                    trace,
                    evidence,
                    question,
                    reason=f"Context-anchored hybrid expansion around '{anchor_file or anchor_sym}'",
                    tool_name="context_expand",
                    limit=5,
                    context_file_path=anchor_file,
                    context_symbol_id=anchor_sym_id,
                )

        # Deduplicated evidence ordered by score descending.
        citations = sorted(
            evidence.values(),
            key=lambda c: (-c.score, c.doc_id),
        )[:12]

        # --- Synthesis ---
        provider = "deterministic-retrieval"
        model = "nous-grounded-synthesizer"
        is_fallback = True
        answer: Optional[str] = None

        if use_llm and citations:
            llm_out = self._synthesize_with_llm(question, intent, citations, trace)
            if llm_out is not None:
                answer, provider, model = llm_out
                is_fallback = False

        if answer is None:
            answer = self._synthesize_deterministic(
                question=question,
                intent=intent,
                citations=citations,
                anchor_label=anchor_label,
                callers=callers,
                callees=callees,
                importers=importers,
                blast_hops=blast_hops,
            )

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)
        return AgentQAResponse(
            question=question,
            intent=intent,
            answer=answer,
            citations=citations,
            trace=trace,
            provider=provider,
            model=model,
            is_fallback=is_fallback,
            total_retrieval_calls=len(trace),
            elapsed_ms=elapsed_ms,
        )

    def explain_ripple_impact(
        self,
        target_symbol_or_file: str,
        change_type: str = "breaking",
        use_llm: bool = False,
    ) -> AgentQAResponse:
        """Explain the ripple effect / blast radius of changing ``target_symbol_or_file``."""
        target = target_symbol_or_file.strip()
        resolved_sym_id: Optional[str] = None
        if "::" in target:
            _, _, sym_id_to_doc_id = self._collect_known_symbols_and_files()
            if target in sym_id_to_doc_id:
                resolved_sym_id = target
            else:
                norm_target = _norm_path(target)
                for candidate_id in sym_id_to_doc_id:
                    cand_norm = _norm_path(candidate_id)
                    if cand_norm == norm_target or cand_norm.endswith("/" + norm_target):
                        resolved_sym_id = candidate_id
                        break

        question = (
            f"What would break if I make a {change_type} change to {target_symbol_or_file}?"
        )
        return self.ask(
            question,
            max_steps=5,
            use_llm=use_llm,
            anchor_symbol_id=resolved_sym_id,
        )
