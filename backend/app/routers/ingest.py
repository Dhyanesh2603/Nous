import ipaddress
import os
import re
import shutil
import stat
import uuid
import zipfile
from pathlib import Path
from typing import Optional, List
from urllib.parse import urlparse
from fastapi import APIRouter, HTTPException, BackgroundTasks, UploadFile, File, Form
from pydantic import BaseModel

from app.state import app_state
from app.config import settings
from app.git_cloner import GitCloner

router = APIRouter(prefix="/api/ingest", tags=["Ingest"])
git_cloner = GitCloner()

_ALLOWED_GIT_SCHEMES = {"http", "https", "ssh"}
_SAFE_BRANCH_RE = re.compile(r"^[A-Za-z0-9._/\-]+$")
_SCP_GIT_RE = re.compile(r"^git@[A-Za-z0-9._\-]+:[A-Za-z0-9._/\-]+$")

MAX_ZIP_UPLOAD_BYTES = 100 * 1024 * 1024  # 100 MB
MAX_ZIP_ENTRIES = 10_000
MAX_ZIP_UNCOMPRESSED_BYTES = 500 * 1024 * 1024  # 500 MB
_COPY_CHUNK_SIZE = 64 * 1024


def _validate_git_url(raw_url: str) -> str:
    trimmed = raw_url.strip()
    if not trimmed or trimmed.startswith("-") or any(c.isspace() or ord(c) < 32 for c in trimmed):
        raise HTTPException(status_code=400, detail="Invalid git repository URL.")
    if not git_cloner.is_git_url(trimmed):
        raise HTTPException(status_code=400, detail="Unsupported git repository URL.")

    if trimmed.startswith("git@"):
        if not _SCP_GIT_RE.fullmatch(trimmed):
            raise HTTPException(status_code=400, detail="Invalid SSH git URL.")
        return trimmed

    normalized = git_cloner.normalize_url(trimmed)
    parsed = urlparse(normalized)
    if parsed.scheme.lower() not in _ALLOWED_GIT_SCHEMES or not parsed.hostname:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported git URL scheme '{parsed.scheme}'. Allowed: http, https, ssh, or git@.",
        )
    host = parsed.hostname
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_link_local:
            raise HTTPException(status_code=400, detail="Refusing link-local git host.")
    except ValueError:
        pass
    return trimmed


def _validate_git_branch(branch: Optional[str]) -> Optional[str]:
    if branch is None:
        return None
    cleaned = branch.strip()
    if not cleaned:
        return None
    if cleaned.startswith("-") or ".." in cleaned or not _SAFE_BRANCH_RE.fullmatch(cleaned):
        raise HTTPException(status_code=400, detail="Invalid git branch name.")
    return cleaned


def _save_upload_limited(src, dest: Path, max_bytes: int) -> int:
    total = 0
    with open(dest, "wb") as buffer:
        while True:
            chunk = src.read(_COPY_CHUNK_SIZE)
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                raise HTTPException(
                    status_code=413,
                    detail=f"Uploaded file exceeds maximum allowed size ({max_bytes} bytes).",
                )
            buffer.write(chunk)
    return total


class IngestRequest(BaseModel):
    path: Optional[str] = None
    git_url: Optional[str] = None
    branch: Optional[str] = None


class IngestSampleRequest(BaseModel):
    sample_id: str  # 'python_project' or 'ts_project' or 'nous_self'


@router.post("")
def ingest_repository(req: IngestRequest):
    # 1. Handle Remote Git Repository URL
    if req.git_url or (req.path and git_cloner.is_git_url(req.path)):
        url_to_clone = _validate_git_url(req.git_url or req.path or "")
        safe_branch = _validate_git_branch(req.branch)
        # Release open Windows mmap handles if currently scanning a previously cloned repo
        if app_state.current_repo_path:
            try:
                if Path(app_state.current_repo_path).resolve().is_relative_to(git_cloner.cache_dir.resolve()):
                    app_state.reset()
            except OSError:
                pass
        try:
            cloned_dir, repo_name = git_cloner.clone_repository(url_to_clone, branch=safe_branch)
            stats = app_state.load_repository(cloned_dir)
            return {
                "status": "success",
                "mode": "git_clone",
                "git_url": url_to_clone,
                "repo_name": repo_name,
                "local_path": cloned_dir,
                "stats": stats,
            }
        except Exception as e:
            raise HTTPException(status_code=400, detail=f"Git clone error: {str(e)}")

    # 2. Handle Local File / Directory Path
    if not req.path:
        raise HTTPException(status_code=400, detail="Either 'path' or 'git_url' must be provided.")

    if not os.path.exists(req.path):
        raise HTTPException(status_code=400, detail=f"Local path does not exist: {req.path}")

    try:
        stats = app_state.load_repository(req.path)
    except (ValueError, OSError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {
        "status": "success",
        "mode": "single_file" if os.path.isfile(req.path) else "local_dir",
        "local_path": req.path,
        "stats": stats,
    }


@router.post("/zip")
def upload_and_ingest_zip(file: UploadFile = File(...)):
    if not file.filename or not file.filename.lower().endswith(".zip"):
        raise HTTPException(status_code=400, detail="Uploaded file must be a valid .zip archive.")

    safe_stem = Path(file.filename).stem.replace("..", "_").strip(". /\\") or "archive"
    cache_root = (Path(__file__).resolve().parent.parent.parent / ".cloned_repos").resolve()
    cache_dir = (cache_root / f"zip_{safe_stem}_{uuid.uuid4().hex[:8]}").resolve()
    if not cache_dir.is_relative_to(cache_root):
        raise HTTPException(status_code=400, detail="Invalid archive filename.")

    cache_dir.mkdir(parents=True, exist_ok=True)
    temp_zip = cache_dir / "temp_archive.zip"
    try:
        _save_upload_limited(file.file, temp_zip, MAX_ZIP_UPLOAD_BYTES)

        # Extract safely with containment, symlink skip, entry count, and uncompressed byte limits
        with zipfile.ZipFile(temp_zip, "r") as zip_ref:
            infos = zip_ref.infolist()
            if len(infos) > MAX_ZIP_ENTRIES:
                raise HTTPException(
                    status_code=400,
                    detail=f"Zip archive contains too many entries (limit: {MAX_ZIP_ENTRIES}).",
                )
            total_extracted = 0
            for info in infos:
                mode = (info.external_attr >> 16) & 0o170000
                if mode == stat.S_IFLNK:
                    continue
                norm_member = info.filename.replace("\\", "/")
                if norm_member.startswith("/") or ".." in norm_member.split("/"):
                    continue
                dest = (cache_dir / norm_member).resolve()
                if not dest.is_relative_to(cache_dir) or dest == cache_dir:
                    continue
                if info.is_dir():
                    dest.mkdir(parents=True, exist_ok=True)
                    continue
                dest.parent.mkdir(parents=True, exist_ok=True)
                with zip_ref.open(info, "r") as src, open(dest, "wb") as out:
                    while True:
                        chunk = src.read(_COPY_CHUNK_SIZE)
                        if not chunk:
                            break
                        total_extracted += len(chunk)
                        if total_extracted > MAX_ZIP_UNCOMPRESSED_BYTES:
                            raise HTTPException(
                                status_code=413,
                                detail=f"Extracted archive exceeds maximum allowed size ({MAX_ZIP_UNCOMPRESSED_BYTES} bytes).",
                            )
                        out.write(chunk)

        if temp_zip.exists():
            temp_zip.unlink()
    except HTTPException:
        shutil.rmtree(cache_dir, ignore_errors=True)
        raise
    except Exception as e:
        shutil.rmtree(cache_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail=f"Failed to extract zip archive: {str(e)}")

    # Unwrap only if the zip contains exactly one top-level directory and no root-level files
    extracted_dirs = [p for p in cache_dir.iterdir() if p.is_dir() and not p.name.startswith(".")]
    extracted_files = [p for p in cache_dir.iterdir() if p.is_file() and not p.name.startswith(".")]
    target_scan_dir = extracted_dirs[0] if (len(extracted_dirs) == 1 and not extracted_files) else cache_dir

    try:
        stats = app_state.load_repository(str(target_scan_dir.resolve()))
    except (ValueError, OSError) as exc:
        shutil.rmtree(cache_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail=str(exc))
    return {
        "status": "success",
        "mode": "zip_archive",
        "filename": file.filename,
        "local_path": str(target_scan_dir.resolve()),
        "stats": stats,
    }


@router.post("/file-upload")
def upload_and_ingest_file(file: UploadFile = File(...)):
    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename provided.")

    upload_root = (Path(__file__).resolve().parent.parent.parent / ".file_uploads").resolve()
    upload_dir = (upload_root / uuid.uuid4().hex[:8]).resolve()
    upload_dir.mkdir(parents=True, exist_ok=True)

    # Reject path traversal by stripping directory components and checking containment
    raw_name = file.filename.replace("\\", "/")
    safe_name = Path(raw_name).name
    if not safe_name or safe_name in (".", "..") or raw_name != safe_name:
        shutil.rmtree(upload_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail="Invalid filename.")

    target_file = (upload_dir / safe_name).resolve()
    if not target_file.is_relative_to(upload_dir):
        shutil.rmtree(upload_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail="Invalid filename path.")
    try:
        _save_upload_limited(file.file, target_file, settings.MAX_FILE_SIZE_BYTES)
    except HTTPException:
        shutil.rmtree(upload_dir, ignore_errors=True)
        raise
    except Exception as e:
        shutil.rmtree(upload_dir, ignore_errors=True)
        raise HTTPException(status_code=500, detail=f"Failed to save uploaded file: {str(e)}")

    try:
        stats = app_state.load_repository(str(target_file))
    except (ValueError, OSError) as exc:
        shutil.rmtree(upload_dir, ignore_errors=True)
        raise HTTPException(status_code=400, detail=str(exc))
    return {
        "status": "success",
        "mode": "single_file",
        "filename": safe_name,
        "local_path": str(target_file),
        "stats": stats,
    }


@router.get("/status")
def get_ingest_status():
    if not app_state.scanner:
        return {
            "is_loaded": False,
            "is_indexing": app_state.is_indexing,
            "current_repo_path": None,
            "is_single_file": False,
            "files_count": 0,
            "symbols_count": 0,
        }

    return {
        "is_loaded": True,
        "is_indexing": app_state.is_indexing,
        "current_repo_path": app_state.current_repo_path,
        "is_single_file": app_state.scanner.is_single_file,
        "files_count": len(app_state.scanner.file_asts),
        "symbols_count": len(app_state.scanner.search_engine.symbols),
        "chunks_count": len(app_state.scanner.search_engine.chunks),
        "modules_count": len(app_state.scanner.graph_store.modules),
    }


@router.post("/reset")
def reset_repository():
    """Clears the currently loaded repository and resets app state."""
    app_state.reset()
    return {"status": "success", "message": "Repository session cleared"}


@router.get("/samples")
def list_samples():
    fixtures_dir = settings.FIXTURES_DIR
    samples = []

    if fixtures_dir.exists():
        for d in fixtures_dir.iterdir():
            if d.is_dir():
                samples.append({
                    "id": d.name,
                    "name": d.name.replace("_", " ").title(),
                    "path": str(d.resolve()),
                })

    # Also allow self-ingestion of Nous itself
    backend_path = settings.BASE_DIR
    samples.append({
        "id": "nous_backend",
        "name": "Nous Backend (Python/Tree-sitter Engine)",
        "path": str(backend_path.resolve()),
    })

    return {"samples": samples}


@router.post("/sample")
def ingest_sample(req: IngestSampleRequest):
    if req.sample_id == "nous_backend":
        target_path = str(settings.BASE_DIR.resolve())
    else:
        fixtures_root = settings.FIXTURES_DIR.resolve()
        candidate = (fixtures_root / req.sample_id).resolve()
        if not candidate.is_relative_to(fixtures_root) or candidate == fixtures_root:
            raise HTTPException(status_code=400, detail=f"Invalid sample ID: '{req.sample_id}'")
        target_path = str(candidate)

    if not os.path.exists(target_path):
        raise HTTPException(status_code=404, detail=f"Sample '{req.sample_id}' not found at {target_path}")

    try:
        stats = app_state.load_repository(target_path)
    except (ValueError, OSError) as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    return {"status": "success", "sample_id": req.sample_id, "stats": stats}


class WatchToggleRequest(BaseModel):
    watch: Optional[bool] = None


@router.post("/watch/toggle")
def toggle_watch_mode(req: Optional[WatchToggleRequest] = None):
    from app.watcher import repo_watcher
    if not app_state.current_repo_path:
        raise HTTPException(status_code=400, detail="No active repository to watch.")

    want_watch = (
        req.watch
        if (req is not None and req.watch is not None)
        else (not repo_watcher.is_watching)
    )

    if want_watch:
        if app_state.scanner and app_state.scanner.is_single_file:
            raise HTTPException(status_code=400, detail="Watch mode is not supported for single-file sessions.")
        if not repo_watcher.is_watching or repo_watcher.watched_path != app_state.current_repo_path:
            repo_watcher.start_watching(app_state.current_repo_path)
        return {"is_watching": True, "watched_path": app_state.current_repo_path}

    if repo_watcher.is_watching:
        repo_watcher.stop_watching()
    return {"is_watching": False, "watched_path": None}


@router.get("/watch/status")
def get_watch_status():
    from app.watcher import repo_watcher
    return {
        "is_watching": repo_watcher.is_watching,
        "watched_path": repo_watcher.watched_path,
    }

