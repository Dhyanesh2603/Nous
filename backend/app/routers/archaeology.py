import os
from pathlib import Path
from fastapi import APIRouter, HTTPException, Query
from typing import List, Optional, Dict, Any

from app.state import app_state
from app.analysis.archaeology import ArchaeologyEngine, ArchaeologyResponse, LegacyFlagItem, LegacyFlagDetector

router = APIRouter(prefix="/api/archaeology", tags=["Code Archaeology"])


def _resolve_repo_file(raw_path: str) -> str:
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No active repository loaded in scanner")
    root_resolved = Path(app_state.scanner.root_dir).resolve()
    candidate = Path(raw_path) if os.path.isabs(raw_path) else (root_resolved / raw_path)
    try:
        resolved = candidate.resolve()
    except OSError:
        raise HTTPException(status_code=400, detail="Invalid file path")

    if app_state.scanner.is_single_file:
        is_allowed = resolved == root_resolved
    else:
        is_allowed = resolved.is_relative_to(root_resolved)

    if not is_allowed:
        raise HTTPException(status_code=403, detail="Access denied: path is outside the active repository")
    return str(resolved)


@router.get("", response_model=ArchaeologyResponse)
def get_code_origin(
    file: Optional[str] = Query(None, description="Target file path to investigate"),
    symbol: Optional[str] = Query(None, description="Optional symbol/function name in the file")
):
    """
    Answers 'Why does this code exist?' by investigating the historical provenance,
    original author intent, commit evolution, and legacy safety markers.
    """
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No active repository loaded in scanner")

    if file:
        target_file = _resolve_repo_file(file)
    else:
        # Default to first file in scanner
        files = list(app_state.scanner.file_asts.keys())
        if not files:
            raise HTTPException(status_code=404, detail="No source files in active repository")
        target_file = files[0]

    engine = ArchaeologyEngine(scanner=app_state.scanner)
    return engine.investigate(target_file, symbol_name=symbol)


@router.get("/legacy-flags", response_model=List[LegacyFlagItem])
def get_legacy_flags(
    file_path: Optional[str] = Query(None, description="Optional specific file to scan")
):
    """
    Scans source files for technical debt and legacy flags (#TODO, #FIXME, #HACK, #LEGACY, #DO NOT REMOVE).
    """
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No active repository loaded in scanner")

    detector = LegacyFlagDetector()
    scan_root = app_state.scanner.base_dir if app_state.scanner.is_single_file else app_state.scanner.root_dir
    if file_path:
        safe_path = _resolve_repo_file(file_path)
        return detector.scan_file(safe_path, repo_root=scan_root)
    
    file_paths = [
        k if os.path.isabs(k) else os.path.join(scan_root, k)
        for k in app_state.scanner.file_asts.keys()
    ]
    return detector.scan_repo(scan_root, file_list=file_paths)


@router.get("/files")
def get_archaeology_files():
    """
    Returns list of all source files available for archaeology inspection.
    """
    if not app_state.scanner:
        return {"files": []}
    
    files = list(app_state.scanner.file_asts.keys())
    return {"files": sorted(files)}
