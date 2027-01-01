"""Phase 11: Unified Autonomous Software Analysts Hub.

Coordinates Nous's 5 specialist static analysis engines:
  1. Architecture Analyst (rules, cycles, architectural style)
  2. Security Analyst (SAST vulnerabilities + source-to-sink data flow)
  3. Performance Analyst (N+1 queries, blocking async I/O, nested loops)
  4. Refactoring Analyst (refactoring smells, code clones, dead code)
  5. Testing Analyst (high-risk untested symbols + stubs)
"""

from __future__ import annotations

import hashlib
import logging
import os
import time
from typing import Any, Optional

from app.analysts.models import (
    AnalystFinding,
    AnalystName,
    AnalystsHubReport,
    AnalystsRunRequest,
    AnalystVerdict,
    SeverityLevel,
    ShipVerdict,
)
from app.analysis.architecture_detector import ArchitectureDetector
from app.analysis.clone_detector import CodeCloneDetector
from app.analysis.data_flow import DataFlowAnalyzer
from app.analysis.dead_code_detector import DeadCodeDetector
from app.analysis.performance_analyzer import PerformanceAnalyzer
from app.analysis.refactoring_advisor import RefactoringAdvisor
from app.analysis.rules_engine import ArchitectureRulesEngine
from app.analysis.security_scanner import SecurityScanner
from app.analysis.test_advisor import TestAdvisor
from app.memory.models import MemoryRecord
from app.memory.store import RepositoryMemoryStore

logger = logging.getLogger(__name__)

ANALYST_CATALOG: list[dict[str, str]] = [
    {
        "id": "architecture",
        "name": "Architecture Analyst",
        "focus": "Circular dependencies, architectural boundary rules, modularity, and style drift.",
    },
    {
        "id": "security",
        "name": "Security Analyst",
        "focus": "Hardcoded secrets, SQL/command injection, unsafe execution, and source-to-sink taint paths.",
    },
    {
        "id": "performance",
        "name": "Performance Analyst",
        "focus": "N+1 database/API queries, blocking async I/O, nested loops, and heavy operations.",
    },
    {
        "id": "refactoring",
        "name": "Refactoring Analyst",
        "focus": "God classes, high complexity, AST structural clones, and dead/orphaned symbols.",
    },
    {
        "id": "testing",
        "name": "Testing Analyst",
        "focus": "High-risk untested functions with high caller fan-in and test stub recommendations.",
    },
]

_SEV_RANK: dict[str, int] = {"critical": 0, "high": 1, "medium": 2, "low": 3}


def _norm_sev(val: Optional[str]) -> SeverityLevel:
    v = (val or "medium").strip().lower()
    if v in ("critical", "blocker", "error"):
        return "critical"
    if v in ("high", "warning"):
        return "high"
    if v in ("low", "info", "moderate"):
        return "low"
    return "medium"


def _score_to_grade(score: int) -> str:
    if score >= 90:
        return "A"
    if score >= 80:
        return "B"
    if score >= 70:
        return "C"
    if score >= 60:
        return "D"
    return "F"


def _strip_rel_prefix(path: str) -> str:
    p = path.strip().replace("\\", "/")
    while p.startswith("./"):
        p = p[2:]
    if p == "." or p.strip("/") == "":
        return ""
    return p


def _norm_path(path: Optional[str], repo_root: str) -> Optional[str]:
    if not path:
        return None
    p = path.strip().replace("\\", "/")
    if not p:
        return None
    if os.path.isabs(p):
        try:
            p = os.path.relpath(p, repo_root).replace("\\", "/")
        except ValueError:
            return p
    return _strip_rel_prefix(p)


def _strip_parens(symbol_name: Optional[str]) -> Optional[str]:
    if not symbol_name:
        return None
    s = symbol_name.strip()
    while s.endswith("()"):
        s = s[:-2].rstrip()
    return s or None


def _in_scope(rel_path: Optional[str], scope_set: set[str]) -> bool:
    if not scope_set:
        return True
    if not rel_path:
        return False
    rp = rel_path.lower()
    return any(sf and (sf == rp or rp.endswith("/" + sf)) for sf in scope_set)


def _compute_verdict(findings: list[AnalystFinding]) -> tuple[int, str, ShipVerdict, int, int]:
    crit = sum(1 for f in findings if f.severity == "critical")
    high = sum(1 for f in findings if f.severity == "high")
    med = sum(1 for f in findings if f.severity == "medium")
    low = sum(1 for f in findings if f.severity == "low")
    penalty = crit * 22 + high * 10 + med * 4 + low * 1
    score = max(0, min(100, 100 - penalty))
    grade = _score_to_grade(score)
    if crit > 0:
        status: ShipVerdict = "BLOCK"
    elif high > 0:
        status = "WARN"
    else:
        status = "PASS"
    return score, grade, status, crit, high


def _apply_degraded(
    score: int,
    grade: str,
    status: ShipVerdict,
    summary: str,
    errors: list[str],
) -> tuple[int, str, ShipVerdict, str, bool]:
    if not errors:
        return score, grade, status, summary, False
    score = min(score, 89)
    grade = _score_to_grade(score)
    if status == "PASS":
        status = "WARN"
    summary = f"{summary} [DEGRADED: {len(errors)} engine(s) failed: {'; '.join(errors)}]"
    return score, grade, status, summary, True


class AutonomousAnalystsHub:
    """Runs and coordinates Nous's 5 specialized software analysts."""

    def __init__(
        self,
        scanner: Any,
        memory_store: Optional[RepositoryMemoryStore] = None,
    ) -> None:
        self.scanner = scanner
        self.base_dir = getattr(
            scanner,
            "base_dir",
            getattr(scanner.search_engine, "root_dir", scanner.root_dir),
        )
        self.memory_store = memory_store or RepositoryMemoryStore(self.base_dir)

    def _run_architecture(self, scope_set: set[str]) -> AnalystVerdict:
        t0 = time.perf_counter()
        findings: list[AnalystFinding] = []
        errors: list[str] = []
        root_dir = self.base_dir
        graph_store = self.scanner.graph_store

        # 1. Circular dependency cycles
        for idx, cycle in enumerate(getattr(graph_store, "cycles", []) or []):
            rel_cycle = [_norm_path(p, root_dir) or p for p in cycle if p]
            if not rel_cycle:
                continue
            if scope_set and not any(_in_scope(p, scope_set) for p in rel_cycle):
                continue
            findings.append(
                AnalystFinding(
                    id=f"arch_cycle_{idx}",
                    analyst="architecture",
                    severity="high" if len(rel_cycle) <= 3 else "critical",
                    title=f"Circular dependency ring ({len(rel_cycle)} files)",
                    description=f"Import cycle detected: {' -> '.join(rel_cycle + [rel_cycle[0]])}",
                    relative_path=rel_cycle[0],
                    remediation="Break the cycle by extracting shared abstractions or inverting one dependency.",
                    metadata={"cycle": rel_cycle},
                )
            )

        # 2. Boundary rules
        try:
            rules_report = ArchitectureRulesEngine(graph_store).evaluate_rules()
            for idx, viol in enumerate(getattr(rules_report, "violations", []) or []):
                src_rel = _norm_path(getattr(viol, "source_file", None), root_dir)
                if not _in_scope(src_rel, scope_set):
                    continue
                findings.append(
                    AnalystFinding(
                        id=f"arch_rule_{idx}",
                        analyst="architecture",
                        severity=_norm_sev(getattr(viol, "severity", "high")),
                        title=getattr(viol, "rule_name", "Architecture Boundary Violation"),
                        description=getattr(viol, "explanation", getattr(viol, "message", str(viol))),
                        relative_path=src_rel,
                        remediation="Route cross-layer calls through an approved service/interface boundary.",
                    )
                )
        except Exception as exc:
            logger.warning("[AnalystsHub] ArchitectureRulesEngine failed: %s", exc)
            errors.append(f"ArchitectureRulesEngine: {exc}")

        style_summary = ""
        try:
            style_rep = ArchitectureDetector(
                graph_store=graph_store,
                fact_store=getattr(self.scanner, "fact_store", None),
                file_asts=self.scanner.file_asts,
                root_dir=root_dir,
            ).analyze()
            raw_style = getattr(style_rep, "primary_style", "Modular")
            style_val = raw_style.value if hasattr(raw_style, "value") else str(raw_style)
            style_summary = f" Detected style: {style_val}."
        except Exception as exc:
            logger.warning("[AnalystsHub] ArchitectureDetector failed: %s", exc)
            errors.append(f"ArchitectureDetector: {exc}")

        score, grade, status, crit, high = _compute_verdict(findings)
        summary = (
            f"Found {len(findings)} architectural issues ({crit} critical, {high} high).{style_summary}"
            if findings
            else (
                f"Architecture check incomplete due to engine errors.{style_summary}"
                if errors
                else f"Architecture boundaries are clean with zero cycles or rule violations.{style_summary}"
            )
        )
        score, grade, status, summary, degraded = _apply_degraded(score, grade, status, summary, errors)
        return AnalystVerdict(
            analyst="architecture",
            display_name="Architecture Analyst",
            score=score,
            grade=grade,
            status=status,
            findings_count=len(findings),
            critical_count=crit,
            high_count=high,
            summary=summary,
            findings=findings,
            elapsed_ms=round((time.perf_counter() - t0) * 1000.0, 2),
            degraded=degraded,
            errors=errors,
        )

    def _run_security(self, scope_set: set[str]) -> AnalystVerdict:
        t0 = time.perf_counter()
        findings: list[AnalystFinding] = []
        errors: list[str] = []
        root_dir = self.base_dir
        effective_scope = set(scope_set)
        if getattr(self.scanner, "is_single_file", False) and not effective_scope:
            sf_rel = _norm_path(self.scanner.root_dir, root_dir)
            if sf_rel:
                effective_scope = {sf_rel.lower()}

        try:
            sec_report = SecurityScanner(root_dir).scan()
            for vuln in sec_report.vulnerabilities:
                rel = _norm_path(vuln.relative_path, root_dir)
                if not _in_scope(rel, effective_scope):
                    continue
                findings.append(
                    AnalystFinding(
                        id=vuln.id,
                        analyst="security",
                        severity=_norm_sev(vuln.severity),
                        title=vuln.title,
                        description=f"{vuln.category} ({vuln.cwe or 'SAST'}): `{vuln.matched_snippet[:120]}`",
                        relative_path=rel,
                        line_number=vuln.line_number,
                        remediation=vuln.remediation,
                        metadata={"cwe": vuln.cwe, "category": vuln.category},
                    )
                )
        except Exception as exc:
            logger.warning("[AnalystsHub] SecurityScanner failed: %s", exc)
            errors.append(f"SecurityScanner: {exc}")

        try:
            df_report = DataFlowAnalyzer(
                self.scanner.graph_store,
                getattr(self.scanner, "fact_store", None),
            ).analyze()
            for idx, chain in enumerate(getattr(df_report, "chains", []) or []):
                if not getattr(chain, "is_tainted_sink", False):
                    continue
                rel = _norm_path(getattr(chain, "entry_file", None), root_dir)
                if effective_scope and not _in_scope(rel, effective_scope):
                    continue
                entry_pt = getattr(chain, "entry_point", "input")
                sink = getattr(chain, "terminal_sink", "sink")
                cat = getattr(chain, "flow_category", "Taint Flow")
                findings.append(
                    AnalystFinding(
                        id=f"sec_taint_{idx}",
                        analyst="security",
                        severity="high",
                        title=f"Tainted Data Flow ({cat}): {entry_pt} -> {sink}",
                        description=(
                            f"Untrusted input at `{entry_pt}` flows across {getattr(chain, 'total_steps', 0)} "
                            f"step(s) into sensitive sink `{sink}`."
                        ),
                        relative_path=rel,
                        remediation="Validate and sanitize untrusted inputs before passing to sensitive sinks.",
                    )
                )
        except Exception as exc:
            logger.warning("[AnalystsHub] DataFlowAnalyzer failed: %s", exc)
            errors.append(f"DataFlowAnalyzer: {exc}")

        score, grade, status, crit, high = _compute_verdict(findings)
        summary = (
            f"Identified {len(findings)} security/taint findings ({crit} critical, {high} high)."
            if findings
            else (
                "Security scan incomplete due to engine errors."
                if errors
                else "No hardcoded secrets, injection risks, or unsafe taint chains detected."
            )
        )
        score, grade, status, summary, degraded = _apply_degraded(score, grade, status, summary, errors)
        return AnalystVerdict(
            analyst="security",
            display_name="Security Analyst",
            score=score,
            grade=grade,
            status=status,
            findings_count=len(findings),
            critical_count=crit,
            high_count=high,
            summary=summary,
            findings=findings,
            elapsed_ms=round((time.perf_counter() - t0) * 1000.0, 2),
            degraded=degraded,
            errors=errors,
        )

    def _run_performance(self, scope_set: set[str]) -> AnalystVerdict:
        t0 = time.perf_counter()
        findings: list[AnalystFinding] = []
        errors: list[str] = []
        root_dir = self.base_dir
        effective_scope = set(scope_set)
        if getattr(self.scanner, "is_single_file", False) and not effective_scope:
            sf_rel = _norm_path(self.scanner.root_dir, root_dir)
            if sf_rel:
                effective_scope = {sf_rel.lower()}

        try:
            perf_report = PerformanceAnalyzer(root_dir, self.scanner.file_asts).analyze()
            for issue in perf_report.issues:
                rel = _norm_path(issue.relative_path, root_dir)
                if not _in_scope(rel, effective_scope):
                    continue
                findings.append(
                    AnalystFinding(
                        id=issue.id,
                        analyst="performance",
                        severity=_norm_sev(issue.severity),
                        title=issue.title,
                        description=issue.explanation,
                        relative_path=rel,
                        line_number=issue.line_number,
                        remediation=issue.optimization_tip,
                        metadata={"issue_type": issue.issue_type},
                    )
                )
        except Exception as exc:
            logger.warning("[AnalystsHub] PerformanceAnalyzer failed: %s", exc)
            errors.append(f"PerformanceAnalyzer: {exc}")

        score, grade, status, crit, high = _compute_verdict(findings)
        summary = (
            f"Detected {len(findings)} performance hotspots ({high} high)."
            if findings
            else (
                "Performance scan incomplete due to engine errors."
                if errors
                else "No N+1 queries, blocking async I/O, or nested-loop bottlenecks detected."
            )
        )
        score, grade, status, summary, degraded = _apply_degraded(score, grade, status, summary, errors)
        return AnalystVerdict(
            analyst="performance",
            display_name="Performance Analyst",
            score=score,
            grade=grade,
            status=status,
            findings_count=len(findings),
            critical_count=crit,
            high_count=high,
            summary=summary,
            findings=findings,
            elapsed_ms=round((time.perf_counter() - t0) * 1000.0, 2),
            degraded=degraded,
            errors=errors,
        )

    def _run_refactoring(self, scope_set: set[str]) -> AnalystVerdict:
        t0 = time.perf_counter()
        findings: list[AnalystFinding] = []
        errors: list[str] = []
        root_dir = self.base_dir

        try:
            ref_report = RefactoringAdvisor(self.scanner).analyze()
            added_ref = 0
            for rec in ref_report.recommendations:
                rel = _norm_path(rec.relative_path, root_dir)
                if not _in_scope(rel, scope_set):
                    continue
                findings.append(
                    AnalystFinding(
                        id=rec.id,
                        analyst="refactoring",
                        severity=_norm_sev(rec.priority),
                        title=rec.title,
                        description=rec.description,
                        relative_path=rel,
                        line_number=rec.line_number,
                        symbol_name=_strip_parens(rec.target_symbol_or_file),
                        remediation=rec.suggested_transformation,
                        metadata={"effort_hours": rec.estimated_effort_hours},
                    )
                )
                added_ref += 1
                if added_ref >= 15:
                    break
        except Exception as exc:
            logger.warning("[AnalystsHub] RefactoringAdvisor failed: %s", exc)
            errors.append(f"RefactoringAdvisor: {exc}")

        try:
            clone_report = CodeCloneDetector(self.scanner.graph_store).detect_clones()
            clone_groups = getattr(clone_report, "clone_groups", None)
            if clone_groups is None and isinstance(clone_report, list):
                clone_groups = clone_report
            added_clones = 0
            for idx, group in enumerate(clone_groups or []):
                instances = getattr(group, "instances", []) or []
                first_rel = _norm_path(instances[0].file_path, root_dir) if instances else None
                if scope_set and not any(_in_scope(_norm_path(i.file_path, root_dir), scope_set) for i in instances):
                    continue
                dup_lines = getattr(group, "duplicated_lines", getattr(group, "line_count", 0))
                findings.append(
                    AnalystFinding(
                        id=f"ref_clone_{idx}",
                        analyst="refactoring",
                        severity="medium",
                        title=f"Structural Code Clone ({len(instances)} occurrences)",
                        description=f"Duplicated AST block (~{dup_lines} lines) across {len(instances)} locations.",
                        relative_path=first_rel,
                        remediation="Extract duplicated logic into a shared helper function or module.",
                    )
                )
                added_clones += 1
                if added_clones >= 8:
                    break
        except Exception as exc:
            logger.warning("[AnalystsHub] CodeCloneDetector failed: %s", exc)
            errors.append(f"CodeCloneDetector: {exc}")

        try:
            dead_report = DeadCodeDetector(
                self.scanner.graph_store,
                getattr(self.scanner, "fact_store", None),
            ).analyze()
            dead_items = getattr(dead_report, "items", None) or getattr(dead_report, "dead_symbols", []) or []
            added_dead = 0
            for idx, item in enumerate(dead_items):
                rel = _norm_path(getattr(item, "relative_path", getattr(item, "file_path", None)), root_dir)
                if not _in_scope(rel, scope_set):
                    continue
                sym_name = getattr(item, "name", getattr(item, "symbol_name", "symbol"))
                findings.append(
                    AnalystFinding(
                        id=f"ref_dead_{idx}",
                        analyst="refactoring",
                        severity="low",
                        title=f"Dead / Unreferenced Symbol: {sym_name}",
                        description=getattr(
                            item,
                            "reason",
                            f"`{sym_name}` has zero incoming references in the symbol call graph.",
                        ),
                        relative_path=rel,
                        line_number=getattr(item, "line_number", getattr(item, "start_line", None)),
                        symbol_name=_strip_parens(sym_name),
                        remediation=getattr(
                            item,
                            "suggested_remediation",
                            "Remove unused symbol or expose it explicitly if it is a public entrypoint.",
                        ),
                    )
                )
                added_dead += 1
                if added_dead >= 10:
                    break
        except Exception as exc:
            logger.warning("[AnalystsHub] DeadCodeDetector failed: %s", exc)
            errors.append(f"DeadCodeDetector: {exc}")

        score, grade, status, crit, high = _compute_verdict(findings)
        summary = (
            f"Found {len(findings)} maintainability/refactoring items ({crit} critical, {high} high)."
            if findings
            else (
                "Refactoring scan incomplete due to engine errors."
                if errors
                else "Maintainability is clean — no major code smells, clones, or dead code detected."
            )
        )
        score, grade, status, summary, degraded = _apply_degraded(score, grade, status, summary, errors)
        return AnalystVerdict(
            analyst="refactoring",
            display_name="Refactoring Analyst",
            score=score,
            grade=grade,
            status=status,
            findings_count=len(findings),
            critical_count=crit,
            high_count=high,
            summary=summary,
            findings=findings,
            elapsed_ms=round((time.perf_counter() - t0) * 1000.0, 2),
            degraded=degraded,
            errors=errors,
        )

    def _run_testing(self, scope_set: set[str]) -> AnalystVerdict:
        t0 = time.perf_counter()
        findings: list[AnalystFinding] = []
        errors: list[str] = []
        root_dir = self.base_dir

        try:
            test_report = TestAdvisor(self.scanner).analyze()
            added_tests = 0
            for cand in test_report.untested_candidates:
                rel = _norm_path(cand.relative_path, root_dir)
                if not _in_scope(rel, scope_set):
                    continue
                sev: SeverityLevel = (
                    "high"
                    if cand.risk_tier.lower() == "critical"
                    else "medium" if cand.risk_tier.lower() == "high" else "low"
                )
                clean_sym = _strip_parens(cand.symbol_name) or cand.symbol_name
                findings.append(
                    AnalystFinding(
                        id=cand.id,
                        analyst="testing",
                        severity=sev,
                        title=f"Untested {cand.risk_tier}-Risk Symbol: {clean_sym}",
                        description=(
                            f"{cand.reason_for_testing} (complexity={cand.cyclomatic_complexity}, "
                            f"callers={cand.in_degree_callers_count})"
                        ),
                        relative_path=rel,
                        line_number=cand.line_number,
                        symbol_name=clean_sym,
                        remediation=f"Add {cand.recommended_framework} unit tests covering `{clean_sym}`.",
                        metadata={
                            "framework": cand.recommended_framework,
                            "risk_score": cand.risk_score,
                        },
                    )
                )
                added_tests += 1
                if added_tests >= 12:
                    break
        except Exception as exc:
            logger.warning("[AnalystsHub] TestAdvisor failed: %s", exc)
            errors.append(f"TestAdvisor: {exc}")

        score, grade, status, crit, high = _compute_verdict(findings)
        summary = (
            f"Flagged {len(findings)} untested risk candidates ({high} high-priority)."
            if findings
            else (
                "Testing analysis incomplete due to engine errors."
                if errors
                else "All critical/high-fan-in symbols have adequate test coverage signals."
            )
        )
        score, grade, status, summary, degraded = _apply_degraded(score, grade, status, summary, errors)
        return AnalystVerdict(
            analyst="testing",
            display_name="Testing Analyst",
            score=score,
            grade=grade,
            status=status,
            findings_count=len(findings),
            critical_count=crit,
            high_count=high,
            summary=summary,
            findings=findings,
            elapsed_ms=round((time.perf_counter() - t0) * 1000.0, 2),
            degraded=degraded,
            errors=errors,
        )

    def run(self, request: Optional[AnalystsRunRequest] = None) -> AnalystsHubReport:
        t0 = time.perf_counter()
        req = request or AnalystsRunRequest()
        selected: list[AnalystName] = list(
            dict.fromkeys(
                req.analysts
                or [
                    "architecture",
                    "security",
                    "performance",
                    "refactoring",
                    "testing",
                ]
            )
        )
        scope_clean = [cleaned for f in req.scope_files if f.strip() and (cleaned := _strip_rel_prefix(f))]
        scope_set = {f.lower() for f in scope_clean}

        runners = {
            "architecture": self._run_architecture,
            "security": self._run_security,
            "performance": self._run_performance,
            "refactoring": self._run_refactoring,
            "testing": self._run_testing,
        }

        verdicts: list[AnalystVerdict] = []
        all_findings: list[AnalystFinding] = []
        for name in selected:
            verdict = runners[name](scope_set)
            verdicts.append(verdict)
            all_findings.extend(verdict.findings)

        all_findings.sort(key=lambda f: (_SEV_RANK.get(f.severity, 9), f.analyst, f.title))
        crit_total = sum(v.critical_count for v in verdicts)
        high_total = sum(v.high_count for v in verdicts)
        overall_score = (
            round(sum(v.score for v in verdicts) / len(verdicts)) if verdicts else 100
        )
        overall_grade = _score_to_grade(overall_score)
        if any(v.status == "BLOCK" for v in verdicts):
            ship_verdict: ShipVerdict = "BLOCK"
        elif any(v.status == "WARN" for v in verdicts):
            ship_verdict = "WARN"
        else:
            ship_verdict = "PASS"

        top_blockers = [f for f in all_findings if f.severity in ("critical", "high")][:10]

        memories_recorded = 0
        if req.record_to_memory and top_blockers:
            for finding in top_blockers[:5]:
                fp = "analyst_" + hashlib.sha256(
                    f"{finding.analyst}|{finding.title}|{finding.relative_path}".encode("utf-8")
                ).hexdigest()[:20]
                clean_sym = _strip_parens(finding.symbol_name)
                _, added = self.memory_store.add_if_absent(
                    MemoryRecord(
                        memory_type="architecture" if finding.analyst == "architecture" else "development",
                        title=f"[{finding.analyst.upper()}] {finding.title}",
                        content=finding.description,
                        rationale=finding.remediation or "Recorded by Nous Autonomous Analysts Hub.",
                        linked_files=[finding.relative_path] if finding.relative_path else [],
                        linked_symbols=[clean_sym] if clean_sym else [],
                        tags=["analyst", finding.analyst, finding.severity],
                        source="agent",
                        confidence=0.9,
                        fingerprint=fp,
                    )
                )
                if added:
                    memories_recorded += 1

        return AnalystsHubReport(
            scope_mode="scoped" if scope_clean else "full_repo",
            scope_files=scope_clean,
            overall_score=overall_score,
            overall_grade=overall_grade,
            ship_verdict=ship_verdict,
            total_findings=len(all_findings),
            critical_count=crit_total,
            high_count=high_total,
            analysts=verdicts,
            top_blockers=top_blockers,
            memories_recorded=memories_recorded,
            elapsed_ms=round((time.perf_counter() - t0) * 1000.0, 2),
        )
