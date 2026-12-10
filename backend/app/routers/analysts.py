"""FastAPI router for Phase 11: Autonomous Software Analysts Hub."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.analysts import (
    ANALYST_CATALOG,
    AnalystsHubReport,
    AnalystsRunRequest,
    AutonomousAnalystsHub,
)
from app.state import app_state

router = APIRouter(prefix="/api/analysts", tags=["Autonomous Analysts"])


@router.get("/catalog")
def get_analysts_catalog():
    return {"analysts": ANALYST_CATALOG}


@router.post("/run", response_model=AnalystsHubReport)
def run_autonomous_analysts(request: AnalystsRunRequest):
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository loaded.")
    hub = AutonomousAnalystsHub(app_state.scanner, memory_store=app_state.get_memory_store())
    return hub.run(request)
