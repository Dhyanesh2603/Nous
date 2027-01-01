import os
from pathlib import Path
from fastapi import APIRouter, HTTPException, Query
from typing import Optional
from pydantic import BaseModel

from app.state import app_state
from app.config import settings

router = APIRouter(prefix="/api/files", tags=["Files"])


class FileContentResponse(BaseModel):
    file_path: str
    relative_path: str
    language: str
    content: str
    total_lines: int
    start_line: Optional[int] = None
    end_line: Optional[int] = None


def _slice_lines(content: str, start_line: Optional[int], end_line: Optional[int]) -> str:
    if start_line is None and end_line is None:
        return content
    lines = content.splitlines(keepends=True)
    start_idx = (start_line - 1) if start_line is not None else 0
    end_idx = end_line if end_line is not None else len(lines)
    return "".join(lines[start_idx:end_idx])


@router.get("/content", response_model=FileContentResponse)
def get_file_content(
    file_path: str = Query(...),
    start_line: Optional[int] = Query(None, ge=1),
    end_line: Optional[int] = Query(None, ge=1),
):
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository loaded.")

    if start_line is not None and end_line is not None and end_line < start_line:
        raise HTTPException(status_code=422, detail="'end_line' must be greater than or equal to 'start_line'.")

    # Find the matching FileAST in loaded repo
    matching_path = None
    ast = None

    if file_path in app_state.scanner.file_asts:
        matching_path = file_path
        ast = app_state.scanner.file_asts[file_path]
    else:
        # Check by relative path
        for p, a in app_state.scanner.file_asts.items():
            if a.relative_path == file_path or a.relative_path.replace("\\", "/") == file_path.replace("\\", "/"):
                matching_path = p
                ast = a
                break

    if not matching_path or not ast:
        # Fallback to direct path check strictly contained within active repository
        root_resolved = Path(app_state.scanner.root_dir).resolve()
        candidate = Path(file_path) if os.path.isabs(file_path) else (root_resolved / file_path)
        try:
            resolved = candidate.resolve()
        except OSError:
            raise HTTPException(status_code=400, detail="Invalid file path.")

        if app_state.scanner.is_single_file:
            is_allowed = resolved == root_resolved
        else:
            is_allowed = resolved.is_relative_to(root_resolved)

        if not is_allowed:
            raise HTTPException(status_code=403, detail="Access denied: path is outside the active repository.")

        if resolved.exists() and resolved.is_file():
            try:
                content = resolved.read_text(encoding="utf-8", errors="replace")
            except PermissionError:
                raise HTTPException(status_code=403, detail="Permission denied reading file.")
            except OSError as exc:
                raise HTTPException(status_code=404, detail=f"Unable to read file: {exc}")
            rel = (
                resolved.name
                if app_state.scanner.is_single_file
                else os.path.relpath(resolved, root_resolved)
            )
            total_lines = len(content.splitlines())
            return FileContentResponse(
                file_path=str(resolved),
                relative_path=rel,
                language=resolved.suffix.lstrip(".").lower() or "text",
                content=_slice_lines(content, start_line, end_line),
                total_lines=total_lines,
                start_line=start_line,
                end_line=end_line,
            )
        raise HTTPException(status_code=404, detail=f"File not found in active repository: {file_path}")

    full_content = ast.raw_content or ""
    return FileContentResponse(
        file_path=matching_path,
        relative_path=ast.relative_path,
        language=ast.language,
        content=_slice_lines(full_content, start_line, end_line),
        total_lines=ast.line_count,
        start_line=start_line,
        end_line=end_line,
    )
