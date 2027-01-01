from fastapi import APIRouter, HTTPException
from app.state import app_state
from app.analysis.code_reviewer import CodeReviewerEngine, CodeReviewReport

router = APIRouter(prefix="/api/review", tags=["Review"])


@router.get("/audit", response_model=CodeReviewReport)
def get_code_review_audit():
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository currently loaded.")

    reviewer = CodeReviewerEngine(app_state.scanner)
    return reviewer.run_review()
