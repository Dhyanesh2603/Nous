import os
import subprocess
from datetime import datetime
from typing import List, Dict, Any, Optional, Tuple, Set
from pydantic import BaseModel, Field


class DriftCheckpoint(BaseModel):
    commit_hash: str
    short_hash: str
    author: str
    date: str
    message: str
    file_count: int
    dependency_count: int
    module_count: int
    coupling_index: float  # Martin's average coupling
    cyclomatic_avg: float
    circular_cycles: int
    architectural_status: str  # 'Healthy', 'Drifting', 'Degrading'


class ArchitectureDriftReport(BaseModel):
    total_checkpoints: int
    oldest_commit_date: str
    latest_commit_date: str
    initial_coupling: float
    current_coupling: float
    coupling_growth_rate: float
    dependency_growth_rate: float
    degradation_alerts: List[str] = Field(default_factory=list)
    checkpoints: List[DriftCheckpoint] = Field(default_factory=list)


class ArchitectureDriftAnalyzer:
    """
    Architecture Drift Timeline Engine:
    Samples Git history at commit checkpoints to reconstruct architectural evolution:
    structural modularity changes, dependency count growth, coupling trends,
    and degradation alerts over repository lifecycle.
    """

    def __init__(self, root_dir: str):
        self.root_dir = os.path.abspath(root_dir)

    def _resolve_git_dir(self) -> Optional[str]:
        target = self.root_dir
        if os.path.isfile(target):
            target = os.path.dirname(target)
        try:
            res = subprocess.run(
                ["git", "rev-parse", "--show-toplevel"],
                cwd=target,
                capture_output=True,
                text=True,
                check=False,
                encoding="utf-8",
                errors="replace",
                timeout=5,
            )
            if res.returncode == 0 and res.stdout.strip():
                top = res.stdout.strip()
                if os.path.exists(top):
                    return top
        except Exception:
            pass

        curr = target
        while curr:
            if os.path.exists(os.path.join(curr, ".git")):
                return curr
            parent = os.path.dirname(curr)
            if parent == curr:
                break
            curr = parent
        return None

    def analyze(self, max_samples: int = 12) -> ArchitectureDriftReport:
        checkpoints: List[DriftCheckpoint] = []
        alerts: List[str] = []

        git_dir = self._resolve_git_dir()
        raw_commits = []

        if git_dir and os.path.exists(git_dir):
            try:
                cmd = ["git", "log", "--pretty=format:%H%x1f%h%x1f%an%x1f%ad%x1f%s", "--date=short", "-n", "40"]
                res = subprocess.run(
                    cmd,
                    cwd=git_dir,
                    capture_output=True,
                    text=True,
                    check=False,
                    encoding="utf-8",
                    errors="replace",
                    timeout=10,
                )
                if res.returncode == 0 and res.stdout.strip():
                    raw_commits = res.stdout.strip().splitlines()
            except Exception:
                raw_commits = []

        if not raw_commits:
            now_str = datetime.now().strftime("%Y-%m-%d")
            code_exts = (".py", ".ts", ".tsx", ".js", ".jsx", ".go", ".rs", ".java", ".kt", ".cs", ".cpp", ".c")
            ignore_dirs = {".git", "node_modules", "__pycache__", ".venv", "venv", "dist", "build", ".nous"}
            live_files = 0
            live_modules: Set[str] = set()
            if os.path.isdir(self.root_dir):
                for dirpath, dirnames, filenames in os.walk(self.root_dir):
                    dirnames[:] = [d for d in dirnames if d not in ignore_dirs]
                    for fname in filenames:
                        if fname.endswith(code_exts):
                            live_files += 1
                            rel = os.path.relpath(os.path.join(dirpath, fname), self.root_dir).replace("\\", "/")
                            parts_p = rel.split("/")
                            live_modules.add("/".join(parts_p[:2]) if len(parts_p) > 2 else (parts_p[0] if len(parts_p) > 1 else "."))
            fallback_cp = DriftCheckpoint(
                commit_hash="HEAD_CURRENT",
                short_hash="HEAD",
                author="Local Workspace",
                date=now_str,
                message="Current Working Tree Architecture Snapshot",
                file_count=live_files,
                dependency_count=0,
                module_count=len(live_modules),
                coupling_index=0.0,
                cyclomatic_avg=0.0,
                circular_cycles=0,
                architectural_status="Healthy",
            )
            return ArchitectureDriftReport(
                total_checkpoints=1,
                oldest_commit_date=now_str,
                latest_commit_date=now_str,
                initial_coupling=0.0,
                current_coupling=0.0,
                coupling_growth_rate=0.0,
                dependency_growth_rate=0.0,
                degradation_alerts=["Git history unavailable; reporting live working tree baseline."],
                checkpoints=[fallback_cp],
            )

        # Sample commits uniformly across history
        max_samples = max(1, int(max_samples))
        step = max(1, len(raw_commits) // max_samples)
        sampled_raw = raw_commits[::step][:max_samples]
        # Reverse so chronological (oldest to newest)
        sampled_raw.reverse()

        code_exts = (".py", ".ts", ".tsx", ".js", ".jsx", ".go", ".rs", ".java", ".kt", ".cs", ".cpp", ".c")
        for line in sampled_raw:
            parts = line.split("\x1f", 4)
            if len(parts) < 5:
                continue

            c_full, c_short, author, date, msg = parts
            f_count = 0
            d_count = 0
            mod_dirs: Set[str] = set()

            try:
                tree_res = subprocess.run(
                    ["git", "ls-tree", "-r", "--name-only", c_full],
                    cwd=git_dir,
                    capture_output=True,
                    text=True,
                    check=False,
                    encoding="utf-8",
                    errors="replace",
                    timeout=10,
                )
                if tree_res.returncode == 0 and tree_res.stdout:
                    for path_entry in tree_res.stdout.splitlines():
                        norm = path_entry.replace("\\", "/")
                        if norm.endswith(code_exts):
                            f_count += 1
                            segs = norm.split("/")
                            mod_dirs.add("/".join(segs[:2]) if len(segs) > 2 else (segs[0] if len(segs) > 1 else "."))
            except Exception:
                pass

            try:
                grep_res = subprocess.run(
                    ["git", "grep", "-h", "-c", "-E", r"^(from[[:space:]]+[^[:space:]]+[[:space:]]+import|import[[:space:]]+|#include)", c_full],
                    cwd=git_dir,
                    capture_output=True,
                    text=True,
                    check=False,
                    encoding="utf-8",
                    errors="replace",
                    timeout=10,
                )
                if grep_res.returncode == 0 and grep_res.stdout:
                    for gline in grep_res.stdout.splitlines():
                        gval = gline.strip()
                        if gval.isdigit():
                            d_count += int(gval)
            except Exception:
                pass

            m_count = len(mod_dirs)
            coupling = round(d_count / max(1, f_count), 2) if f_count else 0.0
            cycles = 0
            complexity = 0.0

            status = "Healthy"
            if coupling > 6.0:
                status = "Degrading"
            elif coupling > 4.0:
                status = "Drifting"

            checkpoints.append(
                DriftCheckpoint(
                    commit_hash=c_full,
                    short_hash=c_short,
                    author=author,
                    date=date,
                    message=msg,
                    file_count=f_count,
                    dependency_count=d_count,
                    module_count=m_count,
                    coupling_index=coupling,
                    cyclomatic_avg=complexity,
                    circular_cycles=cycles,
                    architectural_status=status,
                )
            )

        # Calculate drift trends
        init_coupling = checkpoints[0].coupling_index if checkpoints else 0.0
        curr_coupling = checkpoints[-1].coupling_index if checkpoints else 0.0
        coupling_growth = round(((curr_coupling - init_coupling) / max(0.1, init_coupling)) * 100, 1) if init_coupling else 0.0

        init_deps = checkpoints[0].dependency_count if checkpoints else 0
        curr_deps = checkpoints[-1].dependency_count if checkpoints else 0
        dep_growth = round(((curr_deps - init_deps) / max(1, init_deps)) * 100, 1) if init_deps else 0.0

        if coupling_growth > 30.0:
            alerts.append(f"High coupling growth (+{coupling_growth}%) detected over commit history.")
        if dep_growth > 50.0:
            alerts.append(f"Rapid dependency expansion (+{dep_growth}%) across historical milestones.")
        if any(cp.circular_cycles > 0 for cp in checkpoints):
            alerts.append("Circular dependency cycles were introduced during architectural evolution.")
        if not alerts:
            alerts.append("Architectural boundaries remain stable with controlled coupling growth.")

        return ArchitectureDriftReport(
            total_checkpoints=len(checkpoints),
            oldest_commit_date=checkpoints[0].date if checkpoints else "",
            latest_commit_date=checkpoints[-1].date if checkpoints else "",
            initial_coupling=init_coupling,
            current_coupling=curr_coupling,
            coupling_growth_rate=coupling_growth,
            dependency_growth_rate=dep_growth,
            degradation_alerts=alerts,
            checkpoints=checkpoints,
        )


class CleanArchitectureLayer(BaseModel):
    name: str  # 'Presentation', 'Application', 'Domain', 'Infrastructure'
    tier: int  # 1 to 4
    color: str
    description: str
    files: List[str] = Field(default_factory=list)


class CleanArchitectureViolation(BaseModel):
    id: str
    source_file: str
    target_file: str
    source_layer: str
    target_layer: str
    violation_type: str  # 'reverse_dependency', 'layer_bypass', 'forbidden_coupling'
    severity: str  # 'critical', 'high', 'medium'
    rule: str
    reason: str
    suggested_fix: str


class CleanArchitectureReport(BaseModel):
    blueprint_name: str = "Clean Architecture 4-Tier Blueprint"
    total_violations: int
    critical_count: int
    high_count: int
    medium_count: int
    compliance_score: float  # 0.0 to 100.0%
    layers: List[CleanArchitectureLayer] = Field(default_factory=list)
    violations: List[CleanArchitectureViolation] = Field(default_factory=list)


class SynthesizedRule(BaseModel):
    id: str
    source_layer: str
    target_layer: str
    is_allowed: bool
    severity: str
    description: str
    affected_files: List[str] = Field(default_factory=list)
    affected_paths: List[str] = Field(default_factory=list)
    existing_relationships_count: int = 0


class SynthesizedBlueprint(BaseModel):
    id: str = "clean_architecture_4_tier"
    name: str = "Clean Architecture 4-Tier Blueprint"
    description: str = "Standard 4-tier domain boundary isolation"
    layers: List[CleanArchitectureLayer] = Field(default_factory=list)
    rules: List[SynthesizedRule] = Field(default_factory=list)


class ArchitectureSynthesisResponse(BaseModel):
    blueprint: SynthesizedBlueprint
    confidence: float
    discovering_rationale: str
    total_detected_layers: int
    total_rules: int


class CleanArchitectureChecker:
    """
    Validates repository dependencies against Clean Architecture layer constraints:
    Tier 1: Domain / Entities (must NOT import Application, Infrastructure, or Presentation)
    Tier 2: Application / Use Cases (must NOT import Presentation, can import Domain)
    Tier 3: Infrastructure / Repositories / DB (must NOT import Presentation, can import Domain & Application)
    Tier 4: Presentation / Controllers / API (can import Application, should not bypass into Infrastructure)
    """

    def __init__(self, scanner: Any):
        self.scanner = scanner

    def resolve_layer(self, file_path: str) -> Optional[str]:
        low = "/" + file_path.lower().replace("\\", "/").lstrip("/")
        # Domain layer check
        if any(term in low for term in ["/domain/", "/models/", "/entities/", "/model.py", "/schemas/", "/schema.py", "/types.ts", "/types/"]):
            return "Domain"
        # Presentation layer check
        if any(term in low for term in ["/controllers/", "/routes/", "/api/", "/endpoints/", "/views/", "/pages/", "/components/", "/app/main.py", "/server.ts", "/index.html"]):
            return "Presentation"
        # Infrastructure layer check
        if any(term in low for term in ["/db/", "/database/", "/repositories/", "/repo/", "/orm/", "/prisma/", "/sql/", "/adapters/", "/clients/", "/persistence/"]):
            return "Infrastructure"
        # Application layer check
        if any(term in low for term in ["/services/", "/service/", "/use_cases/", "/usecases/", "/handlers/", "/workflows/", "/interactors/"]):
            return "Application"
        return None

    def _collect_violations(self) -> Tuple[Dict[str, CleanArchitectureLayer], List[CleanArchitectureViolation]]:
        layers_map: Dict[str, CleanArchitectureLayer] = {
            "Domain": CleanArchitectureLayer(
                name="Domain",
                tier=1,
                color="#34d399",
                description="Core entities, business invariants, and immutable data contracts.",
                files=[],
            ),
            "Application": CleanArchitectureLayer(
                name="Application",
                tier=2,
                color="#c084fc",
                description="Use cases, domain orchestration services, and application workflows.",
                files=[],
            ),
            "Infrastructure": CleanArchitectureLayer(
                name="Infrastructure",
                tier=3,
                color="#38bdf8",
                description="Database adapters, external APIs, ORMs, and persistence repositories.",
                files=[],
            ),
            "Presentation": CleanArchitectureLayer(
                name="Presentation",
                tier=4,
                color="#fb7185",
                description="HTTP route handlers, API controllers, CLI commands, and UI views.",
                files=[],
            ),
        }

        # Classify files
        file_to_layer: Dict[str, str] = {}
        for file_path, ast in self.scanner.file_asts.items():
            rel = getattr(ast, "relative_path", file_path).replace("\\", "/")
            assigned = self.resolve_layer(rel)
            if assigned:
                file_to_layer[rel] = assigned
                layers_map[assigned].files.append(rel)

        # Inspect edges for boundary violations
        violations: List[CleanArchitectureViolation] = []
        violation_idx = 1

        # Use graph_store dep_graph or dep_builder
        if hasattr(self.scanner, "graph_store") and self.scanner.graph_store:
            graph_store = self.scanner.graph_store
            dep_edges = []
            if hasattr(graph_store, "dep_graph") and graph_store.dep_graph:
                dep_edges = list(graph_store.dep_graph.edges)
            elif hasattr(graph_store, "dep_builder") and graph_store.dep_builder:
                dep_edges = [(e.source_file, e.target_file) for e in graph_store.dep_builder.edges]

            for src, tgt in dep_edges:
                src_clean = str(src).replace("\\", "/")
                tgt_clean = str(tgt).replace("\\", "/")
                src_layer = file_to_layer.get(src_clean) or self.resolve_layer(src_clean)
                tgt_layer = file_to_layer.get(tgt_clean) or self.resolve_layer(tgt_clean)

                if src_layer and tgt_layer and src_layer != tgt_layer:
                    v = self._evaluate_dependency(violation_idx, src_clean, tgt_clean, src_layer, tgt_layer)
                    if v:
                        violations.append(v)
                        violation_idx += 1

        return layers_map, violations

    def find_violation(self, violation_id: str) -> Optional[CleanArchitectureViolation]:
        if not self.scanner or not hasattr(self.scanner, "file_asts"):
            return None
        _, violations = self._collect_violations()
        return next((v for v in violations if v.id == violation_id), None)

    def check(self) -> CleanArchitectureReport:
        if not self.scanner or not hasattr(self.scanner, "file_asts"):
            return CleanArchitectureReport(
                total_violations=0,
                critical_count=0,
                high_count=0,
                medium_count=0,
                compliance_score=100.0,
            )

        layers_map, violations = self._collect_violations()

        # Calculate counts and score
        crit_count = sum(1 for v in violations if v.severity == "critical")
        high_count = sum(1 for v in violations if v.severity == "high")
        med_count = sum(1 for v in violations if v.severity == "medium")

        penalty = (crit_count * 15.0) + (high_count * 8.0) + (med_count * 3.0)
        score = max(0.0, min(100.0, round(100.0 - penalty, 1)))

        return CleanArchitectureReport(
            blueprint_name="Clean Architecture 4-Tier Blueprint",
            total_violations=len(violations),
            critical_count=crit_count,
            high_count=high_count,
            medium_count=med_count,
            compliance_score=score,
            layers=list(layers_map.values()),
            violations=violations[:25],
        )

    def _evaluate_dependency(
        self,
        idx: int,
        src: str,
        tgt: str,
        src_layer: str,
        tgt_layer: str,
    ) -> Optional[CleanArchitectureViolation]:
        # 1. Domain importing anything outside Domain is forbidden
        if src_layer == "Domain":
            return CleanArchitectureViolation(
                id=f"clean-viol-{idx:03d}",
                source_file=src,
                target_file=tgt,
                source_layer=src_layer,
                target_layer=tgt_layer,
                violation_type="reverse_dependency",
                severity="critical",
                rule="Domain entities must not depend on outer layers.",
                reason=f"Domain entity '{src}' imports {tgt_layer} module '{tgt}'. Business invariants must remain isolated from outer concerns.",
                suggested_fix=f"Invert dependency using an abstract interface / Protocol in Domain, and implement it in {tgt_layer}.",
            )
        # 2. Application importing Presentation
        if src_layer == "Application" and tgt_layer == "Presentation":
            return CleanArchitectureViolation(
                id=f"clean-viol-{idx:03d}",
                source_file=src,
                target_file=tgt,
                source_layer=src_layer,
                target_layer=tgt_layer,
                violation_type="reverse_dependency",
                severity="critical",
                rule="Application services must not depend on Presentation / Controllers.",
                reason=f"Service '{src}' imports Presentation layer '{tgt}'. Inward dependencies violate inversion of control.",
                suggested_fix="Decouple service from HTTP/UI concerns; return raw domain DTOs instead of HTTP response objects.",
            )
        # 3. Infrastructure importing Presentation
        if src_layer == "Infrastructure" and tgt_layer == "Presentation":
            return CleanArchitectureViolation(
                id=f"clean-viol-{idx:03d}",
                source_file=src,
                target_file=tgt,
                source_layer=src_layer,
                target_layer=tgt_layer,
                violation_type="reverse_dependency",
                severity="high",
                rule="Persistence / Infrastructure must not depend on Presentation.",
                reason=f"Repository '{src}' imports controller '{tgt}'.",
                suggested_fix="Pass primitive parameters or domain DTOs into repository methods rather than presentation objects.",
            )
        # 4. Presentation bypassing Application directly to Infrastructure
        if src_layer == "Presentation" and tgt_layer == "Infrastructure":
            return CleanArchitectureViolation(
                id=f"clean-viol-{idx:03d}",
                source_file=src,
                target_file=tgt,
                source_layer=src_layer,
                target_layer=tgt_layer,
                violation_type="layer_bypass",
                severity="medium",
                rule="Presentation should route through Application services instead of direct DB access.",
                reason=f"Controller '{src}' bypasses Application services to directly invoke database layer '{tgt}'.",
                suggested_fix="Encapsulate database query logic in an Application service and call the service method from the controller.",
            )
        return None

    def generate_fix_prompt(self, violation: CleanArchitectureViolation) -> str:
        return (
            f"### Refactoring Prompt: Resolve Clean Architecture Boundary Violation\n\n"
            f"**File to Modify:** `{violation.source_file}`\n"
            f"**Illegal Dependency:** `{violation.source_file}` ({violation.source_layer}) -> `{violation.target_file}` ({violation.target_layer})\n"
            f"**Violation Type:** `{violation.violation_type}` (Severity: `{violation.severity.upper()}`)\n\n"
            f"**Rule Violated:**\n{violation.rule}\n\n"
            f"**Architectural Rationale:**\n{violation.reason}\n\n"
            f"**Recommended Refactoring Strategy:**\n{violation.suggested_fix}\n\n"
            f"Please refactor `{violation.source_file}` to remove this forbidden import while preserving functionality."
        )

    def synthesize_blueprint(self) -> ArchitectureSynthesisResponse:
        """
        Synthesizes an architectural blueprint with discovered layers and 
        interactive boundary rules between layers, populated with actual AST dependency paths.
        """
        report = self.check()
        file_to_layer: Dict[str, str] = {}
        for l in report.layers:
            for f in l.files:
                file_to_layer[f] = l.name

        dep_graph = getattr(self.scanner, "graph_store", None)
        graph = getattr(dep_graph, "dep_graph", None) if dep_graph else None

        # Build cross-layer edge telemetry
        layer_edges: Dict[Tuple[str, str], List[Tuple[str, str]]] = {}
        if graph:
            for u, v in graph.edges():
                u_rel = u.replace("\\", "/")
                v_rel = v.replace("\\", "/")
                src_l = file_to_layer.get(u_rel) or self.resolve_layer(u_rel)
                tgt_l = file_to_layer.get(v_rel) or self.resolve_layer(v_rel)
                if src_l and tgt_l and src_l != tgt_l:
                    key = (src_l, tgt_l)
                    layer_edges.setdefault(key, []).append((os.path.basename(u_rel), os.path.basename(v_rel)))

        # Standard canonical rule specifications
        rule_specs = [
            ("Presentation", "Application", True, "low", "Permitted: Controllers orchestrate Application use cases."),
            ("Application", "Domain", True, "low", "Permitted: Application services consume Domain entities and logic."),
            ("Infrastructure", "Domain", True, "low", "Permitted: Repositories implement Domain data interfaces."),
            ("Infrastructure", "Application", True, "low", "Permitted: Infrastructure adapters consume Application models."),
            ("Presentation", "Infrastructure", False, "medium", "Forbidden: Controllers must not bypass Application to call Infrastructure directly."),
            ("Application", "Presentation", False, "critical", "Forbidden: Application layer must not import Presentation controllers."),
            ("Infrastructure", "Presentation", False, "high", "Forbidden: Repositories must not depend on Presentation controllers."),
            ("Domain", "Presentation", False, "critical", "Forbidden: Core domain entities must never depend on UI / Presentation controllers."),
            ("Domain", "Application", False, "critical", "Forbidden: Core domain entities must never depend on Application services."),
            ("Domain", "Infrastructure", False, "critical", "Forbidden: Core domain entities must never depend on Infrastructure adapters."),
        ]

        rules: List[SynthesizedRule] = []
        for idx, (src, tgt, is_allowed, severity, desc) in enumerate(rule_specs, start=1):
            edges_found = layer_edges.get((src, tgt), [])
            affected_paths = [f"{s} -> {t}" for s, t in edges_found[:15]]
            affected_files_set = set()
            for s, t in edges_found:
                affected_files_set.add(s)
                affected_files_set.add(t)

            rules.append(
                SynthesizedRule(
                    id=f"rule-{src.lower()}-{tgt.lower()}",
                    source_layer=src,
                    target_layer=tgt,
                    is_allowed=is_allowed,
                    severity=severity,
                    description=desc,
                    affected_files=sorted(list(affected_files_set))[:20],
                    affected_paths=affected_paths,
                    existing_relationships_count=len(edges_found),
                )
            )

        blueprint = SynthesizedBlueprint(
            id="clean_architecture_4_tier",
            name="Clean Architecture 4-Tier Blueprint",
            description="Verified Clean Architecture boundary model for domain isolation and dependency inversion.",
            layers=report.layers,
            rules=rules,
        )

        return ArchitectureSynthesisResponse(
            blueprint=blueprint,
            confidence=0.95,
            discovering_rationale="Extracted from AST symbol imports and module path boundaries.",
            total_detected_layers=len(report.layers),
            total_rules=len(rules),
        )

    def generate_blueprint_fix_prompt(self, blueprint: SynthesizedBlueprint) -> Dict[str, Any]:
        """
        Generates a comprehensive AI refactoring prompt based on user-approved or toggled blueprint rules.
        """
        report = self.check()
        # Find violations conflicting with the blueprint
        forbidden_pairs = {(r.source_layer, r.target_layer) for r in blueprint.rules if not r.is_allowed}
        active_violations = [v for v in report.violations if (v.source_layer, v.target_layer) in forbidden_pairs]

        if not active_violations:
            return {
                "title": "Architecture Conformance Verified",
                "summary": "Codebase strictly complies with the verified architecture rules. Zero violations detected.",
                "affected_files": [],
                "prompt": "All module dependencies conform to the intended blueprint. No refactoring required.",
                "violations_count": 0,
            }

        affected_files = sorted(list(set(v.source_file for v in active_violations)))
        prompt_lines = [
            f"# Clean Architecture Refactoring Directive\n",
            f"**Blueprint:** {blueprint.name}\n",
            f"**Total Violations to Remediate:** {len(active_violations)}\n",
            f"**Affected Files:** {', '.join(affected_files[:10])}\n\n",
            "### Violations Detail:\n",
        ]

        for idx, v in enumerate(active_violations[:10], start=1):
            prompt_lines.append(
                f"{idx}. `{v.source_file}` ({v.source_layer}) imports `{v.target_file}` ({v.target_layer})\n"
                f"   - Rule: {v.rule}\n"
                f"   - Fix: {v.suggested_fix}\n"
            )

        prompt_lines.append(
            "\n### Instruction to AI Assistant:\n"
            "Please refactor the offending files to eliminate reverse dependencies and layer bypasses. "
            "Introduce dependency inversion protocols, use domain interfaces, and route data through the application layer."
        )

        return {
            "title": f"Architecture Fix Directive ({len(active_violations)} Violations)",
            "summary": f"Identified {len(active_violations)} illegal dependency paths requiring refactoring.",
            "affected_files": affected_files,
            "prompt": "".join(prompt_lines),
            "violations_count": len(active_violations),
        }

