from fastapi import APIRouter, HTTPException, Query
from typing import Optional, Dict, Any

from app.state import app_state
from app.analysis.architecture_drift import (
    ArchitectureDriftAnalyzer,
    ArchitectureDriftReport,
    CleanArchitectureChecker,
    CleanArchitectureReport,
    ArchitectureSynthesisResponse,
    SynthesizedBlueprint,
)
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/analysis", tags=["Architecture Drift Timeline"])


class FixPromptRequest(BaseModel):
    violation_id: Optional[str] = None
    blueprint: Optional[SynthesizedBlueprint] = None


@router.get("/architecture-drift", response_model=ArchitectureDriftReport)
def get_architecture_drift(max_samples: int = Query(12, ge=1, le=100)):
    """Reconstructs architectural drift, modularity trends, and coupling growth across Git history."""
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository currently loaded")

    analyzer = ArchitectureDriftAnalyzer(root_dir=app_state.scanner.root_dir)
    return analyzer.analyze(max_samples=max_samples)


@router.get("/clean-architecture", response_model=CleanArchitectureReport)
def get_clean_architecture_drift():
    """Validates codebase dependencies against Clean Architecture layer rules."""
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository currently loaded")

    checker = CleanArchitectureChecker(scanner=app_state.scanner)
    return checker.check()


@router.get("/drift/synthesize", response_model=ArchitectureSynthesisResponse)
@router.post("/drift/synthesize", response_model=ArchitectureSynthesisResponse)
def synthesize_architecture():
    """Synthesizes active architectural layers and boundary rules from AST graph."""
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository currently loaded")

    checker = CleanArchitectureChecker(scanner=app_state.scanner)
    return checker.synthesize_blueprint()


@router.post("/drift-fix-prompt")
@router.post("/drift/fix-prompt")
def generate_drift_fix_prompt(req: FixPromptRequest):
    """Generates an automated AI refactoring prompt for a violation or custom blueprint."""
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository currently loaded")

    checker = CleanArchitectureChecker(scanner=app_state.scanner)

    if req.blueprint:
        return checker.generate_blueprint_fix_prompt(req.blueprint)

    if req.violation_id:
        violation = None
        if hasattr(checker, "find_violation"):
            violation = checker.find_violation(req.violation_id)
        else:
            report = checker.check()
            violation = next((v for v in report.violations if v.id == req.violation_id), None)
        if violation is not None:
            prompt = checker.generate_fix_prompt(violation)
            return {"prompt": prompt, "violation": violation}
        raise HTTPException(status_code=404, detail="Violation ID not found")

    raise HTTPException(status_code=400, detail="Either violation_id or blueprint must be provided")


