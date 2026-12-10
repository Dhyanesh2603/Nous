"""Nous Ultimate MCP Tool & Resource Registry (Phase 10).

Wires all 7 Nous MCP tools and 3 MCP resources directly onto Nous's live
scanner, custom retrieval engine, Context Compiler, Repository Memory Store,
Ripple Simulator, Git Archaeology, and Autonomous Analysts Hub.
"""

from __future__ import annotations

import json
import os
from typing import Any, Optional

from app.analysts import AnalystsRunRequest, AutonomousAnalystsHub
from app.analysis.archaeology import ArchaeologyEngine
from app.analysis.architecture_detector import ArchitectureDetector
from app.analysis.ripple_simulator import RippleSimulatorEngine
from app.context_compiler import ContextCompileRequest, ContextCompiler
from app.mcp_server.protocol import MCPServer
from app.memory import MemoryCreateRequest, RepositoryMemoryStore
from app.retrieval.service import RetrievalService


def _rel(path: str, repo_root: str) -> str:
    if os.path.isabs(path):
        try:
            return os.path.relpath(path, repo_root).replace("\\", "/")
        except ValueError:
            return path.replace("\\", "/")
    return path.replace("\\", "/")


class NousMCPToolbox:
    """Binds a ``RepoScanner`` to an ``MCPServer`` exposing all Nous Ultimate tools."""

    def __init__(self, scanner: Any) -> None:
        self.scanner = scanner
        base_dir = getattr(scanner.search_engine, "root_dir", scanner.root_dir)
        self.retrieval = RetrievalService(scanner)
        self.memory = RepositoryMemoryStore(base_dir)
        self.compiler = ContextCompiler(scanner, memory_store=self.memory)
        self.analysts = AutonomousAnalystsHub(scanner, memory_store=self.memory)

    # ------------------------------------------------------------- tool impls

    def tool_search(self, args: dict[str, Any]) -> dict[str, Any]:
        query = str(args.get("query", "")).strip()
        if not query:
            raise ValueError("'query' is required")
        method = str(args.get("method", "rrf"))
        limit = int(args.get("limit", 10))
        context_file = args.get("context_file")
        context_symbol = args.get("context_symbol")
        return self.retrieval.smart_query(
            query=query,
            method=method,
            limit=max(1, min(limit, 50)),
            context_file=context_file,
            context_symbol=context_symbol,
        )

    def tool_explain(self, args: dict[str, Any]) -> dict[str, Any]:
        target = str(args.get("target", "")).strip()
        if not target:
            raise ValueError("'target' (symbol name, file path, or module) is required")
        include_code = bool(args.get("include_code", True))
        root_dir = self.scanner.root_dir
        target_low = target.lower().replace("\\", "/")

        # 1. Try matching AST symbol first
        matched_sym = None
        for sym in getattr(self.scanner.search_engine, "symbols", []):
            if sym.name.lower() == target_low or sym.id.lower() == target_low:
                matched_sym = sym
                break
        if matched_sym is None:
            for sym in getattr(self.scanner.search_engine, "symbols", []):
                if target_low in sym.name.lower():
                    matched_sym = sym
                    break

        if matched_sym is not None:
            rel_file = _rel(matched_sym.file_path, root_dir)
            call_graph = getattr(self.scanner.graph_store, "call_graph", None)
            sym_lookup = {s.id: s for s in getattr(self.scanner.search_engine, "symbols", [])}
            callers: list[dict[str, Any]] = []
            callees: list[dict[str, Any]] = []
            if call_graph is not None and matched_sym.id in call_graph:
                for cid in list(call_graph.predecessors(matched_sym.id))[:12]:
                    cs = sym_lookup.get(cid)
                    callers.append(
                        {
                            "symbol": cs.name if cs else str(cid),
                            "file": _rel(cs.file_path, root_dir) if cs else None,
                            "signature": cs.signature if cs else None,
                        }
                    )
                for tid in list(call_graph.successors(matched_sym.id))[:12]:
                    ts = sym_lookup.get(tid)
                    callees.append(
                        {
                            "symbol": ts.name if ts else str(tid),
                            "file": _rel(ts.file_path, root_dir) if ts else None,
                            "signature": ts.signature if ts else None,
                        }
                    )

            memories = [
                {
                    "id": m.record.id,
                    "type": m.record.memory_type,
                    "title": m.record.title,
                    "content": m.record.content,
                }
                for m in self.memory.for_context(
                    files=[rel_file],
                    symbols=[matched_sym.name],
                    query=matched_sym.name,
                    limit=5,
                )
            ]
            res: dict[str, Any] = {
                "target_type": "symbol",
                "name": matched_sym.name,
                "kind": matched_sym.kind.value if hasattr(matched_sym.kind, "value") else str(matched_sym.kind),
                "file": rel_file,
                "lines": [matched_sym.start_line, matched_sym.end_line],
                "signature": matched_sym.signature,
                "docstring": matched_sym.docstring,
                "complexity": getattr(matched_sym, "complexity", 1),
                "callers": callers,
                "callees": callees,
                "risk_summary": (
                    f"High fan-in ({len(callers)} callers)"
                    if len(callers) >= 3
                    else f"{len(callers)} direct callers, {len(callees)} direct callees"
                ),
                "memories": memories,
            }
            if include_code and matched_sym.code_content:
                res["code"] = matched_sym.code_content[:3000]
            return res

        # 2. Fallback to matching file path
        for abs_path, ast in (self.scanner.file_asts or {}).items():
            rel_file = _rel(abs_path, root_dir)
            if rel_file.lower() == target_low or rel_file.lower().endswith("/" + target_low) or target_low in rel_file.lower():
                dep_graph = getattr(self.scanner.graph_store, "dep_graph", None)
                imported_by = (
                    [_rel(n, root_dir) for n in list(dep_graph.predecessors(abs_path))[:12]]
                    if dep_graph is not None and abs_path in dep_graph
                    else []
                )
                imports = (
                    [_rel(n, root_dir) for n in list(dep_graph.successors(abs_path))[:12]]
                    if dep_graph is not None and abs_path in dep_graph
                    else []
                )
                memories = [
                    {
                        "id": m.record.id,
                        "type": m.record.memory_type,
                        "title": m.record.title,
                        "content": m.record.content,
                    }
                    for m in self.memory.for_context(files=[rel_file], symbols=[], query=rel_file, limit=5)
                ]
                return {
                    "target_type": "file",
                    "file": rel_file,
                    "language": ast.language,
                    "line_count": ast.line_count,
                    "symbols": [
                        {
                            "name": s.name,
                            "kind": s.kind.value if hasattr(s.kind, "value") else str(s.kind),
                            "lines": [s.start_line, s.end_line],
                            "signature": s.signature,
                        }
                        for s in ast.symbols
                    ],
                    "imported_by": imported_by,
                    "imports": imports,
                    "memories": memories,
                }

        # 3. Fallback to hybrid search explanation
        return {
            "target_type": "search_fallback",
            "target": target,
            "matches": self.retrieval.hybrid_search(query=target, limit=5).get("results", []),
        }

    def tool_context(self, args: dict[str, Any]) -> dict[str, Any]:
        task = str(args.get("task", "")).strip()
        if not task:
            raise ValueError("'task' is required")
        task_type = str(args.get("task_type", "feature"))
        token_budget = int(args.get("token_budget", 8000))
        focus_files = list(args.get("focus_files") or [])
        focus_symbols = list(args.get("focus_symbols") or [])
        pkg = self.compiler.compile(
            ContextCompileRequest(
                task=task,
                task_type=task_type,  # type: ignore[arg-type]
                token_budget=max(500, min(token_budget, 64000)),
                focus_files=focus_files,
                focus_symbols=focus_symbols,
            )
        )
        return pkg.model_dump()

    def tool_impact(self, args: dict[str, Any]) -> dict[str, Any]:
        target = str(args.get("target", "")).strip()
        if not target:
            raise ValueError("'target' (symbol or file path) is required")
        change_type = str(args.get("change_type", "breaking"))

        # Run retrieval-grounded ripple explanation (Phase 6)
        grounded = self.retrieval.explain_ripple(
            target_id=target,
            change_type=change_type,
            use_llm=False,
        )

        # Also attempt RippleSimulatorEngine when target resolves to a file/symbol
        simulation: Optional[dict[str, Any]] = None
        try:
            sim_engine = RippleSimulatorEngine(scanner=self.scanner)
            target_type = "file" if ("/" in target or "." in target) else "symbol"
            sim_report = sim_engine.simulate(
                target_id=target,
                target_type=target_type,
                change_type=change_type,
            )
            simulation = sim_report.model_dump()
        except Exception:
            simulation = None

        return {
            "target": target,
            "change_type": change_type,
            "grounded_explanation": grounded,
            "ripple_simulation": simulation,
        }

    def tool_history(self, args: dict[str, Any]) -> dict[str, Any]:
        query = str(args.get("query", "") or "")
        target = args.get("target")
        category = args.get("category")
        limit = int(args.get("limit", 10))

        files_hint = [str(target)] if target and ("/" in str(target) or "." in str(target)) else []
        syms_hint = [str(target)] if target and not files_hint else []
        mem_hits = self.memory.search(
            query=query or (str(target) if target else ""),
            memory_type=category,  # type: ignore[arg-type]
            files=files_hint,
            symbols=syms_hint,
            limit=max(1, min(limit, 30)),
        )

        archaeology_data: Optional[dict[str, Any]] = None
        if target:
            try:
                arch_engine = ArchaeologyEngine(scanner=self.scanner)
                arch_res = arch_engine.investigate(str(target))
                archaeology_data = arch_res.model_dump()
            except Exception:
                archaeology_data = None

        return {
            "query": query,
            "target": target,
            "memory_stats": self.memory.stats(),
            "memories": [
                {
                    "score": h.score,
                    "match_reason": h.match_reason,
                    **h.record.model_dump(),
                }
                for h in mem_hits
            ],
            "archaeology": archaeology_data,
        }

    def tool_remember(self, args: dict[str, Any]) -> dict[str, Any]:
        title = str(args.get("title", "")).strip()
        content = str(args.get("content", "")).strip()
        if not title or not content:
            raise ValueError("'title' and 'content' are required")
        rec = self.memory.add(
            MemoryCreateRequest(
                memory_type=str(args.get("memory_type", "decision")),  # type: ignore[arg-type]
                title=title,
                content=content,
                rationale=args.get("rationale"),
                alternatives=list(args.get("alternatives") or []),
                tradeoffs=list(args.get("tradeoffs") or []),
                root_cause=args.get("root_cause"),
                fix_summary=args.get("fix_summary"),
                linked_files=list(args.get("linked_files") or []),
                linked_symbols=list(args.get("linked_symbols") or []),
                tags=list(args.get("tags") or []),
                source="agent",
            )
        )
        return {"saved": True, "memory": rec.model_dump()}

    def tool_review(self, args: dict[str, Any]) -> dict[str, Any]:
        analysts = args.get("analysts")
        scope_files = list(args.get("scope_files") or [])
        record_to_memory = bool(args.get("record_to_memory", False))
        report = self.analysts.run(
            AnalystsRunRequest(
                analysts=analysts,
                scope_files=scope_files,
                record_to_memory=record_to_memory,
            )
        )
        return report.model_dump()

    # ----------------------------------------------------------- resource impls

    def resource_architecture_overview(self) -> str:
        root_dir = self.scanner.root_dir
        file_asts = self.scanner.file_asts or {}
        graph_store = self.scanner.graph_store
        style = "Modular"
        try:
            det = ArchitectureDetector(
                graph_store=graph_store,
                fact_store=getattr(self.scanner, "fact_store", None),
                file_asts=file_asts,
                root_dir=root_dir,
            ).analyze()
            style = str(getattr(det, "primary_style", "Modular"))
        except Exception:
            pass
        payload = {
            "repo_root": root_dir,
            "architecture_style": style,
            "total_files": len(file_asts),
            "total_symbols": len(getattr(self.scanner.search_engine, "symbols", [])),
            "languages": sorted({ast.language for ast in file_asts.values()}),
            "dependency_cycles": len(getattr(graph_store, "cycles", []) or []),
            "modules": [
                {"name": m.name, "files": len(getattr(m, "file_paths", []))}
                for m in (getattr(graph_store, "modules", {}) or {}).values()
            ],
        }
        return json.dumps(payload, indent=2)

    def resource_memory_all(self) -> str:
        return json.dumps(
            {
                "stats": self.memory.stats(),
                "memories": [r.model_dump() for r in self.memory.list_all()],
            },
            indent=2,
        )

    def resource_index_status(self) -> str:
        return json.dumps(self.retrieval.index_status(), indent=2)

    # ------------------------------------------------------------ server build

    def build_server(self) -> MCPServer:
        server = MCPServer()

        server.register_tool(
            name="nous.search",
            description=(
                "Search the codebase using Nous's 3-signal Hybrid Fusion Engine (BM25 + Graph + HNSW) "
                "or Structured Code Query DSL (func:, lang:, calls:, called_by:, path:, kind:, imports:)."
            ),
            input_schema={
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Natural-language or structured DSL query"},
                    "method": {"type": "string", "enum": ["rrf", "linear", "lexical"], "default": "rrf"},
                    "limit": {"type": "integer", "minimum": 1, "maximum": 50, "default": 10},
                    "context_file": {"type": "string", "description": "Optional anchor relative file path"},
                    "context_symbol": {"type": "string", "description": "Optional anchor symbol ID/name"},
                },
                "required": ["query"],
            },
            handler=self.tool_search,
        )

        server.register_tool(
            name="nous.explain",
            description=(
                "Explain any function, class, file, or module including its signature, callers, "
                "callees, dependencies, complexity, risks, and stored repository memories."
            ),
            input_schema={
                "type": "object",
                "properties": {
                    "target": {"type": "string", "description": "Symbol name or relative file path"},
                    "include_code": {"type": "boolean", "default": True},
                },
                "required": ["target"],
            },
            handler=self.tool_explain,
        )

        server.register_tool(
            name="nous.context",
            description=(
                "Compile a token-budgeted, architecture-aware context package tailored to a coding task "
                "(feature, bugfix, refactor, migration, debug, security) with exact token-savings metrics."
            ),
            input_schema={
                "type": "object",
                "properties": {
                    "task": {"type": "string", "description": "What the developer or AI agent wants to accomplish"},
                    "task_type": {
                        "type": "string",
                        "enum": ["feature", "bugfix", "refactor", "migration", "debug", "security"],
                        "default": "feature",
                    },
                    "token_budget": {"type": "integer", "minimum": 500, "maximum": 64000, "default": 8000},
                    "focus_files": {"type": "array", "items": {"type": "string"}},
                    "focus_symbols": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["task"],
            },
            handler=self.tool_context,
        )

        server.register_tool(
            name="nous.impact",
            description=(
                "Predict downstream blast radius, affected callers/importers, contract risks, and "
                "grounded citations before modifying a symbol or file."
            ),
            input_schema={
                "type": "object",
                "properties": {
                    "target": {"type": "string", "description": "Symbol name or relative file path"},
                    "change_type": {
                        "type": "string",
                        "enum": ["breaking", "behavioral", "additive"],
                        "default": "breaking",
                    },
                },
                "required": ["target"],
            },
            handler=self.tool_impact,
        )

        server.register_tool(
            name="nous.history",
            description=(
                "Retrieve long-term architectural decisions, bug memories, git archaeology, and "
                "hotspot history to answer 'Why does this code exist?'."
            ),
            input_schema={
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Optional topic or decision query"},
                    "target": {"type": "string", "description": "Optional symbol or relative file path"},
                    "category": {
                        "type": "string",
                        "enum": ["architecture", "decision", "bug", "development"],
                    },
                    "limit": {"type": "integer", "minimum": 1, "maximum": 30, "default": 10},
                },
            },
            handler=self.tool_history,
        )

        server.register_tool(
            name="nous.remember",
            description=(
                "Persist a new durable architecture invariant, ADR decision, bug root-cause, or "
                "development note into Nous's Repository Memory System."
            ),
            input_schema={
                "type": "object",
                "properties": {
                    "memory_type": {
                        "type": "string",
                        "enum": ["architecture", "decision", "bug", "development"],
                        "default": "decision",
                    },
                    "title": {"type": "string"},
                    "content": {"type": "string"},
                    "rationale": {"type": "string"},
                    "linked_files": {"type": "array", "items": {"type": "string"}},
                    "linked_symbols": {"type": "array", "items": {"type": "string"}},
                    "tags": {"type": "array", "items": {"type": "string"}},
                },
                "required": ["title", "content"],
            },
            handler=self.tool_remember,
        )

        server.register_tool(
            name="nous.review",
            description=(
                "Run Nous's 5 Autonomous Software Analysts (Architecture, Security, Performance, "
                "Refactoring, Testing) to produce a PASS/WARN/BLOCK ship-readiness verdict."
            ),
            input_schema={
                "type": "object",
                "properties": {
                    "analysts": {
                        "type": "array",
                        "items": {
                            "type": "string",
                            "enum": ["architecture", "security", "performance", "refactoring", "testing"],
                        },
                    },
                    "scope_files": {"type": "array", "items": {"type": "string"}},
                    "record_to_memory": {"type": "boolean", "default": False},
                },
            },
            handler=self.tool_review,
        )

        server.register_resource(
            uri="nous://architecture/overview",
            name="Repository Architecture Overview",
            description="High-level architectural style, modules, language mix, and cycle count.",
            mime_type="application/json",
            handler=self.resource_architecture_overview,
        )
        server.register_resource(
            uri="nous://memory/all",
            name="Repository Memory Vault",
            description="All persisted Architecture, Decision, Bug, and Development memories.",
            mime_type="application/json",
            handler=self.resource_memory_all,
        )
        server.register_resource(
            uri="nous://index/status",
            name="Retrieval Index Telemetry",
            description="Persistent inverted index and HNSW semantic index status.",
            mime_type="application/json",
            handler=self.resource_index_status,
        )

        return server
