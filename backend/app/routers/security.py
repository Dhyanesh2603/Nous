from fastapi import APIRouter, HTTPException
from app.state import app_state
from app.analysis.security_scanner import SecurityScanner, SecurityAuditReport

router = APIRouter(prefix="/api/security", tags=["Security"])


@router.get("/audit", response_model=SecurityAuditReport)
def get_security_audit():
    if not app_state.current_repo_path:
        raise HTTPException(status_code=400, detail="No repository currently loaded.")

    scanner = SecurityScanner(app_state.current_repo_path)
    return scanner.audit()
