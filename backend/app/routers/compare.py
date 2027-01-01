import re
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from app.state import app_state
from app.analysis.repo_diff import RepoDiffEngine, ArchitectureDiffReport

router = APIRouter(prefix="/api/compare", tags=["Compare"])

_SAFE_GIT_REF_RE = re.compile(r"^[A-Za-z0-9._/\-~^@{}]+$")


def _validate_git_ref(ref: str, field_name: str) -> str:
    cleaned = ref.strip()
    if not cleaned or cleaned.startswith("-") or not _SAFE_GIT_REF_RE.fullmatch(cleaned) or ".." in cleaned:
        raise HTTPException(status_code=400, detail=f"Invalid git reference for '{field_name}'.")
    return cleaned


class DiffCompareRequest(BaseModel):
    base_ref: str = "HEAD~1"
    target_ref: str = "HEAD"


@router.post("/diff", response_model=ArchitectureDiffReport)
def compare_repository_diff(req: DiffCompareRequest):
    if not app_state.current_repo_path:
        raise HTTPException(status_code=400, detail="No repository currently loaded.")

    base_ref = _validate_git_ref(req.base_ref, "base_ref")
    target_ref = _validate_git_ref(req.target_ref, "target_ref")

    engine = RepoDiffEngine(app_state.current_repo_path)
    return engine.compare(base_ref, target_ref)
