import os
import re
from pathlib import Path
from typing import List, Optional, Dict, Any

from app.parsers.base import BaseASTParser
from app.parsers.symbol_types import (
    FileAST,
    ASTSymbol,
    ASTCall,
    ASTImport,
    ASTExport,
    ImportedSymbol,
    SymbolKind,
)


class MultiLanguageASTParser(BaseASTParser):
    """
    Versatile multi-language AST parser supporting:
    - Frontend: Vue (.vue SFC), Svelte (.svelte), HTML/CSS
    - JVM: Java (.java), Kotlin (.kt, .kts), Scala (.scala)
    - Mobile & Native: Swift (.swift), Dart (.dart)
    - Web Backend: PHP (.php), Ruby (.rb, .erb)
    - Database/Schemas: SQL (.sql), Prisma (.prisma)
    """

    def __init__(self, language_name: str = "multi_lang"):
        super().__init__(language_name)

    def parse_file(self, file_path: str, relative_path: str, content: str) -> FileAST:
        ext = Path(file_path).suffix.lower()
        lines = content.splitlines()
        loc = len(lines)

        symbols: List[ASTSymbol] = []
        calls: List[ASTCall] = []
        imports: List[ASTImport] = []
        exports: List[ASTExport] = []

        if ext == ".vue":
            self._parse_vue(file_path, lines, content, symbols, calls, imports, exports)
        elif ext == ".svelte":
            self._parse_svelte(file_path, lines, content, symbols, calls, imports, exports)
        elif ext in (".java", ".kt", ".kts", ".scala"):
            self._parse_jvm(file_path, lines, content, symbols, calls, imports, exports, ext)
        elif ext in (".swift", ".dart"):
            self._parse_mobile(file_path, lines, content, symbols, calls, imports, exports, ext)
        elif ext in (".php", ".rb", ".erb"):
            self._parse_scripting(file_path, lines, content, symbols, calls, imports, exports, ext)
        elif ext in (".sql", ".prisma"):
            self._parse_schema(file_path, lines, content, symbols, calls, imports, exports, ext)
        elif ext in (".html", ".htm", ".css", ".scss", ".sass", ".less"):
            self._parse_web_markup(file_path, lines, content, symbols, calls, imports, exports, ext)
        else:
            self._parse_generic(file_path, lines, content, symbols, calls, imports, exports)

        return FileAST(
            file_path=file_path,
            relative_path=relative_path,
            language=ext.lstrip(".") or self.language_name,
            line_count=loc,
            byte_size=len(content.encode("utf-8")),
            symbols=symbols,
            calls=calls,
            imports=imports,
            exports=exports,
            raw_content=content,
        )

    def _parse_vue(
        self,
        file_path: str,
        lines: List[str],
        content: str,
        symbols: List[ASTSymbol],
        calls: List[ASTCall],
        imports: List[ASTImport],
        exports: List[ASTExport],
    ):
        component_name = Path(file_path).stem
        symbols.append(
            ASTSymbol(
                id=f"{file_path}::{component_name}",
                name=component_name,
                kind=SymbolKind.CLASS,
                file_path=file_path,
                start_line=1,
                end_line=len(lines) or 1,
                start_col=0,
                end_col=0,
                signature=f"component {component_name}",
                docstring="Vue Single File Component",
                code_content=content[:300],
            )
        )
        exports.append(
            ASTExport(
                file_path=file_path,
                symbol_name=component_name,
                is_default=True,
                line_number=1,
            )
        )

        script_matches = re.finditer(r"<script(?:\s+[^>]*?)?>([\s\S]*?)<\/script>", content)
        for s_match in script_matches:
            script_content = s_match.group(1)
            start_line_offset = content[:s_match.start(1)].count("\n") + 1

            for line_idx, line in enumerate(script_content.splitlines(), start=start_line_offset):
                imp_match = re.search(r"import\s+(?:\{([^}]+)\}|([A-Za-z0-9_]+))\s+from\s+['\"]([^'\"]+)['\"]", line)
                if imp_match:
                    named, default_sym, source = imp_match.groups()
                    syms = []
                    if named:
                        for s in named.split(","):
                            if s.strip():
                                syms.append(ImportedSymbol(name=s.strip()))
                    if default_sym:
                        syms.append(ImportedSymbol(name=default_sym.strip()))
                    imports.append(
                        ASTImport(
                            file_path=file_path,
                            source_module=source,
                            imported_symbols=syms,
                            is_relative=source.startswith("."),
                            line_number=line_idx,
                        )
                    )

                func_match = re.search(r"(?:function|const|let)\s+([A-Za-z0-9_]+)\s*(?:=\s*(?:async\s*)?\([^)]*\)\s*=>|\([^)]*\))", line)
                if func_match:
                    fn_name = func_match.group(1)
                    symbols.append(
                        ASTSymbol(
                            id=f"{file_path}::{fn_name}",
                            name=fn_name,
                            kind=SymbolKind.FUNCTION,
                            file_path=file_path,
                            start_line=line_idx,
                            end_line=line_idx,
                            start_col=0,
                            end_col=0,
                            signature=f"{fn_name}()",
                            scope=component_name,
                        )
                    )

    def _parse_svelte(
        self,
        file_path: str,
        lines: List[str],
        content: str,
        symbols: List[ASTSymbol],
        calls: List[ASTCall],
        imports: List[ASTImport],
        exports: List[ASTExport],
    ):
        component_name = Path(file_path).stem
        symbols.append(
            ASTSymbol(
                id=f"{file_path}::{component_name}",
                name=component_name,
                kind=SymbolKind.CLASS,
                file_path=file_path,
                start_line=1,
                end_line=len(lines) or 1,
                start_col=0,
                end_col=0,
                signature=f"svelteComponent {component_name}",
                docstring="Svelte Component",
                code_content=content[:300],
            )
        )
        exports.append(
            ASTExport(
                file_path=file_path,
                symbol_name=component_name,
                is_default=True,
                line_number=1,
            )
        )

        for idx, line in enumerate(lines, 1):
            imp_match = re.search(r"import\s+(?:\{([^}]+)\}|([A-Za-z0-9_]+))\s+from\s+['\"]([^'\"]+)['\"]", line)
            if imp_match:
                named, default_sym, source = imp_match.groups()
                syms = []
                if named:
                    for s in named.split(","):
                        if s.strip():
                            syms.append(ImportedSymbol(name=s.strip()))
                if default_sym:
                    syms.append(ImportedSymbol(name=default_sym.strip()))
                imports.append(
                    ASTImport(
                        file_path=file_path,
                        source_module=source,
                        imported_symbols=syms,
                        is_relative=source.startswith("."),
                        line_number=idx,
                    )
                )

            prop_match = re.search(r"export\s+let\s+([A-Za-z0-9_]+)", line)
            if prop_match:
                p_name = prop_match.group(1)
                symbols.append(
                    ASTSymbol(
                        id=f"{file_path}::{p_name}",
                        name=p_name,
                        kind=SymbolKind.VARIABLE,
                        file_path=file_path,
                        start_line=idx,
                        end_line=idx,
                        start_col=0,
                        end_col=0,
                        signature=f"prop {p_name}",
                        scope=component_name,
                    )
                )

    @staticmethod
    def _is_comment_line(stripped: str, ext: str) -> bool:
        if not stripped:
            return True
        if stripped.startswith(("//", "/*", "*/", "*")):
            return True
        if ext in (".rb", ".erb", ".php") and stripped.startswith("#"):
            return True
        if ext == ".sql" and stripped.startswith("--"):
            return True
        return False

    def _parse_jvm(
        self,
        file_path: str,
        lines: List[str],
        content: str,
        symbols: List[ASTSymbol],
        calls: List[ASTCall],
        imports: List[ASTImport],
        exports: List[ASTExport],
        ext: str,
    ):
        class_stack: List[tuple[str, int]] = []
        brace_depth = 0
        mod_words = {"public", "private", "protected", "internal", "open", "override", "suspend", "abstract", "static", "final", "synchronized", "inline", "native", "default"}

        for idx, line in enumerate(lines, 1):
            stripped = line.strip()
            if self._is_comment_line(stripped, ext):
                continue

            current_class = class_stack[-1][0] if class_stack else None

            imp_match = re.match(r"import\s+(?:static\s+)?([A-Za-z0-9_.*]+)\s*;?", stripped)
            if imp_match:
                source = imp_match.group(1)
                sym_name = source.split(".")[-1]
                imports.append(
                    ASTImport(
                        file_path=file_path,
                        source_module=source,
                        imported_symbols=[ImportedSymbol(name=sym_name)],
                        is_wildcard=source.endswith("*"),
                        line_number=idx,
                    )
                )

            cls_match = re.match(
                r"(?:(?:public|private|protected|internal|abstract|final|open|data|sealed|static)\s+)*(class|interface|object|trait|enum)\s+([A-Za-z_][A-Za-z0-9_]*)",
                stripped,
            )
            pushed_class = False
            if cls_match:
                cls_kw, cls_name = cls_match.group(1), cls_match.group(2)
                if cls_kw == "enum":
                    kind = SymbolKind.ENUM
                elif cls_kw in ("interface", "trait"):
                    kind = SymbolKind.INTERFACE
                else:
                    kind = SymbolKind.CLASS
                symbols.append(
                    ASTSymbol(
                        id=f"{file_path}::{cls_name}",
                        name=cls_name,
                        kind=kind,
                        file_path=file_path,
                        start_line=idx,
                        end_line=idx,
                        start_col=0,
                        end_col=0,
                        signature=stripped,
                    )
                )
                exports.append(ASTExport(file_path=file_path, symbol_name=cls_name, line_number=idx))
                current_class = cls_name
                class_stack.append((cls_name, brace_depth + 1))
                pushed_class = True

            # Linear-time method check (strip leading modifiers without overlapping whitespace quantifiers)
            if not pushed_class and "(" in stripped:
                tokens = stripped.split()
                t_idx = 0
                while t_idx < len(tokens) and tokens[t_idx] in mod_words:
                    t_idx += 1
                rest = " ".join(tokens[t_idx:])
                fn_match = re.match(
                    r"(?:(?:fun|def)\s+|(?:[A-Za-z_][A-Za-z0-9_.]*(?:<[^<>]*>)?(?:\[\])?\s+))?([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)",
                    rest,
                )
                has_decl_prefix = (
                    (t_idx > 0 and "(" in rest)
                    or rest.startswith(("fun ", "def "))
                    or (fn_match is not None and fn_match.start(1) > 0)
                )
                if fn_match and has_decl_prefix:
                    fn_name = fn_match.group(1)
                    if fn_name not in ("if", "for", "while", "switch", "catch", "return", "throw", "new", "super", "this"):
                        # Skip plain field/call expressions when only modifier is present without return type/ctor
                        params = [p.strip() for p in fn_match.group(2).split(",") if p.strip()]
                        scope_name = f"{current_class}.{fn_name}" if current_class else fn_name
                        symbols.append(
                            ASTSymbol(
                                id=f"{file_path}::{scope_name}",
                                name=fn_name,
                                kind=SymbolKind.METHOD if current_class else SymbolKind.FUNCTION,
                                file_path=file_path,
                                start_line=idx,
                                end_line=idx,
                                start_col=0,
                                end_col=0,
                                signature=stripped,
                                scope=current_class,
                                parameters=params,
                            )
                        )

            code_part = re.sub(r"//.*", "", stripped)
            brace_depth += code_part.count("{") - code_part.count("}")
            if brace_depth < 0:
                brace_depth = 0
            while class_stack and brace_depth < class_stack[-1][1]:
                class_stack.pop()

    def _parse_mobile(
        self,
        file_path: str,
        lines: List[str],
        content: str,
        symbols: List[ASTSymbol],
        calls: List[ASTCall],
        imports: List[ASTImport],
        exports: List[ASTExport],
        ext: str,
    ):
        type_stack: List[tuple[str, int]] = []
        brace_depth = 0

        for idx, line in enumerate(lines, 1):
            stripped = line.strip()
            if self._is_comment_line(stripped, ext):
                continue

            current_type = type_stack[-1][0] if type_stack else None

            imp_match = re.match(r"import\s+['\"]?([A-Za-z0-9_./:]+)['\"]?\s*;?", stripped)
            if imp_match:
                source = imp_match.group(1)
                imports.append(
                    ASTImport(
                        file_path=file_path,
                        source_module=source,
                        imported_symbols=[ImportedSymbol(name=source.split("/")[-1])],
                        line_number=idx,
                    )
                )

            type_match = re.match(
                r"(?:(?:public|private|internal|fileprivate|open|final|abstract)\s+)*(?:class|struct|protocol|extension|mixin|enum)\s+([A-Za-z_][A-Za-z0-9_]*)",
                stripped,
            )
            pushed_type = False
            if type_match:
                t_name = type_match.group(1)
                symbols.append(
                    ASTSymbol(
                        id=f"{file_path}::{t_name}",
                        name=t_name,
                        kind=SymbolKind.CLASS,
                        file_path=file_path,
                        start_line=idx,
                        end_line=idx,
                        start_col=0,
                        end_col=0,
                        signature=stripped,
                    )
                )
                current_type = t_name
                type_stack.append((t_name, brace_depth + 1))
                pushed_type = True

            # Require explicit `func` keyword or return type prefix so plain calls like print("x") are ignored
            if not pushed_type and "(" in stripped:
                fn_match = re.match(
                    r"(?:(?:public|private|protected|internal|fileprivate|open|static|override|async|final|abstract|mutating)\s+)*(?:func\s+|(?:void|Future|Stream|Widget|String|int|double|bool|dynamic|[A-Z][A-Za-z0-9_<>?,]*)\s+)([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)",
                    stripped,
                )
                if fn_match:
                    fn_name = fn_match.group(1)
                    if fn_name not in ("if", "for", "while", "switch", "catch", "import", "class", "return", "super", "this"):
                        scope_name = f"{current_type}.{fn_name}" if current_type else fn_name
                        symbols.append(
                            ASTSymbol(
                                id=f"{file_path}::{scope_name}",
                                name=fn_name,
                                kind=SymbolKind.METHOD if current_type else SymbolKind.FUNCTION,
                                file_path=file_path,
                                start_line=idx,
                                end_line=idx,
                                start_col=0,
                                end_col=0,
                                signature=stripped,
                                scope=current_type,
                            )
                        )

            code_part = re.sub(r"//.*", "", stripped)
            brace_depth += code_part.count("{") - code_part.count("}")
            if brace_depth < 0:
                brace_depth = 0
            while type_stack and brace_depth < type_stack[-1][1]:
                type_stack.pop()

    def _parse_scripting(
        self,
        file_path: str,
        lines: List[str],
        content: str,
        symbols: List[ASTSymbol],
        calls: List[ASTCall],
        imports: List[ASTImport],
        exports: List[ASTExport],
        ext: str,
    ):
        is_ruby = ext in (".rb", ".erb")
        class_stack: List[tuple[str, int]] = []
        block_depth = 0

        for idx, line in enumerate(lines, 1):
            stripped = line.strip()
            if self._is_comment_line(stripped, ext):
                continue

            current_class = class_stack[-1][0] if class_stack else None

            req_match = re.match(
                r"(?:require|require_relative|use|include|include_once|require_once)\s+['\"]?([A-Za-z0-9_./\\]+)['\"]?",
                stripped,
            )
            if req_match:
                source = req_match.group(1)
                sym_name = re.split(r"[/\\]", source)[-1]
                imports.append(
                    ASTImport(
                        file_path=file_path,
                        source_module=source,
                        imported_symbols=[ImportedSymbol(name=sym_name)],
                        line_number=idx,
                    )
                )

            cls_match = re.match(
                r"(?:(?:abstract|final)\s+)?(?:class|module|trait)\s+([A-Za-z_][A-Za-z0-9_]*)",
                stripped,
            )
            if cls_match:
                cls_name = cls_match.group(1)
                symbols.append(
                    ASTSymbol(
                        id=f"{file_path}::{cls_name}",
                        name=cls_name,
                        kind=SymbolKind.CLASS,
                        file_path=file_path,
                        start_line=idx,
                        end_line=idx,
                        start_col=0,
                        end_col=0,
                        signature=stripped,
                    )
                )
                current_class = cls_name
                class_stack.append((cls_name, block_depth + 1))
            else:
                fn_match = re.match(
                    r"(?:(?:public|private|protected|static|abstract|final)\s+)*(?:def|function)\s+([A-Za-z_][A-Za-z0-9_]*)\s*(?:\(([^)]*)\))?",
                    stripped,
                )
                if fn_match:
                    fn_name = fn_match.group(1)
                    scope_name = f"{current_class}.{fn_name}" if current_class else fn_name
                    symbols.append(
                        ASTSymbol(
                            id=f"{file_path}::{scope_name}",
                            name=fn_name,
                            kind=SymbolKind.METHOD if current_class else SymbolKind.FUNCTION,
                            file_path=file_path,
                            start_line=idx,
                            end_line=idx,
                            start_col=0,
                            end_col=0,
                            signature=stripped,
                            scope=current_class,
                        )
                    )

            if is_ruby:
                if re.match(r"(?:class|module|def|if|unless|case|while|until|for|begin)\b", stripped):
                    block_depth += 1
                elif re.search(r"\bdo\s*(?:\|[^|]*\|)?\s*$", stripped):
                    block_depth += 1
                if re.match(r"end\b", stripped):
                    block_depth = max(0, block_depth - 1)
                while class_stack and block_depth < class_stack[-1][1]:
                    class_stack.pop()
            else:
                code_part = re.sub(r"//.*", "", stripped)
                block_depth += code_part.count("{") - code_part.count("}")
                if block_depth < 0:
                    block_depth = 0
                while class_stack and block_depth < class_stack[-1][1]:
                    class_stack.pop()

    def _parse_schema(
        self,
        file_path: str,
        lines: List[str],
        content: str,
        symbols: List[ASTSymbol],
        calls: List[ASTCall],
        imports: List[ASTImport],
        exports: List[ASTExport],
        ext: str,
    ):
        for idx, line in enumerate(lines, 1):
            stripped = line.strip()
            if self._is_comment_line(stripped, ext):
                continue
            table_match = re.match(
                r"(?:CREATE\s+(?:TEMP(?:ORARY)?\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?|model\s+)([\"'`]?[A-Za-z0-9_]+[\"'`]?(?:\.[\"'`]?[A-Za-z0-9_]+[\"'`]?)?)",
                stripped,
                re.IGNORECASE,
            )
            if table_match:
                table_name = table_match.group(1).replace('"', "").replace("'", "").replace("`", "")
                symbols.append(
                    ASTSymbol(
                        id=f"{file_path}::{table_name}",
                        name=table_name,
                        kind=SymbolKind.CLASS,
                        file_path=file_path,
                        start_line=idx,
                        end_line=idx,
                        start_col=0,
                        end_col=0,
                        signature=f"table {table_name}",
                        docstring="Database Schema Entity",
                    )
                )

    def _parse_web_markup(
        self,
        file_path: str,
        lines: List[str],
        content: str,
        symbols: List[ASTSymbol],
        calls: List[ASTCall],
        imports: List[ASTImport],
        exports: List[ASTExport],
        ext: str,
    ):
        stem = Path(file_path).stem
        symbols.append(
            ASTSymbol(
                id=f"{file_path}::{stem}",
                name=stem,
                kind=SymbolKind.MODULE,
                file_path=file_path,
                start_line=1,
                end_line=len(lines) or 1,
                start_col=0,
                end_col=0,
                signature=f"document {stem}{ext}",
                docstring=f"Web Document / Style Definition ({ext})",
            )
        )

    def _parse_generic(
        self,
        file_path: str,
        lines: List[str],
        content: str,
        symbols: List[ASTSymbol],
        calls: List[ASTCall],
        imports: List[ASTImport],
        exports: List[ASTExport],
    ):
        stem = Path(file_path).stem
        symbols.append(
            ASTSymbol(
                id=f"{file_path}::{stem}",
                name=stem,
                kind=SymbolKind.MODULE,
                file_path=file_path,
                start_line=1,
                end_line=len(lines) or 1,
                start_col=0,
                end_col=0,
                signature=f"module {stem}",
            )
        )
