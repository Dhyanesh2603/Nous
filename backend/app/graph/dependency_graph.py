import itertools
import logging
import os
from pathlib import Path
from typing import Dict, List, Set, Tuple, Optional
import networkx as nx
from pydantic import BaseModel, Field

from app.parsers.symbol_types import FileAST, ASTImport

logger = logging.getLogger(__name__)

MAX_CYCLES = 200


class DependencyEdge(BaseModel):
    source_file: str
    target_file: str
    imported_symbols: List[str] = Field(default_factory=list)
    is_external: bool = False
    weight: int = 1


class DependencyGraphBuilder:
    def __init__(self, root_dir: str, file_asts: Dict[str, FileAST]):
        self.root_dir = os.path.abspath(root_dir)
        self.file_asts = file_asts  # keyed by absolute normalized file_path
        self.graph = nx.DiGraph()
        self.edges: List[DependencyEdge] = []
        self.cycles: List[List[str]] = []

    def build(self) -> nx.DiGraph:
        self.graph.clear()
        self.edges.clear()

        # Add all internal file nodes
        for file_path, ast in self.file_asts.items():
            self.graph.add_node(
                file_path,
                label=os.path.basename(file_path),
                relative_path=ast.relative_path,
                language=ast.language,
                line_count=ast.line_count,
                symbol_count=len(ast.symbols),
                node_type="file",
            )

        # Resolve imports to edges
        for source_path, ast in self.file_asts.items():
            for imp in ast.imports:
                target_path, is_ext = self._resolve_import_path(source_path, imp)
                imported_names = [s.name for s in imp.imported_symbols]
                
                if target_path:
                    if not self.graph.has_node(target_path):
                        self.graph.add_node(
                            target_path,
                            label=imp.source_module,
                            relative_path=imp.source_module if is_ext else os.path.relpath(target_path, self.root_dir),
                            language="external" if is_ext else "unknown",
                            line_count=0,
                            symbol_count=0,
                            node_type="external_package" if is_ext else "file",
                        )
                    
                    if self.graph.has_edge(source_path, target_path):
                        # Increment weight and append symbols
                        data = self.graph[source_path][target_path]
                        data["weight"] += 1
                        data["symbols"].extend(imported_names)
                    else:
                        self.graph.add_edge(
                            source_path,
                            target_path,
                            symbols=list(imported_names),
                            is_external=is_ext,
                            weight=1,
                        )

                    self.edges.append(
                        DependencyEdge(
                            source_file=source_path,
                            target_file=target_path,
                            imported_symbols=list(imported_names),
                            is_external=is_ext,
                            weight=1,
                        )
                    )

        # Detect simple cycles among internal files
        self._detect_cycles()
        return self.graph

    def _resolve_import_path(self, current_file: str, imp: ASTImport) -> Tuple[Optional[str], bool]:
        """
        Resolves an ASTImport source_module to an absolute internal file path or an external package name.
        """
        source_mod = imp.source_module.strip()
        if not source_mod:
            return None, False

        curr_dir = os.path.dirname(current_file)

        # 1. Explicit relative imports (JS/TS ./ or ../, bare . / .., and Python dot-prefix imports like .models, ..utils)
        if source_mod.startswith("."):
            if source_mod in (".", "..") or source_mod.startswith(("./", "../")):
                possible_target = os.path.normpath(os.path.join(curr_dir, source_mod))
            else:
                # Python relative import: count leading dots ('.' = curr_dir, '..' = parent, etc.)
                dot_count = len(source_mod) - len(source_mod.lstrip("."))
                remainder = source_mod[dot_count:]
                rel_base = curr_dir
                for _ in range(dot_count - 1):
                    parent = os.path.dirname(rel_base)
                    if parent == rel_base:
                        break
                    rel_base = parent
                if remainder:
                    possible_target = os.path.normpath(os.path.join(rel_base, remainder.replace(".", "/")))
                else:
                    possible_target = os.path.normpath(rel_base)

            resolved = self._match_file_extension(possible_target)
            if resolved and resolved != current_file:
                return resolved, False
            index_resolved = self._match_index_file(possible_target)
            if index_resolved and index_resolved != current_file:
                return index_resolved, False
            # Do not fall through and strip relative dot semantics into arbitrary suffix matches
            return source_mod, True

        # 2. Convert module dot syntax to directory slash syntax (e.g. app.parsers.base -> app/parsers/base)
        as_slash = source_mod.replace(".", "/")
        clean_mod = as_slash.removeprefix("@/").lstrip("/")

        # Check from current file's parent directories (e.g., backend/, src/, root)
        walk_dir = curr_dir
        while walk_dir:
            try:
                if os.path.commonpath([walk_dir, self.root_dir]) != self.root_dir:
                    break
            except ValueError:
                break
            candidate = os.path.normpath(os.path.join(walk_dir, clean_mod))
            resolved = self._match_file_extension(candidate)
            if resolved and resolved != current_file:
                return resolved, False
            index_resolved = self._match_index_file(candidate)
            if index_resolved and index_resolved != current_file:
                return index_resolved, False
            
            if walk_dir == self.root_dir:
                break
            parent = os.path.dirname(walk_dir)
            if parent == walk_dir:
                break
            walk_dir = parent

        # 3. Direct check from root_dir
        possible_from_root = os.path.normpath(os.path.join(self.root_dir, clean_mod))
        resolved = self._match_file_extension(possible_from_root)
        if resolved and resolved != current_file:
            return resolved, False
        index_resolved = self._match_index_file(possible_from_root)
        if index_resolved and index_resolved != current_file:
            return index_resolved, False

        # 4. Check all known internal files for segment-bounded matching (handles monorepo subpackages)
        for internal_path in self.file_asts.keys():
            if internal_path == current_file:
                continue
            rel = os.path.relpath(internal_path, self.root_dir).replace("\\", "/")
            rel_no_ext = rel.rsplit(".", 1)[0]
            if rel_no_ext == clean_mod or rel_no_ext.endswith(f"/{clean_mod}"):
                return internal_path, False
            if rel_no_ext == source_mod or rel_no_ext.endswith(f"/{source_mod}"):
                return internal_path, False
            # Check package-level matching (e.g. backend/app/config matching app.config)
            rel_dotted = rel_no_ext.replace("/", ".")
            if rel_dotted == source_mod or rel_dotted.endswith(f".{source_mod}"):
                return internal_path, False

        # If not resolved internally, it's an external library (e.g., react, fastapi, os)
        return source_mod, True

    def _match_file_extension(self, base_path: str) -> Optional[str]:
        extensions = [
            ".py", ".ts", ".tsx", ".js", ".jsx", ".vue", ".svelte",
            ".java", ".kt", ".kts", ".go", ".rs", ".php", ".rb", ".sql", ".prisma"
        ]
        # Direct match if already has extension
        if base_path in self.file_asts:
            return base_path
        for ext in extensions:
            candidate = base_path + ext
            if candidate in self.file_asts:
                return candidate
        return None

    def _match_index_file(self, dir_path: str) -> Optional[str]:
        index_names = [
            "__init__.py", "index.ts", "index.tsx", "index.js", "index.jsx",
            "index.vue", "index.svelte", "main.go", "mod.rs", "index.php"
        ]
        for idx in index_names:
            candidate = os.path.normpath(os.path.join(dir_path, idx))
            if candidate in self.file_asts:
                return candidate
        return None

    def _detect_cycles(self):
        # Create subgraph of only internal files to avoid external false cycles
        internal_nodes = [n for n in self.graph.nodes if n in self.file_asts]
        subgraph = self.graph.subgraph(internal_nodes)
        cycles: List[List[str]] = []
        try:
            for scc in nx.strongly_connected_components(subgraph):
                if len(cycles) >= MAX_CYCLES:
                    break
                if len(scc) == 1:
                    node = next(iter(scc))
                    if not subgraph.has_edge(node, node):
                        continue
                remaining = MAX_CYCLES - len(cycles)
                scc_sub = subgraph.subgraph(scc)
                cycles.extend(itertools.islice(nx.simple_cycles(scc_sub), remaining))
            self.cycles = cycles
        except Exception:
            logger.exception("Cycle detection failed in DependencyGraphBuilder")
            self.cycles = cycles
