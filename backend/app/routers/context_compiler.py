"""FastAPI router for Phase 9: Context Compiler Engine."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.context_compiler import (
    TASK_BUDGET_PROFILES,
    TASK_TYPE_DESCRIPTIONS,
    CompiledContextPackage,
    ContextCompileRequest,
    ContextCompiler,
)
from app.state import app_state

router = APIRouter(prefix="/api/context", tags=["Context Compiler"])


@router.get("/task-types")
def list_task_types():
    return {
        "task_types": [
            {
                "id": task_type,
                "description": TASK_TYPE_DESCRIPTIONS[task_type],
                "budget_profile": TASK_BUDGET_PROFILES[task_type],
            }
            for task_type in TASK_BUDGET_PROFILES
        ]
    }


@router.post("/compile", response_model=CompiledContextPackage)
def compile_context(request: ContextCompileRequest):
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository loaded.")
    compiler = ContextCompiler(
        app_state.scanner,
        memory_store=app_state.get_memory_store(),
        retrieval_service=app_state.get_retrieval_service(),
    )
    return compiler.compile(request)
