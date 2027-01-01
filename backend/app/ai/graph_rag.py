from typing import Dict, Any, List, Optional, Set
import re
from app.scanner import RepoScanner
from app.parsers.symbol_types import ASTSymbol, FileAST


class GraphRAGContext:
    def __init__(
        self,
        query: str,
        seed_files: List[str],
        seed_symbols: List[ASTSymbol],
        call_chains: List[Dict[str, Any]],
        dependency_subgraph: Dict[str, Any],
        frameworks: List[str],
        formatted_prompt: str,
    ):
        self.query = query
        self.seed_files = seed_files
        self.seed_symbols = seed_symbols
        self.call_chains = call_chains
        self.dependency_subgraph = dependency_subgraph
        self.frameworks = frameworks
        self.formatted_prompt = formatted_prompt


class GraphRAGContextBuilder:
    """
    Graph-Augmented Retrieval Engine for Nous.
    Extracts verified AST facts, call chains, and module dependencies
    to provide 100% grounded context for LLM queries.
    """

    def __init__(self, scanner: RepoScanner):
        self.scanner = scanner

    def _rel_path(self, path: str, file_ast: Optional[FileAST]) -> str:
        if file_ast and file_ast.relative_path:
            return file_ast.relative_path.replace("\\", "/")
        return path.replace("\\", "/")

    def build_context(self, query: str, focus_node_id: Optional[str] = None, max_hops: int = 2) -> GraphRAGContext:
        keywords = self._extract_keywords(query)
        if focus_node_id:
            keywords.append(focus_node_id.lower())

        seed_files: Set[str] = set()
        seed_symbols: List[ASTSymbol] = []
        matching_routes: List[Dict[str, Any]] = []

        # 1. Search AST Symbols & Files
        for path, file_ast in self.scanner.file_asts.items():
            rel_path = self._rel_path(path, file_ast)
            rel_lower = rel_path.lower()
            # Check file match against relative path (avoid matching parent host dirs)
            if any(k in rel_lower for k in keywords):
                seed_files.add(path)

            for sym in file_ast.symbols:
                sym_name_lower = sym.name.lower()
                sym_doc_lower = (sym.docstring or "").lower()

                # Check symbol name or docstring match
                if any(k in sym_name_lower or k in sym_doc_lower for k in keywords):
                    seed_symbols.append(sym)
                    seed_files.add(path)

        # Wire verified route facts from fact_store if available
        fact_store = getattr(self.scanner, "fact_store", None)
        for route in getattr(fact_store, "routes", []) or []:
            r_path = getattr(route, "route_path", "")
            r_handler = getattr(route, "handler_name", "")
            r_rel = (getattr(route, "relative_path", "") or "").replace("\\", "/")
            r_file = getattr(route, "file_path", "")
            if not keywords or any(
                k in r_path.lower() or k in r_handler.lower() or k in r_rel.lower()
                for k in keywords
            ):
                matching_routes.append({
                    "method": getattr(route, "http_method", ""),
                    "path": r_path,
                    "handler": r_handler,
                    "file": r_rel or r_file,
                    "line": getattr(route, "line_number", 1),
                })
                if r_file in self.scanner.file_asts:
                    seed_files.add(r_file)

        # If no specific seeds found, include top central / entry files
        if not seed_files:
            seed_files = set(list(self.scanner.file_asts.keys())[:10])

        seed_rel_files = [
            self._rel_path(f, self.scanner.file_asts.get(f))
            for f in seed_files
        ]

        # 2. Extract Call Chains & Invocations
        call_chains: List[Dict[str, Any]] = []
        for file_path in list(seed_files)[:15]:
            file_ast = self.scanner.file_asts.get(file_path)
            if not file_ast:
                continue
            rel_path = self._rel_path(file_path, file_ast)
            for call in file_ast.calls[:8]:
                call_chains.append({
                    "caller_file": rel_path,
                    "caller_symbol": call.caller_symbol_id or "global",
                    "callee": call.callee_name,
                    "line": call.line_number,
                })

        # 3. Extract Dependency Graph Subgraph
        nodes: List[Dict[str, Any]] = []
        edges: List[Dict[str, Any]] = []
        for f in list(seed_files)[:20]:
            file_ast = self.scanner.file_asts.get(f)
            if file_ast:
                rel_path = self._rel_path(f, file_ast)
                nodes.append({
                    "id": rel_path,
                    "language": file_ast.language,
                    "loc": file_ast.line_count,
                    "symbols_count": len(file_ast.symbols),
                })
                for imp in file_ast.imports[:5]:
                    imported_names = [s.name for s in imp.imported_symbols]
                    edges.append({
                        "source": rel_path,
                        "target_module": imp.source_module,
                        "imported_symbols": imported_names,
                    })

        # 4. Detected frameworks
        frameworks = self._detect_frameworks()

        # 5. Format Grounded Text Context
        formatted_prompt = self._format_prompt_context(
            query=query,
            frameworks=frameworks,
            seed_files=seed_rel_files,
            seed_symbols=seed_symbols[:20],
            call_chains=call_chains[:25],
            edges=edges[:30],
            routes=matching_routes[:15],
        )

        return GraphRAGContext(
            query=query,
            seed_files=seed_rel_files,
            seed_symbols=seed_symbols,
            call_chains=call_chains,
            dependency_subgraph={"nodes": nodes, "edges": edges},
            frameworks=frameworks,
            formatted_prompt=formatted_prompt,
        )

    def _extract_keywords(self, query: str) -> List[str]:
        q_lower = query.lower()
        words = re.findall(r"\b[A-Za-z0-9_-]{3,}\b", q_lower)
        short_domain_tokens = {
            "db", "ui", "io", "id", "ai", "ml", "ci", "cd", "pr",
            "js", "ts", "py", "go", "rs", "os", "fs", "kv", "ip", "ws",
        }
        short_hits = [
            tok for tok in re.findall(r"\b[A-Za-z0-9]{2}\b", q_lower)
            if tok in short_domain_tokens
        ]
        stopwords = {
            "how", "what", "where", "does", "this", "that", "with", "from",
            "the", "and", "for", "are", "can", "explain", "show", "tell",
            "code", "repo", "project", "work", "file", "call", "path"
        }
        result: List[str] = []
        seen: Set[str] = set()
        for w in words + short_hits:
            if w not in stopwords and w not in seen:
                seen.add(w)
                result.append(w)
        return result

    def _detect_frameworks(self) -> List[str]:
        frameworks: Set[str] = set()
        for path, file_ast in self.scanner.file_asts.items():
            rel = self._rel_path(path, file_ast).lower()
            imports = {
                (imp.source_module or "").lower().split(".")[0]
                for imp in getattr(file_ast, "imports", [])
            }
            if imports & {"fastapi", "flask", "django", "starlette"}:
                frameworks.add("Python Web (FastAPI/Flask/Django)")
            if "react" in imports or rel.endswith((".tsx", ".jsx")):
                frameworks.add("React UI")
            if imports & {"express", "@nestjs/core", "nestjs"}:
                frameworks.add("Node.js / Express")
            if rel.endswith(".vue") or "vue" in imports:
                frameworks.add("Vue.js")
            if rel.endswith(".go"):
                frameworks.add("Go Service")
            if rel.endswith(".rs"):
                frameworks.add("Rust Engine")
        return sorted(frameworks) or ["Polyglot Architecture"]

    def _format_prompt_context(
        self,
        query: str,
        frameworks: List[str],
        seed_files: List[str],
        seed_symbols: List[ASTSymbol],
        call_chains: List[Dict[str, Any]],
        edges: List[Dict[str, Any]],
        routes: Optional[List[Dict[str, Any]]] = None,
    ) -> str:
        sections = []
        sections.append("=== VERIFIED REPOSITORY FACTS ===")
        sections.append(f"Detected Frameworks: {', '.join(frameworks)}")
        sections.append(f"Relevant Files ({len(seed_files)}): {', '.join(seed_files[:15])}")

        if routes:
            sections.append("\n=== MATCHING API ROUTES ===")
            for r in routes:
                sections.append(f"- {r['method']} {r['path']} -> `{r['handler']}` ({r['file']}:{r['line']})")

        if seed_symbols:
            sections.append("\n=== MATCHING AST SYMBOLS & DECLARATIONS ===")
            for sym in seed_symbols[:15]:
                doc_str = f" - Doc: {sym.docstring}" if sym.docstring else ""
                sections.append(f"- [{sym.kind.value if hasattr(sym.kind, 'value') else sym.kind}] {sym.name} (Lines {sym.start_line}-{sym.end_line}){doc_str}")

        if call_chains:
            sections.append("\n=== AST CALL CHAINS & INVOCATIONS ===")
            for c in call_chains[:20]:
                sections.append(f"- {c['caller_file']}::{c['caller_symbol']} -> calls `{c['callee']}()` at line {c['line']}")

        if edges:
            sections.append("\n=== INTER-MODULE DEPENDENCY IMPORTS ===")
            for e in edges[:15]:
                syms = f" ({', '.join(e['imported_symbols'])})" if e["imported_symbols"] else ""
                sections.append(f"- {e['source']} imports `{e['target_module']}`{syms}")

        sections.append(f"\nUser Question: {query}")
        return "\n".join(sections)
