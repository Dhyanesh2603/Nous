import re
from fastapi import APIRouter, HTTPException

from app.state import app_state
from app.analysis.pr_analyzer import PRImpactAnalyzer, PRImpactReport

router = APIRouter(prefix="/api/analysis", tags=["PR Impact Analyzer"])

_SAFE_GIT_REF_RE = re.compile(r"^[A-Za-z0-9._/\-~^@{}]+$")


def _validate_git_ref(ref: str) -> str:
    cleaned = ref.strip()
    if not cleaned or cleaned.startswith("-") or not _SAFE_GIT_REF_RE.fullmatch(cleaned) or ".." in cleaned:
        raise HTTPException(status_code=400, detail="Invalid git reference for 'diff_target'.")
    return cleaned


@router.get("/pr-impact", response_model=PRImpactReport)
def get_pr_impact(diff_target: str = "HEAD~1"):
    """Calculates PR change blast radius, affected call chains, risk level, and suggested reviewers."""
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository currently loaded")

    safe_target = _validate_git_ref(diff_target)
    analyzer = PRImpactAnalyzer(scanner=app_state.scanner)
    return analyzer.analyze(diff_target=safe_target)
