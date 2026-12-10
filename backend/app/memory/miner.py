"""Auto-miner for Development & Architecture Risk Memories (Phase 8).

Mines institutional knowledge directly from Nous's existing static analysis
engines without duplicating existing memories:
  1. ``GitChurnAnalyzer`` -> critical hotspots & high-churn/complex legacy files
  2. ``LegacyFlagDetector`` -> ``DO_NOT_REMOVE``, ``HACK``, ``FIXME``, ``WORKAROUND`` markers
  3. ``GraphStore.cycles`` -> known circular dependency rings
"""

from __future__ import annotations

import hashlib
import os
from typing import Any

from app.analysis.archaeology import LegacyFlagDetector
from app.memory.models import MemoryMineReport, MemoryRecord
from app.memory.store import RepositoryMemoryStore


def _make_fingerprint(*parts: str) -> str:
    h = hashlib.sha256("|".join(parts).encode("utf-8", errors="replace")).hexdigest()
    return f"mine_{h[:20]}"


class DevelopmentMemoryMiner:
    """Extracts durable development & risk memories from a scanned repository."""

    def __init__(self, scanner: Any, store: RepositoryMemoryStore) -> None:
        self.scanner = scanner
        self.store = store

    def mine(self, max_hotspots: int = 10, max_flags: int = 20) -> MemoryMineReport:
        added_ids: list[str] = []
        skipped = 0
        sources_scanned: dict[str, int] = {
            "git_hotspots": 0,
            "legacy_flags": 0,
            "dependency_cycles": 0,
        }

        def _try_add(record: MemoryRecord) -> None:
            nonlocal skipped
            if record.fingerprint and self.store.has_fingerprint(record.fingerprint):
                skipped += 1
                return
            saved = self.store.add(record)
            added_ids.append(saved.id)

        # 1. Mine Git churn hotspots (when git_analyzer is available)
        git_analyzer = getattr(self.scanner, "git_analyzer", None)
        if git_analyzer is not None:
            try:
                churn_report = git_analyzer.analyze()
                if getattr(churn_report, "is_git_repo", False):
                    risky_files = [
                        f
                        for f in churn_report.files
                        if f.quadrant in ("critical_hotspot", "complex_legacy", "frequent_churn")
                        and (f.total_commits >= 2 or f.complexity >= 10)
                    ]
                    risky_files.sort(key=lambda f: f.hotspot_score, reverse=True)
                    sources_scanned["git_hotspots"] = len(risky_files)
                    for metric in risky_files[:max_hotspots]:
                        rel = metric.relative_path.replace("\\", "/")
                        fp = _make_fingerprint("hotspot", rel, metric.quadrant)
                        rec = MemoryRecord(
                            memory_type="development",
                            title=f"High-Risk Hotspot: {rel}",
                            content=(
                                f"`{rel}` is classified as `{metric.quadrant}` with "
                                f"{metric.total_commits} commits, {metric.total_churn} lines churned, "
                                f"cyclomatic complexity {metric.complexity}, and hotspot score "
                                f"{metric.hotspot_score:.1f}."
                            ),
                            rationale=(
                                f"Primary author: {metric.top_author or 'unknown'} "
                                f"({metric.author_count} contributors). Exercise extra review and "
                                "regression testing when modifying this module."
                            ),
                            linked_files=[rel],
                            tags=["hotspot", metric.quadrant, "git-churn"],
                            source="auto_mined",
                            confidence=0.9,
                            fingerprint=fp,
                            metadata={
                                "commits": metric.total_commits,
                                "churn": metric.total_churn,
                                "complexity": metric.complexity,
                                "hotspot_score": metric.hotspot_score,
                            },
                        )
                        _try_add(rec)
            except Exception:
                pass

        # 2. Mine legacy safety flags (DO_NOT_REMOVE, HACK, FIXME, WORKAROUND)
        detector = LegacyFlagDetector()
        repo_root = getattr(
            self.scanner,
            "base_dir",
            getattr(self.scanner.search_engine, "root_dir", getattr(self.scanner, "root_dir", ".")),
        )
        file_asts = getattr(self.scanner, "file_asts", {}) or {}
        important_flag_types = {"DO_NOT_REMOVE", "HACK", "FIXME", "WORKAROUND", "DEPRECATED"}
        collected_flags = []
        for file_path in sorted(file_asts.keys()):
            if not os.path.isfile(file_path):
                continue
            for flag in detector.scan_file(file_path, repo_root=repo_root):
                if flag.flag_type in important_flag_types:
                    collected_flags.append(flag)

        severity_order = {"critical": 0, "high": 1, "medium": 2, "low": 3}
        collected_flags.sort(key=lambda fl: (severity_order.get(fl.severity, 9), fl.file, fl.line_number))
        sources_scanned["legacy_flags"] = len(collected_flags)

        for flag in collected_flags[:max_flags]:
            rel = flag.file.replace("\\", "/")
            fp = _make_fingerprint("legacy_flag", rel, flag.flag_type, flag.comment_text[:80])
            rec = MemoryRecord(
                memory_type="development",
                title=f"[{flag.flag_type}] {rel}:{flag.line_number}",
                content=flag.comment_text or flag.context,
                rationale=f"Detected `{flag.flag_type}` ({flag.severity} severity) safety marker at line {flag.line_number}.",
                linked_files=[rel],
                tags=["legacy-flag", flag.flag_type.lower(), flag.severity],
                source="auto_mined",
                confidence=0.95 if flag.severity in ("critical", "high") else 0.8,
                fingerprint=fp,
                metadata={"line_number": flag.line_number, "severity": flag.severity},
            )
            _try_add(rec)

        # 3. Mine architectural circular dependency cycles from GraphStore
        graph_store = getattr(self.scanner, "graph_store", None)
        cycles = getattr(graph_store, "cycles", []) if graph_store is not None else []
        sources_scanned["dependency_cycles"] = len(cycles)
        for cycle in cycles[:10]:
            rel_cycle = sorted(
                os.path.relpath(p, repo_root).replace("\\", "/") if os.path.isabs(p) else p.replace("\\", "/")
                for p in cycle
            )
            if not rel_cycle:
                continue
            fp = _make_fingerprint("dep_cycle", *rel_cycle)
            chain = " -> ".join(rel_cycle + [rel_cycle[0]])
            rec = MemoryRecord(
                memory_type="architecture",
                title=f"Circular Dependency Ring ({len(rel_cycle)} files)",
                content=f"Known circular import cycle detected across modules: {chain}.",
                rationale="Changes in any file within a dependency cycle propagate bidirectionally and complicate refactoring/testing.",
                linked_files=rel_cycle,
                tags=["cycle", "architecture-risk", "dependency"],
                source="auto_mined",
                confidence=1.0,
                fingerprint=fp,
                metadata={"cycle_length": len(rel_cycle)},
            )
            _try_add(rec)

        return MemoryMineReport(
            added_count=len(added_ids),
            skipped_existing=skipped,
            total_memories=self.store.count(),
            sources_scanned=sources_scanned,
            added_ids=added_ids,
        )
