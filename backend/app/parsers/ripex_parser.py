import json
import os
import subprocess
import shutil
import tempfile
from typing import Optional, List, Dict, Any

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


class RipExASTParser(BaseASTParser):
    """
    Direct RipEx binary parser adapter (Astraive/ripex v0.3.0).
    Executes native ripex binary to produce multi-language structural facts (C, C++, C#, Go, JS, TS, Python, Rust).
    """

    def __init__(self, language_mode: str = "auto", binary_path: Optional[str] = None):
        super().__init__(language_mode)
        self.language_mode = language_mode
        self.binary_path = binary_path or self._find_ripex_binary()

    def _find_ripex_binary(self) -> str:
        bin_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "bin"))
        if os.name == "nt":
            local_bin = os.path.join(bin_dir, "ripex.exe")
            if os.path.isfile(local_bin):
                return local_bin
            return shutil.which("ripex") or shutil.which("ripex.exe") or "ripex.exe"

        # POSIX (Linux/macOS/Docker): check native executable ripex only, never PE32+ ripex.exe
        local_bin = os.path.join(bin_dir, "ripex")
        if os.path.isfile(local_bin) and os.access(local_bin, os.X_OK):
            return local_bin
        which_path = shutil.which("ripex")
        if which_path:
            return which_path
        return "ripex"

    def is_available(self) -> bool:
        try:
            res = subprocess.run([self.binary_path, "--version"], capture_output=True, text=True, timeout=3)
            return res.returncode == 0
        except Exception:
            return False

    def run_raw(self, file_path: str, content: str) -> Dict[str, Any]:
        """Run ripex subprocess and return parsed JSON payload (thread-safe, pure stdlib)."""
        temp_path: Optional[str] = None
        if content is not None:
            ext = os.path.splitext(file_path)[1]
            fd, temp_path = tempfile.mkstemp(prefix="nous_ripex_", suffix=ext)
            try:
                with os.fdopen(fd, "w", encoding="utf-8", errors="replace") as tf:
                    tf.write(content)
            except Exception:
                try:
                    os.remove(temp_path)
                except OSError:
                    pass
                raise
            target_to_parse = temp_path
        else:
            target_to_parse = file_path

        cmd = [self.binary_path, "parse", target_to_parse, "--json", "--facts"]
        if self.language_mode != "auto":
            cmd.extend(["--lang", self.language_mode])

        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=3,
            )

            if proc.returncode != 0 and not proc.stdout.strip():
                raise RuntimeError(f"RipEx parse failed: {proc.stderr}")

            try:
                return json.loads(proc.stdout)
            except json.JSONDecodeError as exc:
                if proc.returncode != 0:
                    raise RuntimeError(f"RipEx parse failed: {proc.stderr or proc.stdout}") from exc
                raise
        finally:
            if temp_path and os.path.exists(temp_path):
                try:
                    os.remove(temp_path)
                except OSError:
                    pass

    def parse_file(self, file_path: str, relative_path: str, content: str) -> FileAST:
        payload = self.run_raw(file_path, content)
        return self._convert_ripex_payload_to_ast(file_path, relative_path, content, payload)

    def _convert_ripex_payload_to_ast(
        self, file_path: str, relative_path: str, content: str, payload: Dict[str, Any]
    ) -> FileAST:
        facts = payload.get("facts", {})
        language = payload.get("language", self.language_mode)

        symbols: List[ASTSymbol] = []
        imports: List[ASTImport] = []
        calls: List[ASTCall] = []
        exports: List[ASTExport] = []

        lines = content.splitlines()
        line_count = len(lines)
        byte_size = len(content.encode("utf-8"))

        raw_symbols = facts.get("symbols", [])

        # Pre-compute container spans so methods without an explicit scope can inherit enclosing class/interface
        containers: List[tuple[int, int, str]] = []
        for sym_data in raw_symbols:
            k_str = sym_data.get("kind", "").lower()
            if any(tok in k_str for tok in ("class", "struct", "interface", "trait", "enum")):
                c_start = sym_data.get("line_start", 1)
                c_end = sym_data.get("line_end", c_start)
                c_name = sym_data.get("name", "anonymous")
                containers.append((c_start, c_end, c_name))

        seen_ids: set[str] = set()

        # 1. Convert Symbols
        for sym_data in raw_symbols:
            name = sym_data.get("name", "anonymous")
            kind_str = sym_data.get("kind", "function").lower()

            # Map kind string to SymbolKind
            if "class" in kind_str or "struct" in kind_str:
                kind = SymbolKind.CLASS
            elif "interface" in kind_str or "trait" in kind_str:
                kind = SymbolKind.INTERFACE
            elif "enum" in kind_str:
                kind = SymbolKind.ENUM
            elif "method" in kind_str:
                kind = SymbolKind.METHOD
            elif sym_data.get("is_async", False):
                kind = SymbolKind.ASYNC_FUNCTION
            else:
                kind = SymbolKind.FUNCTION

            line_start = sym_data.get("line_start", 1)
            line_end = sym_data.get("line_end", line_start)
            signature = sym_data.get("signature", name)
            docstring = sym_data.get("doc_string")
            is_exported = sym_data.get("exported", False)

            scope: Optional[str] = (
                sym_data.get("scope")
                or sym_data.get("parent")
                or sym_data.get("container")
                or sym_data.get("class_name")
            )
            if not scope and kind not in (SymbolKind.CLASS, SymbolKind.INTERFACE, SymbolKind.ENUM):
                best_span: Optional[int] = None
                for c_start, c_end, c_name in containers:
                    if c_start <= line_start <= c_end and c_name != name:
                        span_len = c_end - c_start
                        if best_span is None or span_len < best_span:
                            best_span = span_len
                            scope = c_name

            qualified = f"{scope}.{name}" if scope else name
            symbol_id = f"{file_path}::{qualified}"
            if symbol_id in seen_ids:
                symbol_id = f"{symbol_id}@{line_start}"
            seen_ids.add(symbol_id)

            raw_decorators = sym_data.get("decorators") or []
            decorators: List[str] = []
            for dec in raw_decorators:
                if isinstance(dec, str):
                    decorators.append(dec)
                elif isinstance(dec, dict):
                    dec_text = dec.get("text") or dec.get("raw") or dec.get("name")
                    if dec_text:
                        decorators.append(str(dec_text))

            base_classes = list(sym_data.get("base_classes") or [])
            parameters = list(sym_data.get("parameters") or [])
            if kind in (SymbolKind.CLASS, SymbolKind.INTERFACE, SymbolKind.ENUM):
                parameters = []

            complexity = sym_data.get("cyclomatic_complexity") or sym_data.get("complexity") or 1

            # Extract code snippet from lines
            code_snippet = ""
            if 1 <= line_start <= len(lines):
                code_snippet = "\n".join(lines[line_start - 1 : min(line_end, len(lines))])

            symbols.append(
                ASTSymbol(
                    id=symbol_id,
                    name=name,
                    kind=kind,
                    file_path=file_path,
                    start_line=line_start,
                    end_line=line_end,
                    start_col=sym_data.get("col_start", 0),
                    end_col=sym_data.get("col_end", 0),
                    scope=scope,
                    signature=signature,
                    docstring=docstring,
                    code_content=code_snippet,
                    cyclomatic_complexity=complexity,
                    parameters=parameters,
                    base_classes=base_classes,
                    return_type=sym_data.get("return_type"),
                    decorators=decorators,
                )
            )

            if is_exported:
                exports.append(
                    ASTExport(
                        file_path=file_path,
                        symbol_name=name,
                        line_number=line_start,
                    )
                )

        # 2. Convert Imports
        for imp_data in facts.get("imports", []):
            source = imp_data.get("source", "")
            raw_imported_name = imp_data.get("imported_name")
            local_name = imp_data.get("local_name")
            if raw_imported_name:
                imported_name = raw_imported_name
                alias = local_name if (local_name and local_name != raw_imported_name) else None
            else:
                imported_name = local_name or "*"
                alias = None
            line_no = imp_data.get("line", 1)
            is_star = imp_data.get("is_star_import", False)

            imports.append(
                ASTImport(
                    file_path=file_path,
                    source_module=source,
                    imported_symbols=[ImportedSymbol(name=imported_name, alias=alias)],
                    is_wildcard=is_star,
                    line_number=line_no,
                )
            )

        # 3. Convert Calls
        for call_data in facts.get("calls", []):
            callee_text = call_data.get("callee_text", "")
            obj = call_data.get("object")
            full_callee = f"{obj}.{callee_text}" if obj else callee_text
            line_no = call_data.get("line", 1)
            col_no = call_data.get("column", 0)

            # Find narrowest enclosing caller symbol by line range
            caller_id = None
            best_span: Optional[int] = None
            for sym in symbols:
                if sym.start_line <= line_no <= sym.end_line:
                    span_len = sym.end_line - sym.start_line
                    if best_span is None or span_len <= best_span:
                        best_span = span_len
                        caller_id = sym.id

            calls.append(
                ASTCall(
                    caller_symbol_id=caller_id,
                    callee_name=full_callee,
                    file_path=file_path,
                    line_number=line_no,
                    col_number=col_no,
                    raw_call=full_callee,
                )
            )

        return FileAST(
            file_path=file_path,
            relative_path=relative_path,
            language=language,
            symbols=symbols,
            calls=calls,
            imports=imports,
            exports=exports,
            line_count=line_count,
            byte_size=byte_size,
            raw_content=content,
        )
