"""Phase 9: Task-Aware, Token-Budgeted Context Compiler Engine.

Compiles an architecture-grounded, token-budgeted context package for AI coding
agents instead of forcing agents to read an entire repository.
"""

from __future__ import annotations

import logging
import math
import os
import re
import time
from typing import Any, Optional

from app.analysis.architecture_detector import ArchitectureDetector
from app.analysis.security_scanner import SecurityScanner
from app.analysis.test_advisor import TestAdvisor
from app.context_compiler.models import (
    CompiledContextPackage,
    CompiledSection,
    ContextCompileRequest,
    TaskType,
    TokenBudgetReport,
)
from app.memory.store import RepositoryMemoryStore
from app.retrieval.service import RetrievalService

logger = logging.getLogger(__name__)

# Section budget weights per task type (sum == 1.0)
TASK_BUDGET_PROFILES: dict[TaskType, dict[str, float]] = {
    "feature": {
        "architecture": 0.12,
        "primary_chunks": 0.46,
        "dependencies": 0.18,
        "memories": 0.10,
        "risks": 0.09,
        "tests": 0.05,
    },
    "bugfix": {
        "architecture": 0.08,
        "primary_chunks": 0.46,
        "dependencies": 0.20,
        "memories": 0.12,
        "risks": 0.09,
        "tests": 0.05,
    },
    "refactor": {
        "architecture": 0.12,
        "primary_chunks": 0.38,
        "dependencies": 0.24,
        "memories": 0.10,
        "risks": 0.11,
        "tests": 0.05,
    },
    "migration": {
        "architecture": 0.14,
        "primary_chunks": 0.36,
        "dependencies": 0.24,
        "memories": 0.12,
        "risks": 0.10,
        "tests": 0.04,
    },
    "debug": {
        "architecture": 0.08,
        "primary_chunks": 0.48,
        "dependencies": 0.20,
        "memories": 0.12,
        "risks": 0.07,
        "tests": 0.05,
    },
    "security": {
        "architecture": 0.08,
        "primary_chunks": 0.38,
        "dependencies": 0.16,
        "memories": 0.10,
        "risks": 0.24,
        "tests": 0.04,
    },
}

TASK_TYPE_DESCRIPTIONS: dict[TaskType, str] = {
    "feature": "Prioritizes target module architecture, primary AST chunks, and integration entry points.",
    "bugfix": "Prioritizes call-chain execution paths, past bug memories, and regression test hooks.",
    "refactor": "Prioritizes 1-2 hop callers/callees, blast-radius coupling risks, and boundary invariants.",
    "migration": "Prioritizes architectural boundaries, upstream/downstream contracts, and ADR history.",
    "debug": "Prioritizes dense primary code bodies, call trace chains, and legacy/bug history.",
    "security": "Prioritizes SAST findings, sensitive sinks/boundaries, and security-relevant AST chunks.",
}


def estimate_tokens(text: str) -> int:
    """Fast deterministic token estimator (~4 chars/token, BPE-calibrated for code)."""
    if not text:
        return 0
    return max(1, math.ceil(len(text) / 4))


def _norm_rel(path: str) -> str:
    p = path.strip().replace("\\", "/")
    while p.startswith("./"):
        p = p[2:]
    if p == "." or p.strip("/") == "":
        return ""
    return p


def _code_fence(code: str) -> str:
    runs = re.findall(r"`+", code or "")
    max_run = max((len(r) for r in runs), default=0)
    return "`" * max(3, max_run + 1)


def _trim_to_token_budget(text: str, max_tokens: int) -> str:
    if max_tokens <= 0:
        return ""
    if estimate_tokens(text) <= max_tokens:
        return text
    suffix = "\n... [truncated to fit budget]"
    max_chars = max(0, max_tokens * 4 - len(suffix))
    if max_chars <= 0:
        return text[: max_tokens * 4]
    trimmed = text[:max_chars].rstrip()
    return trimmed + suffix


class ContextCompiler:
    """Compiles a minimal, high-signal, token-budgeted context package."""

    def __init__(
        self,
        scanner: Any,
        memory_store: Optional[RepositoryMemoryStore] = None,
        retrieval_service: Optional[RetrievalService] = None,
    ) -> None:
        self.scanner = scanner
        self.base_dir = getattr(
            scanner,
            "base_dir",
            getattr(scanner.search_engine, "root_dir", scanner.root_dir),
        )
        self.memory_store = memory_store or RepositoryMemoryStore(self.base_dir)
        self._owns_retrieval = retrieval_service is None
        self._retrieval = retrieval_service or RetrievalService(scanner)

    def close(self) -> None:
        if self._owns_retrieval:
            self._retrieval.close()

    def _compute_raw_repo_tokens(self) -> tuple[int, int]:
        file_asts = getattr(self.scanner, "file_asts", {}) or {}
        total_chars = 0
        for ast in file_asts.values():
            total_chars += len(getattr(ast, "raw_content", "") or "")
        return max(1, math.ceil(total_chars / 4)) if total_chars else 0, len(file_asts)

    def _rel_path(self, path: str) -> str:
        repo_root = self.base_dir
        if os.path.isabs(path):
            try:
                return os.path.relpath(path, repo_root).replace("\\", "/")
            except ValueError:
                return path.replace("\\", "/")
        return path.replace("\\", "/")

    def compile(self, request: ContextCompileRequest) -> CompiledContextPackage:
        t0 = time.perf_counter()
        raw_tokens, raw_files = self._compute_raw_repo_tokens()
        profile = TASK_BUDGET_PROFILES[request.task_type]

        # Reserve small overhead for top-level markdown header; clamp long task text
        # so sections still retain usable budget at small token_budget values.
        max_task_tokens = max(20, int(request.token_budget * 0.2))
        task_display = _trim_to_token_budget(request.task, max_task_tokens)
        header_md = (
            f"# Nous Compiled Context Package\n"
            f"- **Task**: {task_display}\n"
            f"- **Task Type**: `{request.task_type}`\n"
            f"- **Token Budget**: `{request.token_budget}` tokens\n"
        )
        header_tokens = estimate_tokens(header_md)
        usable_budget = max(60, request.token_budget - header_tokens - 25)
        budgets = {k: max(1, int(usable_budget * w)) for k, w in profile.items()}

        # ------------------------------------------------------------------
        # 1. Retrieve Primary Ranked AST Chunks via 3-signal Hybrid Fusion
        # ------------------------------------------------------------------
        norm_focus_files = [nf for ff in request.focus_files if ff and (nf := _norm_rel(ff))]
        context_file = norm_focus_files[0] if norm_focus_files else None
        context_symbol = next((s.strip() for s in request.focus_symbols if s and s.strip()), None)
        fusion_res = self._retrieval.hybrid_search(
            query=request.task,
            method=request.fusion_method,
            limit=20,
            context_file=context_file,
            context_symbol=context_symbol,
        )
        raw_hits = fusion_res.get("results", [])

        # Fetch full AST chunk contents from DocStore when available so we pack
        # real AST-boundary definitions instead of 5-line snippets.
        reader = self.scanner.search_engine.reader
        primary_items: list[dict[str, Any]] = []
        primary_md_parts: list[str] = ["## Primary Relevant AST Symbols\n"]
        primary_used = estimate_tokens(primary_md_parts[0])
        relevant_files_set: list[str] = []
        important_symbols: list[dict[str, Any]] = []
        seen_files: set[str] = set()
        anchor_symbol_ids: list[str] = []

        # Ensure explicitly focused files appear first
        for nf in norm_focus_files:
            if nf not in seen_files:
                seen_files.add(nf)
                relevant_files_set.append(nf)

        for hit in raw_hits:
            rel = _norm_rel(hit.get("relative_path") or "")
            sym_name = hit.get("symbol_name") or os.path.basename(rel)
            sym_kind = hit.get("symbol_kind") or "block"
            start_line = hit.get("start_line", 1)
            end_line = hit.get("end_line", start_line)
            doc_id = hit.get("doc_id")
            full_code = hit.get("snippet", "")
            if reader is not None and not reader.is_closed and isinstance(doc_id, int):
                try:
                    doc = reader.get_document(doc_id)
                    if doc and doc.get("content"):
                        full_code = doc["content"]
                except Exception as exc:
                    logger.warning("[ContextCompiler] Failed reading doc_id=%s: %s", doc_id, exc)

            code_body = full_code.strip()
            fence = _code_fence(code_body)
            block = (
                f"### `{sym_name}` ({sym_kind}) — `{rel}:{start_line}-{end_line}`\n"
                f"_Why ranked_: {hit.get('explanation', 'hybrid retrieval')} (score={hit.get('final_score')})\n"
                f"{fence}\n{code_body}\n{fence}\n"
            )
            block_tokens = estimate_tokens(block)
            if primary_used + block_tokens > budgets["primary_chunks"]:
                # If we haven't packed anything yet, trim the top chunk to fit within budget.
                if not primary_items:
                    rem = max(0, budgets["primary_chunks"] - primary_used)
                    if rem <= 0:
                        break
                    block = _trim_to_token_budget(block, rem)
                    block_tokens = estimate_tokens(block)
                else:
                    # Try compact signature fallback if room remains
                    compact_block = (
                        f"- `{sym_name}` ({sym_kind}) @ `{rel}:{start_line}-{end_line}` — "
                        f"{hit.get('context_header', '')}\n"
                    )
                    ct = estimate_tokens(compact_block)
                    if primary_used + ct <= budgets["primary_chunks"]:
                        primary_md_parts.append(compact_block)
                        primary_used += ct
                        if rel and rel not in seen_files:
                            seen_files.add(rel)
                            relevant_files_set.append(rel)
                        important_symbols.append(
                            {
                                "symbol_name": sym_name,
                                "symbol_kind": sym_kind,
                                "relative_path": rel,
                                "start_line": start_line,
                                "end_line": end_line,
                                "score": hit.get("final_score", 0.0),
                                "mode": "signature_stub",
                            }
                        )
                    continue

            primary_md_parts.append(block)
            primary_used += block_tokens
            if rel and rel not in seen_files:
                seen_files.add(rel)
                relevant_files_set.append(rel)
            if hit.get("symbol_id"):
                anchor_symbol_ids.append(hit["symbol_id"])
            item_info = {
                "symbol_name": sym_name,
                "symbol_kind": sym_kind,
                "relative_path": rel,
                "start_line": start_line,
                "end_line": end_line,
                "score": hit.get("final_score", 0.0),
                "explanation": hit.get("explanation", ""),
                "mode": "full_ast_chunk",
            }
            primary_items.append(item_info)
            important_symbols.append(item_info)

        sec_primary = CompiledSection(
            name="primary_chunks",
            title="Primary Relevant AST Symbols",
            allocated_budget=budgets["primary_chunks"],
            used_tokens=primary_used,
            item_count=len(primary_items),
            content_markdown="\n".join(primary_md_parts),
            items=primary_items,
        )

        # ------------------------------------------------------------------
        # 2. Architecture Brief Section
        # ------------------------------------------------------------------
        arch_lines = ["## Architecture Overview\n"]
        arch_items: list[dict[str, Any]] = []
        graph_store = getattr(self.scanner, "graph_store", None)
        try:
            detector = ArchitectureDetector(
                graph_store=graph_store,
                fact_store=getattr(self.scanner, "fact_store", None),
                file_asts=self.scanner.file_asts,
                root_dir=self.base_dir,
            )
            arch_report = detector.analyze()
            raw_style = getattr(arch_report, "primary_style", "Modular")
            style_name = raw_style.value if hasattr(raw_style, "value") else str(raw_style)
            confidence = float(getattr(arch_report, "primary_confidence", 0.0) or 0.0)
            arch_lines.append(f"- **Detected Style**: {style_name} (confidence {confidence:.0%})")
            arch_items.append({"primary_style": style_name, "confidence": confidence})
        except Exception as exc:
            logger.warning("[ContextCompiler] ArchitectureDetector failed: %s", exc)
            arch_lines.append(f"- **Detected Style**: Polyglot Modular Codebase _(degraded: {exc})_")

        langs = sorted({ast.language for ast in (self.scanner.file_asts or {}).values()})
        arch_lines.append(
            f"- **Corpus**: {raw_files} files ({raw_tokens:,} raw tokens), languages: {', '.join(langs) or 'unknown'}"
        )
        if graph_store is not None and getattr(graph_store, "modules", None):
            top_mods = list(graph_store.modules.values())[:6]
            mod_names = [f"`{m.name}` ({len(getattr(m, 'file_paths', []))} files)" for m in top_mods]
            arch_lines.append(f"- **Key Modules**: {', '.join(mod_names)}")
            arch_items.append({"modules": [m.name for m in top_mods]})

        arch_md = _trim_to_token_budget("\n".join(arch_lines), budgets["architecture"])
        sec_arch = CompiledSection(
            name="architecture",
            title="Architecture Overview",
            allocated_budget=budgets["architecture"],
            used_tokens=estimate_tokens(arch_md),
            item_count=len(arch_items),
            content_markdown=arch_md,
            items=arch_items,
        )

        # ------------------------------------------------------------------
        # 3. 1-2 Hop Dependency & Call Chain (Signature Compression)
        # ------------------------------------------------------------------
        dep_lines = ["## Dependency & Call Chain (Signature Compressed)\n"]
        dep_used = estimate_tokens(dep_lines[0])
        dep_chain: list[dict[str, Any]] = []
        seen_dep_edges: set[tuple[str, str, str]] = set()

        if graph_store is not None:
            call_graph = getattr(graph_store, "call_graph", None)
            dep_graph = getattr(graph_store, "dep_graph", None)
            sym_lookup = {s.id: s for s in getattr(self.scanner.search_engine, "symbols", [])}

            if call_graph is not None:
                for sid in anchor_symbol_ids[:8]:
                    if sid not in call_graph:
                        continue
                    src_sym = sym_lookup.get(sid)
                    src_label = src_sym.name if src_sym else sid
                    # Upstream callers
                    for caller_id in list(call_graph.predecessors(sid))[:5]:
                        c_sym = sym_lookup.get(caller_id)
                        c_label = c_sym.name if c_sym else str(caller_id)
                        c_sig = (c_sym.signature if c_sym and c_sym.signature else c_label)
                        c_file = self._rel_path(c_sym.file_path) if c_sym else ""
                        key = (c_label, "calls", src_label)
                        if key in seen_dep_edges:
                            continue
                        seen_dep_edges.add(key)
                        line = f"- **Caller** `{c_sig}` (`{c_file}`) -> `{src_label}`"
                        lt = estimate_tokens(line)
                        if dep_used + lt > budgets["dependencies"]:
                            break
                        dep_lines.append(line)
                        dep_used += lt
                        dep_chain.append(
                            {"from": c_label, "relation": "calls", "to": src_label, "file": c_file, "signature": c_sig}
                        )
                    # Downstream callees
                    for callee_id in list(call_graph.successors(sid))[:5]:
                        t_sym = sym_lookup.get(callee_id)
                        t_label = t_sym.name if t_sym else str(callee_id)
                        t_sig = (t_sym.signature if t_sym and t_sym.signature else t_label)
                        t_file = self._rel_path(t_sym.file_path) if t_sym else ""
                        key = (src_label, "calls", t_label)
                        if key in seen_dep_edges:
                            continue
                        seen_dep_edges.add(key)
                        line = f"- **Callee** `{src_label}` -> `{t_sig}` (`{t_file}`)"
                        lt = estimate_tokens(line)
                        if dep_used + lt > budgets["dependencies"]:
                            break
                        dep_lines.append(line)
                        dep_used += lt
                        dep_chain.append(
                            {"from": src_label, "relation": "calls", "to": t_label, "file": t_file, "signature": t_sig}
                        )

            # File-level import chain for relevant files
            if dep_graph is not None:
                rel_to_abs = {
                    self._rel_path(p): p for p in (self.scanner.file_asts or {}).keys()
                }
                for rf in relevant_files_set[:6]:
                    abs_p = rel_to_abs.get(rf)
                    if not abs_p or abs_p not in dep_graph:
                        continue
                    importers = [self._rel_path(n) for n in list(dep_graph.predecessors(abs_p))[:4]]
                    imports = [self._rel_path(n) for n in list(dep_graph.successors(abs_p))[:4]]
                    if importers or imports:
                        line = f"- **File `{rf}`**: imported_by={importers or ['none']} | imports={imports or ['none']}"
                        lt = estimate_tokens(line)
                        if dep_used + lt <= budgets["dependencies"]:
                            dep_lines.append(line)
                            dep_used += lt
                            dep_chain.append(
                                {"file": rf, "relation": "file_deps", "imported_by": importers, "imports": imports}
                            )

        if len(dep_lines) == 1:
            dep_lines.append("- No cross-module call or import edges detected for selected symbols.")
        dep_md = _trim_to_token_budget("\n".join(dep_lines), budgets["dependencies"])
        sec_deps = CompiledSection(
            name="dependencies",
            title="Dependency & Call Chain",
            allocated_budget=budgets["dependencies"],
            used_tokens=estimate_tokens(dep_md),
            item_count=len(dep_chain),
            content_markdown=dep_md,
            items=dep_chain,
        )

        # ------------------------------------------------------------------
        # 4. Historical Decisions & Repository Memories (Phase 8)
        # ------------------------------------------------------------------
        mem_hits = self.memory_store.for_context(
            files=relevant_files_set,
            symbols=[s["symbol_name"] for s in important_symbols if s.get("symbol_name")],
            query=request.task,
            limit=8,
        )
        mem_lines = ["## Historical Decisions & Repository Memory\n"]
        mem_used = estimate_tokens(mem_lines[0])
        mem_items: list[dict[str, Any]] = []
        for hit in mem_hits:
            rec = hit.record
            rationale_str = f" _Rationale_: {rec.rationale}" if rec.rationale else ""
            line = f"- **[{rec.memory_type.upper()}] {rec.title}**: {rec.content}{rationale_str}"
            lt = estimate_tokens(line)
            if mem_used + lt > budgets["memories"]:
                break
            mem_lines.append(line)
            mem_used += lt
            mem_items.append(
                {
                    "id": rec.id,
                    "memory_type": rec.memory_type,
                    "title": rec.title,
                    "content": rec.content,
                    "rationale": rec.rationale,
                    "score": hit.score,
                    "match_reason": hit.match_reason,
                }
            )
        if not mem_items:
            mem_lines.append("- No stored repository memories matched this scope yet.")
        mem_md = _trim_to_token_budget("\n".join(mem_lines), budgets["memories"])
        sec_mem = CompiledSection(
            name="memories",
            title="Historical Decisions & Repository Memory",
            allocated_budget=budgets["memories"],
            used_tokens=estimate_tokens(mem_md),
            item_count=len(mem_items),
            content_markdown=mem_md,
            items=mem_items,
        )

        # ------------------------------------------------------------------
        # 5. Risk, Blast-Radius & Security Guardrails
        # ------------------------------------------------------------------
        risk_lines = ["## Risks, Blast Radius & Security Guardrails\n"]
        risk_used = estimate_tokens(risk_lines[0])
        risk_items: list[dict[str, Any]] = []

        # Cycles touching relevant files (filter before cap)
        if graph_store is not None:
            added_cycles = 0
            for cycle in getattr(graph_store, "cycles", []) or []:
                rel_cycle = [self._rel_path(p) for p in cycle]
                if any(f in relevant_files_set for f in rel_cycle) or request.task_type in ("refactor", "migration"):
                    line = f"- **[CYCLE]** Circular dependency ring: `{' -> '.join(rel_cycle)}`"
                    lt = estimate_tokens(line)
                    if risk_used + lt <= budgets["risks"]:
                        risk_lines.append(line)
                        risk_used += lt
                        risk_items.append({"category": "cycle", "severity": "high", "files": rel_cycle, "summary": line})
                        added_cycles += 1
                        if added_cycles >= 5:
                            break

        # SAST security issues touching relevant files (or all critical/high on security task)
        try:
            sec_scanner = SecurityScanner(self.base_dir)
            sec_report = sec_scanner.scan()
            for vuln in sec_report.vulnerabilities:
                v_rel = vuln.relative_path.replace("\\", "/")
                if (
                    v_rel in relevant_files_set
                    or (request.task_type == "security" and vuln.severity in ("critical", "high"))
                ):
                    line = (
                        f"- **[{vuln.severity.upper()} SAST]** `{v_rel}:{vuln.line_number}` — "
                        f"{vuln.title} ({vuln.cwe or vuln.category}): {vuln.remediation}"
                    )
                    lt = estimate_tokens(line)
                    if risk_used + lt > budgets["risks"]:
                        break
                    risk_lines.append(line)
                    risk_used += lt
                    risk_items.append(
                        {
                            "category": vuln.category,
                            "severity": vuln.severity,
                            "file": v_rel,
                            "line": vuln.line_number,
                            "title": vuln.title,
                            "cwe": vuln.cwe,
                        }
                    )
        except Exception as exc:
            logger.warning("[ContextCompiler] SecurityScanner failed: %s", exc)
            risk_lines.append(f"- **[DEGRADED]** SecurityScanner failed to complete: {exc}")
            risk_items.append({"category": "degraded", "severity": "warning", "title": f"SecurityScanner failed: {exc}"})

        if not risk_items:
            risk_lines.append("- No critical SAST findings or circular dependency blockers in target scope.")
        risk_md = _trim_to_token_budget("\n".join(risk_lines), budgets["risks"])
        sec_risks = CompiledSection(
            name="risks",
            title="Risks, Blast Radius & Security Guardrails",
            allocated_budget=budgets["risks"],
            used_tokens=estimate_tokens(risk_md),
            item_count=len(risk_items),
            content_markdown=risk_md,
            items=risk_items,
        )

        # ------------------------------------------------------------------
        # 6. Recommended Verification Tests
        # ------------------------------------------------------------------
        test_lines = ["## Recommended Verification Tests\n"]
        test_used = estimate_tokens(test_lines[0])
        test_items: list[dict[str, Any]] = []
        tests_degraded = False
        try:
            advisor = TestAdvisor(self.scanner)
            t_report = advisor.analyze()
            for cand in t_report.untested_candidates:
                c_rel = _norm_rel(cand.relative_path)
                if c_rel in relevant_files_set or len(test_items) < 3:
                    line = (
                        f"- Add `{cand.recommended_framework}` test for `{cand.symbol_name}` "
                        f"(`{c_rel}:{cand.line_number}`, risk={cand.risk_tier}, callers={cand.in_degree_callers_count})"
                    )
                    lt = estimate_tokens(line)
                    if test_used + lt > budgets["tests"]:
                        break
                    test_lines.append(line)
                    test_used += lt
                    test_items.append(
                        {
                            "symbol_name": cand.symbol_name,
                            "relative_path": c_rel,
                            "risk_tier": cand.risk_tier,
                            "framework": cand.recommended_framework,
                        }
                    )
        except Exception as exc:
            tests_degraded = True
            logger.warning("[ContextCompiler] TestAdvisor failed: %s", exc)
            test_lines.append(f"- **[DEGRADED]** TestAdvisor failed to complete: {exc}")

        if not test_items and not tests_degraded:
            test_lines.append("- Run existing unit tests covering the modified modules.")
        test_md = _trim_to_token_budget("\n".join(test_lines), budgets["tests"])
        sec_tests = CompiledSection(
            name="tests",
            title="Recommended Verification Tests",
            allocated_budget=budgets["tests"],
            used_tokens=estimate_tokens(test_md),
            item_count=len(test_items),
            content_markdown=test_md,
            items=test_items,
        )

        sections = [sec_arch, sec_primary, sec_deps, sec_mem, sec_risks, sec_tests]
        compiled_markdown = header_md + "\n" + "\n\n".join(s.content_markdown for s in sections)

        # Enforce absolute hard cap <= request.token_budget while keeping section
        # markdown and used_tokens synchronized with compiled_markdown.
        if estimate_tokens(compiled_markdown) > request.token_budget:
            trim_order = ("tests", "architecture", "memories", "risks", "dependencies", "primary_chunks")
            by_name = {s.name: s for s in sections}
            for sname in trim_order:
                overflow = estimate_tokens(compiled_markdown) - request.token_budget
                if overflow <= 0:
                    break
                sec = by_name[sname]
                cur_tokens = estimate_tokens(sec.content_markdown)
                target_tokens = max(0, cur_tokens - overflow - 4)
                sec.content_markdown = _trim_to_token_budget(sec.content_markdown, target_tokens)
                sec.used_tokens = estimate_tokens(sec.content_markdown)
                compiled_markdown = header_md + "\n" + "\n\n".join(s.content_markdown for s in sections)
            if estimate_tokens(compiled_markdown) > request.token_budget:
                compiled_markdown = _trim_to_token_budget(compiled_markdown, request.token_budget)

        compiled_tokens = estimate_tokens(compiled_markdown)
        tokens_saved = max(0, raw_tokens - compiled_tokens)
        tokens_saved_pct = round((tokens_saved / raw_tokens) * 100.0, 2) if raw_tokens > 0 else 0.0
        compression_ratio = round(raw_tokens / max(compiled_tokens, 1), 2) if raw_tokens > 0 else 1.0

        elapsed_ms = round((time.perf_counter() - t0) * 1000.0, 2)

        return CompiledContextPackage(
            task=request.task,
            task_type=request.task_type,
            fusion_method=request.fusion_method,
            sections=sections,
            relevant_files=relevant_files_set,
            important_symbols=important_symbols,
            dependency_chain=dep_chain,
            memories=mem_items,
            risks=risk_items,
            recommended_tests=test_items,
            budget_report=TokenBudgetReport(
                raw_repo_tokens=raw_tokens,
                raw_repo_files=raw_files,
                compiled_tokens=compiled_tokens,
                token_budget=request.token_budget,
                tokens_saved=tokens_saved,
                tokens_saved_pct=tokens_saved_pct,
                compression_ratio=compression_ratio,
            ),
            compiled_markdown=compiled_markdown,
            elapsed_ms=elapsed_ms,
        )
