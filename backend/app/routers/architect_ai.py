import os
from pathlib import Path
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any

from app.state import app_state
from app.ai.llm_client import LLMClient
from app.analysis.architect_ai import ArchitectAIEngine, ArchitectAIResponse

router = APIRouter(prefix="/api/ai", tags=["Architect AI"])

_ALLOWED_PROVIDERS = {"nvidia", "deepseek", "openai", "anthropic", "gemini"}


def _reject_env_unsafe(value: str, field_name: str) -> str:
    cleaned = value.strip()
    if not cleaned or any(ch in cleaned for ch in ("\r", "\n", '"', "\x00")):
        raise HTTPException(status_code=400, detail=f"Invalid characters in '{field_name}'.")
    return cleaned


class SetKeyRequest(BaseModel):
    provider: str = Field(..., description="Provider name e.g. nvidia, deepseek, openai, anthropic, gemini")
    api_key: str = Field(..., description="API key to configure")
    model: Optional[str] = Field(None, description="Optional default model identifier")


class ArchitectAIQueryRequest(BaseModel):
    query: str = Field(..., description="Natural language question regarding codebase architecture or flow")
    provider: Optional[str] = Field(None, description="Requested provider: nvidia, deepseek, openai, anthropic, gemini, ollama, offline")
    model: Optional[str] = Field(None, description="Specific model identifier")
    api_key: Optional[str] = Field(None, description="Optional per-request API key")
    focus_node_id: Optional[str] = Field(None, description="Optional target file or symbol ID to focus on")


@router.get("/status")
def get_ai_status():
    """Returns availability and active status of all configured AI providers."""
    client = LLMClient()
    return client.get_available_providers()


@router.post("/set-key")
def configure_api_key(req: SetKeyRequest):
    """Dynamically sets an API key in-memory and saves it to local environment."""
    provider = req.provider.strip().lower()
    if provider not in _ALLOWED_PROVIDERS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported provider '{req.provider}'. Allowed: {sorted(_ALLOWED_PROVIDERS)}",
        )
    api_key = _reject_env_unsafe(req.api_key, "api_key")
    model = _reject_env_unsafe(req.model, "model") if req.model is not None else None

    client = LLMClient()
    client.set_api_key(provider, api_key)

    updates: Dict[str, str] = {}
    key_var = "NVIDIA_API_KEY" if provider in ("nvidia", "deepseek") else f"{provider.upper()}_API_KEY"
    updates[key_var] = api_key
    if model and provider in ("nvidia", "deepseek"):
        os.environ["NVIDIA_MODEL"] = model
        updates["NVIDIA_MODEL"] = model

    # Persist to .env in repository root
    env_path = Path(__file__).resolve().parents[3] / ".env"
    try:
        lines = env_path.read_text(encoding="utf-8").splitlines() if env_path.exists() else []
        remaining = dict(updates)
        new_lines: List[str] = []
        for line in lines:
            matched_var = next((var for var in remaining if line.startswith(f"{var}=")), None)
            if matched_var:
                new_lines.append(f'{matched_var}="{remaining.pop(matched_var)}"')
            else:
                new_lines.append(line)
        for var, val in remaining.items():
            new_lines.append(f'{var}="{val}"')
        env_path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")
    except OSError as exc:
        raise HTTPException(status_code=500, detail=f"API key updated in memory, but failed to persist to .env: {exc}")

    return {
        "status": "success",
        "provider": provider,
        "active_status": client.get_available_providers(),
    }


@router.get("/suggested-questions")
def get_suggested_questions():
    """Returns smart contextual architecture questions tailored to the loaded repository."""
    if not app_state.scanner:
        return {
            "questions": [
                "Explain the overall system architecture and primary entry points.",
                "How does data flow from API requests to the persistence layer?",
                "What are the most coupled modules and critical bottleneck files?",
            ]
        }
    engine = ArchitectAIEngine(scanner=app_state.scanner)
    return {"questions": engine.get_suggested_questions()}


@router.post("/architect-query", response_model=ArchitectAIResponse)
def execute_architect_query(request: ArchitectAIQueryRequest):
    """
    Executes a Graph-Augmented Retrieval query against the repository's ASTs and call graphs.
    Returns structured explanation, step-by-step execution path, and Mermaid sequence diagram.
    """
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository currently loaded in scanner")

    engine = ArchitectAIEngine(scanner=app_state.scanner)
    try:
        return engine.ask(
            query=request.query,
            provider=request.provider,
            model=request.model,
            focus_node_id=request.focus_node_id,
            api_key=request.api_key,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Architect AI query failed: {str(e)}")
