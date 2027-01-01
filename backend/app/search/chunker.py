from typing import List, Dict, Optional
import os
from pydantic import BaseModel, Field

from app.parsers.symbol_types import FileAST, ASTSymbol, SymbolKind


class CodeChunk(BaseModel):
    id: str
    file_path: str
    relative_path: str
    symbol_id: Optional[str] = None
    symbol_name: Optional[str] = None
    symbol_kind: Optional[str] = None
    start_line: int
    end_line: int
    context_header: str
    content: str
    tokens_estimate: int = 0
    language: str


class ASTChunker:
    def __init__(self, root_dir: str):
        self.root_dir = os.path.abspath(root_dir)

    def chunk_repository(self, file_asts: Dict[str, FileAST]) -> List[CodeChunk]:
        chunks: List[CodeChunk] = []
        
        for file_path, ast in file_asts.items():
            file_chunks = self.chunk_file(ast)
            chunks.extend(file_chunks)
            
        return chunks

    def chunk_file(self, ast: FileAST) -> List[CodeChunk]:
        chunks: List[CodeChunk] = []
        raw_lines = (ast.raw_content or "").splitlines()
        rel_path = ast.relative_path.replace("\\", "/")
        mod_name = os.path.dirname(rel_path) or "root"
        
        # If file has symbols, chunk along symbol boundaries
        if ast.symbols:
            covered_lines: set[int] = set()
            seen_ids: set[str] = set()
            
            for sym in ast.symbols:
                # Include class, function, method, interface, type_alias
                start = max(1, sym.start_line)
                if raw_lines and start <= len(raw_lines):
                    end = min(len(raw_lines), max(start, sym.end_line))
                    chunk_lines = raw_lines[start - 1 : end]
                    chunk_content = "\n".join(chunk_lines)
                elif sym.code_content and sym.code_content.strip():
                    chunk_content = sym.code_content
                    content_line_count = max(1, len(chunk_content.splitlines()))
                    end = max(start, sym.end_line, start + content_line_count - 1)
                else:
                    # Skip symbols with no recoverable content / invalid span
                    continue

                if not chunk_content.strip():
                    continue
                
                # Context header
                sym_kind_str = sym.kind.value if hasattr(sym.kind, "value") else str(sym.kind)
                header_parts = [
                    f"File: {rel_path}",
                    f"Module: {mod_name}",
                    f"Kind: {sym_kind_str}",
                    f"Name: {sym.name}",
                ]
                if sym.scope:
                    header_parts.append(f"Scope: {sym.scope}")
                if sym.signature:
                    header_parts.append(f"Signature: {sym.signature}")
                if sym.docstring:
                    header_parts.append(f"Docstring: {sym.docstring}")
                    
                context_header = " | ".join(header_parts)
                tokens_est = len(chunk_content.split())

                base_id = f"chunk::{sym.id}"
                if sym.scope and f"::{sym.scope}." not in sym.id:
                    base_id = f"{base_id}::{sym.scope}"
                chunk_id = base_id if base_id not in seen_ids else f"{base_id}@L{start}"
                if chunk_id in seen_ids:
                    suffix = 2
                    while f"{chunk_id}_{suffix}" in seen_ids:
                        suffix += 1
                    chunk_id = f"{chunk_id}_{suffix}"
                seen_ids.add(chunk_id)
                
                chunks.append(
                    CodeChunk(
                        id=chunk_id,
                        file_path=ast.file_path,
                        relative_path=rel_path,
                        symbol_id=sym.id,
                        symbol_name=sym.name,
                        symbol_kind=sym_kind_str,
                        start_line=start,
                        end_line=end,
                        context_header=context_header,
                        content=chunk_content,
                        tokens_estimate=tokens_est,
                        language=ast.language,
                    )
                )
                for l in range(start, end + 1):
                    covered_lines.add(l)

            # Emit gap chunks for uncovered non-blank top-level code spans
            if raw_lines:
                gap_start: Optional[int] = None
                total_lines = len(raw_lines)
                for line_no in range(1, total_lines + 2):
                    in_gap = line_no <= total_lines and line_no not in covered_lines
                    if in_gap and gap_start is None:
                        gap_start = line_no
                    elif not in_gap and gap_start is not None:
                        gap_end = line_no - 1
                        gap_content = "\n".join(raw_lines[gap_start - 1 : gap_end])
                        if gap_content.strip():
                            gap_id = f"chunk::{ast.file_path}::lines_{gap_start}_{gap_end}"
                            chunks.append(
                                CodeChunk(
                                    id=gap_id,
                                    file_path=ast.file_path,
                                    relative_path=rel_path,
                                    start_line=gap_start,
                                    end_line=gap_end,
                                    context_header=f"File: {rel_path} | Module: {mod_name} | Lines: {gap_start}-{gap_end}",
                                    content=gap_content,
                                    tokens_estimate=len(gap_content.split()),
                                    language=ast.language,
                                )
                            )
                        gap_start = None
                    
        else:
            # File without explicit symbols (e.g. configuration or simple script)
            content = ast.raw_content or ""
            if not content.strip():
                return chunks
            end_line = max(1, len(raw_lines) or ast.line_count)
            chunks.append(
                CodeChunk(
                    id=f"chunk::{ast.file_path}::whole",
                    file_path=ast.file_path,
                    relative_path=rel_path,
                    start_line=1,
                    end_line=end_line,
                    context_header=f"File: {rel_path} | Module: {mod_name}",
                    content=content,
                    tokens_estimate=len(content.split()),
                    language=ast.language,
                )
            )
            
        return chunks
