from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any, Literal

from app.state import app_state
from app.analysis.ripple_simulator import RippleSimulatorEngine, RippleSimulationReport

router = APIRouter(prefix="/api/analysis/ripple", tags=["Ripple Effect Simulator"])


class RippleSimulateRequest(BaseModel):
    target_id: str = Field(..., min_length=1, description="Target file path or symbol ID to mutate")
    target_type: Literal["file", "symbol"] = Field("file", description="'file' or 'symbol'")
    change_type: Literal["breaking", "behavioral", "additive"] = Field(
        "breaking", description="'breaking' (signature), 'behavioral' (logic), 'additive' (non-breaking)"
    )


class RippleExplainRequest(BaseModel):
    target_id: str = Field(..., min_length=1, description="Target symbol name, symbol ID, or file path to explain")
    change_type: Literal["breaking", "behavioral", "additive"] = Field(
        "breaking", description="'breaking', 'behavioral', or 'additive'"
    )
    use_llm: bool = Field(False, description="Whether to synthesize explanation with configured LLM")


@router.get("/targets")
def get_ripple_targets():
    """Returns top candidate files and central symbols suitable for ripple effect simulation."""
    if not app_state.scanner:
        return {"targets": []}
    engine = RippleSimulatorEngine(scanner=app_state.scanner)
    return {"targets": engine.get_available_targets()}


@router.post("/simulate", response_model=RippleSimulationReport)
def run_ripple_simulation(request: RippleSimulateRequest):
    """
    Executes a multi-tier failure propagation simulation (Level 1, Level 2, Level 3 Ingress Routes)
    and computes contract breaking risk scores.
    """
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository loaded in scanner")

    engine = RippleSimulatorEngine(scanner=app_state.scanner)
    try:
        return engine.simulate(
            target_id=request.target_id,
            target_type=request.target_type,
            change_type=request.change_type,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ripple simulation failed: {str(e)}")


@router.post("/explain")
def explain_ripple_impact(request: RippleExplainRequest) -> Dict[str, Any]:
    """
    Runs the multi-step Agentic Q&A layer to explain the ripple effect / blast radius
    of changing ``target_id``, returning grounded citations and a visible retrieval trace.
    """
    service = app_state.get_retrieval_service()
    if service is None:
        raise HTTPException(status_code=400, detail="No repository loaded in scanner")
    try:
        return service.explain_ripple(
            target_id=request.target_id,
            change_type=request.change_type,
            use_llm=request.use_llm,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
