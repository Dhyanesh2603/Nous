from typing import Dict, List, Set, Optional, Tuple
import os
import networkx as nx
from pydantic import BaseModel, Field

from app.parsers.symbol_types import FileAST, ASTSymbol, ASTCall, ASTImport, SymbolKind
from app.graph.dependency_graph import DependencyGraphBuilder


class CallEdge(BaseModel):
    caller_id: str
    callee_id: str
    caller_name: str
    callee_name: str
    line_number: int
    raw_call: str


class CallGraphBuilder:
    def __init__(self, root_dir: str, file_asts: Dict[str, FileAST], dep_builder: DependencyGraphBuilder):
        self.root_dir = os.path.abspath(root_dir)
        self.file_asts = file_asts
        self.dep_builder = dep_builder
        self.graph = nx.DiGraph()
        self.edges: List[CallEdge] = []
        
        # Fast lookup indexes
        self.symbols_by_id: Dict[str, ASTSymbol] = {}
        self.symbols_by_file_and_name: Dict[Tuple[str, str], ASTSymbol] = {}
        self.symbols_by_file_and_name_list: Dict[Tuple[str, str], List[ASTSymbol]] = {}
        self.symbols_by_name: Dict[str, List[ASTSymbol]] = {}
        self._import_cache: Dict[Tuple[str, str], Tuple[Optional[str], bool]] = {}
        self._build_symbol_indexes()

    def _build_symbol_indexes(self):
        for file_path, ast in self.file_asts.items():
            for sym in ast.symbols:
                self.symbols_by_id[sym.id] = sym
                key = (file_path, sym.name)
                self.symbols_by_file_and_name_list.setdefault(key, []).append(sym)
                # Prefer top-level symbols over class-scoped ones for bare name lookup
                if key not in self.symbols_by_file_and_name or not sym.scope:
                    self.symbols_by_file_and_name[key] = sym

                # If scoped e.g. Class.method, also index full scoped name
                if sym.scope:
                    scoped_name = f"{sym.scope}.{sym.name}"
                    scoped_key = (file_path, scoped_name)
                    self.symbols_by_file_and_name[scoped_key] = sym
                    self.symbols_by_file_and_name_list.setdefault(scoped_key, []).append(sym)

                if sym.name not in self.symbols_by_name:
                    self.symbols_by_name[sym.name] = []
                self.symbols_by_name[sym.name].append(sym)

    def _resolve_import_cached(self, current_file: str, imp: ASTImport) -> Tuple[Optional[str], bool]:
        cache_key = (current_file, imp.source_module)
        if cache_key not in self._import_cache:
            self._import_cache[cache_key] = self.dep_builder._resolve_import_path(current_file, imp)
        return self._import_cache[cache_key]

    def build(self) -> nx.DiGraph:
        self.graph.clear()
        self.edges.clear()
        self._import_cache.clear()

        # Add all symbols as nodes
        for sym_id, sym in self.symbols_by_id.items():
            self.graph.add_node(
                sym_id,
                label=sym.name,
                kind=sym.kind.value if hasattr(sym.kind, "value") else str(sym.kind),
                file_path=sym.file_path,
                relative_path=self.file_asts[sym.file_path].relative_path if sym.file_path in self.file_asts else sym.file_path,
                start_line=sym.start_line,
                end_line=sym.end_line,
                signature=sym.signature,
                complexity=sym.cyclomatic_complexity,
                node_type="symbol",
            )

        # Resolve calls to symbol edges
        for file_path, ast in self.file_asts.items():
            for call in ast.calls:
                if not call.caller_symbol_id or call.caller_symbol_id not in self.symbols_by_id:
                    continue
                
                resolved_callee = self._resolve_callee(file_path, call)
                if resolved_callee:
                    callee_id = resolved_callee.id
                    caller_sym = self.symbols_by_id[call.caller_symbol_id]
                    
                    if not self.graph.has_edge(call.caller_symbol_id, callee_id):
                        self.graph.add_edge(
                            call.caller_symbol_id,
                            callee_id,
                            line_number=call.line_number,
                            raw_call=call.raw_call,
                            weight=1,
                        )
                    else:
                        self.graph[call.caller_symbol_id][callee_id]["weight"] += 1
                        
                    self.edges.append(
                        CallEdge(
                            caller_id=call.caller_symbol_id,
                            callee_id=callee_id,
                            caller_name=caller_sym.name,
                            callee_name=resolved_callee.name,
                            line_number=call.line_number,
                            raw_call=call.raw_call,
                        )
                    )

        return self.graph

    def _resolve_callee(self, current_file: str, call: ASTCall) -> Optional[ASTSymbol]:
        raw_name = call.callee_name.strip()
        if not raw_name:
            return None

        has_receiver = "." in raw_name
        receiver = raw_name.rsplit(".", 1)[0] if has_receiver else ""
        method_name = raw_name.rsplit(".", 1)[-1]
        is_self_call = receiver in ("self", "this", "cls", "super")
        caller_sym = self.symbols_by_id.get(call.caller_symbol_id) if call.caller_symbol_id else None

        # 1. Check same-file definitions
        if (current_file, raw_name) in self.symbols_by_file_and_name:
            return self.symbols_by_file_and_name[(current_file, raw_name)]

        if is_self_call and caller_sym and caller_sym.scope:
            # Prefer exact enclosing scope, then top-level enclosing class
            scoped_candidate = f"{caller_sym.scope}.{method_name}"
            if (current_file, scoped_candidate) in self.symbols_by_file_and_name:
                return self.symbols_by_file_and_name[(current_file, scoped_candidate)]
            top_scope = caller_sym.scope.split(".")[0]
            top_candidate = f"{top_scope}.{method_name}"
            if (current_file, top_candidate) in self.symbols_by_file_and_name:
                return self.symbols_by_file_and_name[(current_file, top_candidate)]

        if not has_receiver or is_self_call:
            candidates = self.symbols_by_file_and_name_list.get((current_file, method_name), [])
            if len(candidates) == 1:
                return candidates[0]
            if candidates and caller_sym and caller_sym.scope:
                for cand in candidates:
                    if cand.scope == caller_sym.scope:
                        return cand
            if candidates and not has_receiver:
                for cand in candidates:
                    if not cand.scope:
                        return cand

        # 2. Check imports in the current file (with caching)
        ast = self.file_asts.get(current_file)
        if ast:
            for imp in ast.imports:
                target_file: Optional[str] = None
                is_ext = True
                resolved_once = False

                for sym_imp in imp.imported_symbols:
                    effective_name = sym_imp.alias or sym_imp.name
                    matched_orig: Optional[str] = None
                    is_wildcard_match = False

                    if sym_imp.name == "*" and not sym_imp.alias and not has_receiver:
                        # Wildcard import: from .mod import *
                        matched_orig = method_name
                        is_wildcard_match = True
                    elif has_receiver and not is_self_call and receiver == effective_name:
                        # Module or namespace alias: import utils; utils.helper() / import * as u; u.fn()
                        matched_orig = method_name
                    elif has_receiver and not is_self_call and raw_name.startswith(f"{effective_name}."):
                        # Scoped/class import: from mod import Cls; Cls.method()
                        suffix = raw_name[len(effective_name) + 1 :]
                        matched_orig = f"{sym_imp.name}.{suffix}"
                    elif (not has_receiver or is_self_call) and effective_name == method_name:
                        # Direct symbol import: from .mod import fn / import { fn } from './mod'
                        matched_orig = sym_imp.name
                    elif effective_name == raw_name:
                        matched_orig = sym_imp.name

                    if matched_orig is None:
                        continue

                    if not resolved_once:
                        target_file, is_ext = self._resolve_import_cached(current_file, imp)
                        resolved_once = True

                    if target_file and not is_ext and target_file in self.file_asts:
                        if (target_file, matched_orig) in self.symbols_by_file_and_name:
                            return self.symbols_by_file_and_name[(target_file, matched_orig)]
                        if is_wildcard_match or sym_imp.name == "*" or imp.is_default:
                            target_ast = self.file_asts[target_file]
                            for target_sym in target_ast.symbols:
                                if target_sym.name == matched_orig or target_sym.name == raw_name:
                                    return target_sym

        # 3. Only for unqualified calls, resolve if symbol name is unique in entire project
        if not has_receiver:
            matching_symbols = self.symbols_by_name.get(raw_name, [])
            if len(matching_symbols) == 1:
                return matching_symbols[0]

        return None
