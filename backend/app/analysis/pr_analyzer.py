import os
import subprocess
from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field


class ChangedFile(BaseModel):
    file_path: str
    relative_path: str
    change_type: str  # 'modified', 'added', 'deleted'
    additions: int
    deletions: int
    complexity_delta: float


class ImpactedCaller(BaseModel):
    caller_name: str
    caller_file: str
    relative_path: str
    line_number: int


class ImpactedRoute(BaseModel):
    http_method: str
    route_path: str
    handler_name: str
    file_path: str


class SuggestedReviewer(BaseModel):
    name: str
    email: str
    commit_count_on_touched_files: int
    ownership_percentage: float
    rationale: str


class PRImpactReport(BaseModel):
    pr_title: str
    base_branch: str
    head_branch: str
    total_files_changed: int
    total_additions: int
    total_deletions: int
    estimated_blast_radius_score: float  # 0.0 to 100.0
    risk_level: str  # 'Low', 'Moderate', 'High', 'Critical'
    changed_files: List[ChangedFile] = Field(default_factory=list)
    impacted_callers: List[ImpactedCaller] = Field(default_factory=list)
    impacted_routes: List[ImpactedRoute] = Field(default_factory=list)
    suggested_reviewers: List[SuggestedReviewer] = Field(default_factory=list)
    safety_checklist: List[str] = Field(default_factory=list)
    github_markdown_review: str = ""


class PRImpactAnalyzer:
    """
    PR & Code Change Blast Radius Analyzer:
    Analyzes git working tree diffs or simulated pull request changes to calculate:
    - Blast radius score (0-100) & risk tier
    - Affected downstream callers & API routes
    - Complexity & line count delta
    - Git blame/ownership based reviewer recommendations.
    """

    def __init__(self, scanner: Any):
        self.scanner = scanner

    @staticmethod
    def _validate_git_ref(ref: str) -> Optional[str]:
        import re
        if not ref or ref.startswith("-") or len(ref) > 256:
            return None
        if not re.fullmatch(r"[A-Za-z0-9._/~^@{}:\-]+", ref) or ".." in ref and "..." not in ref and not re.fullmatch(r"[A-Za-z0-9._/~^@{}:\-]+\.\.[A-Za-z0-9._/~^@{}:\-]+", ref):
            return None
        if ref.endswith(".lock") or "@{" in ref and not ref.endswith("}"):
            return None
        return ref

    def analyze(self, diff_target: str = "HEAD~1") -> PRImpactReport:
        root_dir = self.scanner.root_dir if self.scanner else ""
        git_cwd = getattr(self.scanner, "base_dir", None) or (
            os.path.dirname(root_dir) if root_dir and os.path.isfile(root_dir) else root_dir
        )
        file_asts = self.scanner.file_asts if self.scanner else {}

        changed_files: List[ChangedFile] = []
        total_adds = 0
        total_dels = 0

        safe_target = self._validate_git_ref(diff_target)
        if not safe_target:
            lines = []
        else:
            try:
                cmd = ["git", "diff", "--numstat", "--end-of-options", safe_target]
                res = subprocess.run(
                    cmd,
                    cwd=git_cwd,
                    capture_output=True,
                    text=True,
                    check=False,
                    encoding="utf-8",
                    errors="replace",
                    timeout=10,
                )
                lines = res.stdout.strip().splitlines() if res.returncode == 0 else []
            except Exception:
                lines = []

        for line in lines:
            parts = line.split("\t")
            if len(parts) >= 3:
                adds = int(parts[0]) if parts[0].isdigit() else 0
                dels = int(parts[1]) if parts[1].isdigit() else 0
                f_rel = parts[2].replace("\\", "/")
                total_adds += adds
                total_dels += dels

                full_path = os.path.join(root_dir, f_rel)
                changed_files.append(
                    ChangedFile(
                        file_path=full_path,
                        relative_path=f_rel,
                        change_type="modified",
                        additions=adds,
                        deletions=dels,
                        complexity_delta=round((adds - dels) * 0.05, 1),
                    )
                )

        # Track Downstream Impacted Callers & Routes
        impacted_callers: List[ImpactedCaller] = []
        impacted_routes: List[ImpactedRoute] = []

        changed_rel_paths = {cf.relative_path.lower() for cf in changed_files}

        seen_callers = set()
        if self.scanner and self.scanner.graph_store and self.scanner.graph_store.call_builder:
            for u, v, data in self.scanner.graph_store.call_graph.edges(data=True):
                u_sym = self.scanner.graph_store.call_builder.symbols_by_id.get(u)
                v_sym = self.scanner.graph_store.call_builder.symbols_by_id.get(v)
                if u_sym and v_sym:
                    v_rel = (
                        file_asts[v_sym.file_path].relative_path.replace("\\", "/").lower()
                        if v_sym.file_path in file_asts
                        else ""
                    )
                    u_rel_lower = (
                        file_asts[u_sym.file_path].relative_path.replace("\\", "/").lower()
                        if u_sym.file_path in file_asts
                        else ""
                    )
                    if v_rel in changed_rel_paths and u_rel_lower not in changed_rel_paths and u not in seen_callers:
                        seen_callers.add(u)
                        u_rel = (
                            file_asts[u_sym.file_path].relative_path.replace("\\", "/")
                            if u_sym.file_path in file_asts
                            else u_sym.file_path
                        )
                        impacted_callers.append(
                            ImpactedCaller(
                                caller_name=f"{u_sym.name}()",
                                caller_file=u_sym.file_path,
                                relative_path=u_rel,
                                line_number=u_sym.start_line,
                            )
                        )

        # Track Affected Routes
        if self.scanner and self.scanner.fact_store:
            routes = getattr(self.scanner.fact_store, "routes", None)
            if routes is None:
                routes = getattr(self.scanner.fact_store, "route_handlers", [])
            for r in routes:
                r_rel = (
                    file_asts[r.file_path].relative_path.replace("\\", "/").lower()
                    if r.file_path in file_asts
                    else ""
                )
                if r_rel in changed_rel_paths or any(
                    ic.caller_file == r.file_path for ic in impacted_callers
                ):
                    impacted_routes.append(
                        ImpactedRoute(
                            http_method=r.http_method,
                            route_path=r.route_path,
                            handler_name=r.handler_name,
                            file_path=r.file_path,
                        )
                    )

        # Calculate Blast Radius (0-100)
        if not changed_files:
            blast_score = 0.0
        else:
            blast_score = (
                len(changed_files) * 6.0
                + len(impacted_callers) * 8.0
                + len(impacted_routes) * 12.0
                + min(20.0, total_adds * 0.1)
            )
            blast_score = round(min(100.0, max(5.0, blast_score)), 1)

        risk = "Low"
        if blast_score >= 70:
            risk = "Critical"
        elif blast_score >= 45:
            risk = "High"
        elif blast_score >= 25:
            risk = "Moderate"

        # Suggested Reviewers derived from real git history on touched files
        suggested_reviewers: List[SuggestedReviewer] = []
        author_commits: Dict[tuple, int] = {}
        head_branch = "HEAD"
        if git_cwd and os.path.isdir(git_cwd):
            try:
                b_res = subprocess.run(
                    ["git", "rev-parse", "--abbrev-ref", "HEAD"],
                    cwd=git_cwd,
                    capture_output=True,
                    text=True,
                    errors="replace",
                    check=False,
                    timeout=5,
                )
                if b_res.returncode == 0 and b_res.stdout.strip():
                    head_branch = b_res.stdout.strip()
            except Exception:
                pass
            if changed_files:
                touched_paths = [cf.relative_path for cf in changed_files[:40]]
                try:
                    l_res = subprocess.run(
                        ["git", "log", "--format=%an%x1f%ae", "-n", "200", "--", *touched_paths],
                        cwd=git_cwd,
                        capture_output=True,
                        text=True,
                        errors="replace",
                        check=False,
                        timeout=10,
                    )
                    if l_res.returncode == 0 and l_res.stdout.strip():
                        for line in l_res.stdout.splitlines():
                            parts = line.split("\x1f", 1)
                            if len(parts) == 2 and parts[0].strip():
                                key = (parts[0].strip(), parts[1].strip())
                                author_commits[key] = author_commits.get(key, 0) + 1
                except Exception:
                    pass
        total_author_commits = sum(author_commits.values())
        for (a_name, a_email), count in sorted(author_commits.items(), key=lambda item: (-item[1], item[0][0]))[:3]:
            pct = round((count / total_author_commits) * 100.0, 1) if total_author_commits else 0.0
            suggested_reviewers.append(
                SuggestedReviewer(
                    name=a_name,
                    email=a_email,
                    commit_count_on_touched_files=count,
                    ownership_percentage=pct,
                    rationale=f"Authored {count} of {total_author_commits} recent commits ({pct}%) on the touched files.",
                )
            )

        safety_checklist = (
            [
                f"Verify all {len(impacted_callers)} downstream caller call-sites pass unit testing.",
                f"Run integration contract tests on {len(impacted_routes)} affected API endpoints.",
                "Confirm no circular dependencies were introduced by modified imports.",
                "Verify backwards compatibility on modified function signatures.",
            ]
            if changed_files
            else ["No changed files detected against the selected diff target."]
        )

        # Synthesize GitHub Markdown Review Comment (Codemap feature)
        github_md = self._compose_github_markdown(
            risk_level=risk,
            blast_score=blast_score,
            changed_files=changed_files,
            impacted_callers=impacted_callers,
            impacted_routes=impacted_routes,
            safety_checklist=safety_checklist,
            suggested_reviewers=suggested_reviewers,
        )

        return PRImpactReport(
            pr_title=f"Diff: {diff_target} ({len(changed_files)} file{'s' if len(changed_files) != 1 else ''} changed)",
            base_branch=diff_target,
            head_branch=head_branch,
            total_files_changed=len(changed_files),
            total_additions=total_adds,
            total_deletions=total_dels,
            estimated_blast_radius_score=blast_score,
            risk_level=risk,
            changed_files=changed_files,
            impacted_callers=impacted_callers[:12],
            impacted_routes=impacted_routes[:8],
            suggested_reviewers=suggested_reviewers,
            safety_checklist=safety_checklist,
            github_markdown_review=github_md,
        )

    def _compose_github_markdown(
        self,
        risk_level: str,
        blast_score: float,
        changed_files: List[ChangedFile],
        impacted_callers: List[ImpactedCaller],
        impacted_routes: List[ImpactedRoute],
        safety_checklist: List[str],
        suggested_reviewers: List[SuggestedReviewer],
    ) -> str:
        badge = "🚨 **CRITICAL RISK**" if risk_level == "Critical" else (
            "⚠️ **HIGH RISK**" if risk_level == "High" else (
                "⚡ **MODERATE RISK**" if risk_level in ("Moderate", "Medium") else "✅ **LOW RISK**"
            )
        )
        lines = [
            "## 🛡️ Nous Architectural PR Review Guard",
            f"\n**Assessment Status:** {badge} (Blast Radius: **`{blast_score}%`**)",
            "\n### 📊 Change Summary",
            f"- **Files Modified:** `{len(changed_files)}`",
            f"- **Downstream Callers Impacted:** `{len(impacted_callers)}`",
            f"- **API Routes Touched:** `{len(impacted_routes)}`",
            "\n### 🎯 Downstream Impacted Components",
        ]
        if impacted_callers:
            lines.append("| Component / Caller | Source File | Line |")
            lines.append("|---|---|---|")
            for c in impacted_callers[:6]:
                lines.append(f"| `{c.caller_name}` | `{c.relative_path}` | `L{c.line_number}` |")
        else:
            lines.append("*No direct downstream callers impacted.*")

        if impacted_routes:
            lines.append("\n### 🌐 Affected API Endpoints")
            for r in impacted_routes[:5]:
                lines.append(f"- `{r.http_method}` **`{r.route_path}`** (`{r.handler_name}` in `{r.file_path}`)")

        lines.append("\n### 📋 Architectural Safety Checklist")
        for item in safety_checklist:
            lines.append(f"- [ ] {item}")

        if suggested_reviewers:
            lines.append(f"\n**Recommended Reviewers:** {', '.join(f'@{r.name}' for r in suggested_reviewers)}")

        lines.append("\n---\n*Automated architectural risk assessment powered by Nous Static Analysis Engine.*")
        return "\n".join(lines)

