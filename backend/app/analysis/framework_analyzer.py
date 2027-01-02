import json
import os
import re
import tomllib
from pathlib import Path
from typing import Dict, List, Optional, Any
from pydantic import BaseModel, Field

from app.parsers.symbol_types import FileAST


class ComponentInfo(BaseModel):
    name: str
    framework: str  # 'React', 'Vue', 'Svelte', 'Next.js'
    file_path: str
    relative_path: str
    line_number: int
    props: List[str] = Field(default_factory=list)
    hooks_used: List[str] = Field(default_factory=list)
    child_components: List[str] = Field(default_factory=list)


class BackendLayerMap(BaseModel):
    controllers: List[Dict[str, Any]] = Field(default_factory=list)
    services: List[Dict[str, Any]] = Field(default_factory=list)
    repositories: List[Dict[str, Any]] = Field(default_factory=list)
    middleware_chain: List[str] = Field(default_factory=list)


class FrameworkOverviewReport(BaseModel):
    detected_frameworks: List[str] = Field(default_factory=list)
    framework_evidence: Dict[str, List[str]] = Field(default_factory=dict)
    frontend_components: List[ComponentInfo] = Field(default_factory=list)
    backend_layers: BackendLayerMap = Field(default_factory=BackendLayerMap)
    routes_map: List[Dict[str, Any]] = Field(default_factory=list)


_JS_EXTENSIONS = {".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".vue", ".svelte"}
_JS_FRAMEWORKS = {
    "react": "React",
    "react-dom": "React",
    "vue": "Vue",
    "svelte": "Svelte",
    "@angular/core": "Angular",
    "next": "Next.js",
    "express": "Express (Node.js)",
    "@nestjs/core": "NestJS (Node.js)",
    "@nestjs/common": "NestJS (Node.js)",
}
_PYTHON_FRAMEWORKS = {
    "fastapi": "FastAPI (Python)",
    "flask": "Flask (Python)",
    "django": "Django (Python)",
}
_RUST_FRAMEWORKS = {
    "actix_web": "Actix (Rust)",
    "axum": "Axum (Rust)",
    "rocket": "Rocket (Rust)",
}


def _imported_framework(ext: str, source: str) -> Optional[str]:
    if ext in _JS_EXTENSIONS:
        package = "/".join(source.split("/")[:2]) if source.startswith("@") else source.split("/")[0]
        return _JS_FRAMEWORKS.get(package)
    if ext in {".py", ".pyi"}:
        return _PYTHON_FRAMEWORKS.get(source.split(".")[0])
    if ext == ".rs":
        return _RUST_FRAMEWORKS.get(source.split("::")[0])
    if ext == ".go":
        if source == "github.com/gin-gonic/gin" or source.startswith("github.com/gin-gonic/gin/"):
            return "Gin (Go)"
        if source == "github.com/gofiber/fiber" or source.startswith("github.com/gofiber/fiber/"):
            return "Fiber (Go)"
    if ext == ".java" and source.startswith("org.springframework.boot."):
        return "Spring Boot (Java)"
    return None


def _manifest_frameworks(path: Path) -> set[str]:
    try:
        if path.stat().st_size > 1_000_000:
            return set()
        data = path.read_text(encoding="utf-8-sig")
        if path.name == "package.json":
            package = json.loads(data)
            if not isinstance(package, dict):
                return set()
            names = set()
            for section in ("dependencies", "devDependencies", "peerDependencies"):
                dependencies = package.get(section)
                if isinstance(dependencies, dict):
                    names.update(dependencies)
            return {_JS_FRAMEWORKS[name] for name in names if name in _JS_FRAMEWORKS}
        if path.name == "pyproject.toml":
            project = tomllib.loads(data).get("project") or {}
            requirements = project.get("dependencies", []) if isinstance(project, dict) else []
        else:
            requirements = data.splitlines()
        if not isinstance(requirements, list):
            return set()
        names = {
            entry[0].lower()
            for requirement in requirements
            if isinstance(requirement, str) and (entry := re.match(r"^[a-zA-Z0-9_-]+", requirement.strip()))
        }
        return {_PYTHON_FRAMEWORKS[name] for name in names if name in _PYTHON_FRAMEWORKS}
    except (OSError, ValueError):
        return set()


class FrameworkAnalyzer:
    def __init__(self, root_dir: str, file_asts: Optional[Dict[str, FileAST]] = None):
        self.root_dir = os.path.abspath(root_dir)
        self.file_asts = file_asts or {}

    def analyze(self) -> FrameworkOverviewReport:
        imports: dict[str, set[str]] = {}
        manifests: dict[str, set[str]] = {}
        components: List[ComponentInfo] = []
        controllers = []
        services = []
        repositories = []
        middleware_chain = []
        routes_map = []

        if not os.path.exists(self.root_dir):
            return FrameworkOverviewReport()

        root = Path(self.root_dir).resolve()
        manifest_dirs = {root}
        for file_path, ast in self.file_asts.items():
            rel_path = ast.relative_path.replace('\\', "/")
            content = ast.raw_content or ""
            ext = Path(file_path).suffix.lower()
            sources = {item.source_module for item in ast.imports if not item.is_relative}
            if ext == ".java":
                sources.update(re.findall(r"^\s*import\s+(?:static\s+)?([\w.]+)", content, re.MULTILINE))
            file_frameworks = {
                framework for source in sources if (framework := _imported_framework(ext, source))
            }

            if ext == ".vue":
                file_frameworks.add("Vue")
                self._extract_vue_components(file_path, rel_path, content, ast, components)
            if ext == ".svelte":
                file_frameworks.add("Svelte")
                self._extract_svelte_components(file_path, rel_path, content, ast, components)
            if ext in {".tsx", ".jsx"} or ("React" in file_frameworks and ext in _JS_EXTENSIONS):
                self._extract_react_components(file_path, rel_path, content, ast, components)

            for framework in file_frameworks:
                imports.setdefault(framework, set()).add(rel_path)

            directory = root / Path(rel_path).parent
            while directory not in manifest_dirs and directory.is_relative_to(root):
                manifest_dirs.add(directory)
                directory = directory.parent

            # 3. Map Backend Architectural Layers
            # Controllers / Routers / Endpoints
            if any(k in rel_path.lower() for k in ("router", "controller", "routes", "endpoint", "api/")):
                controllers.append({
                    "name": Path(rel_path).stem,
                    "file": rel_path,
                    "symbols": [s.name for s in ast.symbols],
                    "endpoints_count": len([s for s in ast.symbols if s.decorators or "route" in s.name.lower()]),
                })

            # Services / Business Logic
            if any(k in rel_path.lower() for k in ("service", "manager", "handler", "usecase", "logic")):
                services.append({
                    "name": Path(rel_path).stem,
                    "file": rel_path,
                    "symbols": [s.name for s in ast.symbols],
                })

            # Repositories / DAOs / Models
            if any(k in rel_path.lower() for k in ("repo", "model", "dao", "schema", "entity")):
                repositories.append({
                    "name": Path(rel_path).stem,
                    "file": rel_path,
                    "symbols": [s.name for s in ast.symbols],
                })

            # Middleware detection
            if "middleware" in rel_path.lower() or "add_middleware" in content or "app.use(" in content:
                mw_matches = re.findall(r"(?:add_middleware|app\.use)\s*\(\s*([A-Za-z0-9_]+)", content)
                for mw in mw_matches:
                    if mw not in middleware_chain:
                        middleware_chain.append(mw)

        if root.is_dir():
            for directory in manifest_dirs:
                for name in ("package.json", "pyproject.toml", "requirements.txt"):
                    candidate = directory / name
                    try:
                        if not candidate.is_file() or not candidate.resolve().is_relative_to(root):
                            continue
                    except (OSError, RuntimeError):
                        continue
                    evidence = candidate.relative_to(root).as_posix()
                    for framework in _manifest_frameworks(candidate):
                        manifests.setdefault(framework, set()).add(evidence)

        detected = sorted(
            imports.keys() | manifests.keys(),
            key=lambda framework: (
                -len(manifests.get(framework, ())), -len(imports.get(framework, ())), framework
            ),
        )
        return FrameworkOverviewReport(
            detected_frameworks=detected,
            framework_evidence={
                framework: (sorted(manifests.get(framework, ())) + sorted(imports.get(framework, ())))[:3]
                for framework in detected
            },
            frontend_components=components,
            backend_layers=BackendLayerMap(
                controllers=controllers,
                services=services,
                repositories=repositories,
                middleware_chain=middleware_chain,
            ),
            routes_map=routes_map,
        )

    def _extract_react_components(
        self, file_path: str, rel_path: str, content: str, ast: FileAST, components: List[ComponentInfo]
    ):
        found_names = set()
        
        # 1. From AST symbols
        for sym in ast.symbols:
            kind_str = sym.kind.value if hasattr(sym.kind, "value") else str(sym.kind)
            is_capitalized = sym.name and sym.name[0].isupper()
            if is_capitalized:
                hooks = re.findall(r"\b(use[A-Z][A-Za-z0-9_]+)\b", sym.code_content or content)
                jsx_tags = [
                    tag for tag in re.findall(r"<([A-Z][A-Za-z0-9_]+)", sym.code_content or content)
                    if tag != sym.name
                ]
                props = sym.parameters or []
                components.append(
                    ComponentInfo(
                        name=sym.name,
                        framework="React",
                        file_path=file_path,
                        relative_path=rel_path,
                        line_number=sym.start_line,
                        props=props,
                        hooks_used=list(set(hooks)),
                        child_components=list(set(jsx_tags)),
                    )
                )
                found_names.add(sym.name)

        # 2. Regex fallback for arrow function components (export const Modal = () => ...)
        for comp_match in re.finditer(
            r"(?:export\s+)?(?:const|function)\s+([A-Z][A-Za-z0-9_]+)\s*(?::\s*React\.FC(?:<[^>]*>)?\s*)?=\s*(?:\([^)]*\)|[a-zA-Z0-9_]+)\s*=>",
            content,
        ):
            c_name = comp_match.group(1)
            if c_name not in found_names:
                line_no = content[:comp_match.start(1)].count("\n") + 1
                hooks = re.findall(r"\b(use[A-Z][A-Za-z0-9_]+)\b", content)
                jsx_tags = [t for t in re.findall(r"<([A-Z][A-Za-z0-9_]+)", content) if t != c_name]
                components.append(
                    ComponentInfo(
                        name=c_name,
                        framework="React",
                        file_path=file_path,
                        relative_path=rel_path,
                        line_number=line_no,
                        props=[],
                        hooks_used=list(set(hooks)),
                        child_components=list(set(jsx_tags)),
                    )
                )
                found_names.add(c_name)

        # If file is named like a component and no component found yet
        stem = Path(file_path).stem
        if stem and stem[0].isupper() and stem not in found_names and Path(file_path).suffix.lower() in (".tsx", ".jsx"):
            hooks = re.findall(r"\b(use[A-Z][A-Za-z0-9_]+)\b", content)
            jsx_tags = [t for t in re.findall(r"<([A-Z][A-Za-z0-9_]+)", content) if t != stem]
            components.append(
                ComponentInfo(
                    name=stem,
                    framework="React",
                    file_path=file_path,
                    relative_path=rel_path,
                    line_number=1,
                    props=[],
                    hooks_used=list(set(hooks)),
                    child_components=list(set(jsx_tags)),
                )
            )

    def _extract_vue_components(
        self, file_path: str, rel_path: str, content: str, ast: FileAST, components: List[ComponentInfo]
    ):
        component_name = Path(file_path).stem
        # Extract child Vue components: <CustomComponent or <custom-component
        child_tags = re.findall(r"<([A-Z][A-Za-z0-9_]+)", content)
        props_matches = re.findall(r"(?:defineProps|props:\s*\[|props:\s*\{)\s*([A-Za-z0-9_,'\"\s]+)", content)
        props = []
        if props_matches:
            props = [p.strip().strip("'\"") for p in props_matches[0].split(",") if p.strip()]

        components.append(
            ComponentInfo(
                name=component_name,
                framework="Vue",
                file_path=file_path,
                relative_path=rel_path,
                line_number=1,
                props=props,
                hooks_used=[],
                child_components=list(set(child_tags)),
            )
        )

    def _extract_svelte_components(
        self, file_path: str, rel_path: str, content: str, ast: FileAST, components: List[ComponentInfo]
    ):
        component_name = Path(file_path).stem
        child_tags = re.findall(r"<([A-Z][A-Za-z0-9_]+)", content)
        props = re.findall(r"export\s+let\s+([A-Za-z0-9_]+)", content)

        components.append(
            ComponentInfo(
                name=component_name,
                framework="Svelte",
                file_path=file_path,
                relative_path=rel_path,
                line_number=1,
                props=props,
                hooks_used=[],
                child_components=list(set(child_tags)),
            )
        )
