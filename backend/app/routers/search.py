from typing import Any, Dict, Literal, Optional

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.retrieval.query_dsl import DSLParseError
from app.retrieval.service import RetrievalService
from app.search.hybrid_search import SearchResponse
from app.state import app_state

router = APIRouter(prefix="/api/search", tags=["Search"])


def _get_retrieval_service() -> RetrievalService:
    svc = app_state.get_retrieval_service()
    if svc is None:
        raise HTTPException(status_code=400, detail="No repository loaded.")
    return svc


class HybridSearchRequest(BaseModel):
    query: str = Field(..., description="Natural-language or keyword search query")
    method: str = Field("rrf", description="Fusion method: 'rrf', 'linear', or 'lexical'")
    limit: int = Field(10, ge=1, le=100)
    context_file: Optional[str] = Field(None, description="Optional anchor file path for graph proximity")
    context_symbol: Optional[str] = Field(None, description="Optional anchor symbol ID or name")
    kind: Optional[str] = Field(None, description="Optional symbol kind filter")


class DSLSearchRequest(BaseModel):
    query: str = Field(..., description="Structured DSL query (e.g. 'calls:decode_token lang:py')")
    limit: int = Field(20, ge=1, le=100)


class SmartQueryRequest(BaseModel):
    query: str = Field(..., description="Structured DSL query or natural-language query")
    method: str = Field("rrf", description="Fusion method when routed to hybrid search")
    limit: int = Field(10, ge=1, le=100)
    context_file: Optional[str] = Field(None)
    context_symbol: Optional[str] = Field(None)
    kind: Optional[str] = Field(None)


class AgentAskRequest(BaseModel):
    question: str = Field(..., description="Natural-language codebase question")
    max_steps: int = Field(5, ge=1, le=10)
    use_llm: bool = Field(True, description="Whether to synthesize with configured LLM if available")


class IndexUpdateRequest(BaseModel):
    mode: Literal["auto", "fs", "git"] = Field("auto", description="Change detection mode: 'auto', 'fs', or 'git'")
    auto_compact: bool = Field(True)


class IndexEmbedRequest(BaseModel):
    provider: Literal["auto", "fastembed", "hashing", "api"] = Field(
        "auto", description="Embedding provider: 'auto', 'fastembed', 'hashing', or 'api'"
    )


@router.get("", response_model=SearchResponse)
def search_codebase(
    q: str = Query("", description="Search term"),
    limit: int = Query(20, ge=1, le=100),
    kind: Optional[str] = Query(None),
):
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository loaded.")

    if not q or not q.strip():
        return SearchResponse(query=q, total_matches=0, results=[])

    return app_state.scanner.search_engine.search(q, limit=limit, kind_filter=kind)


@router.post("/hybrid")
def hybrid_search_endpoint(request: HybridSearchRequest) -> Dict[str, Any]:
    service = _get_retrieval_service()
    try:
        return service.hybrid_search(
            query=request.query,
            method=request.method,
            limit=request.limit,
            context_file=request.context_file,
            context_symbol=request.context_symbol,
            kind=request.kind,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.post("/dsl")
def dsl_search_endpoint(request: DSLSearchRequest):
    service = _get_retrieval_service()
    try:
        return service.dsl_search(query=request.query, limit=request.limit)
    except DSLParseError as exc:
        return JSONResponse(
            status_code=422,
            content={"detail": str(exc), "position": exc.position},
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/query")
def smart_query_endpoint(request: SmartQueryRequest):
    service = _get_retrieval_service()
    try:
        return service.smart_query(
            query=request.query,
            method=request.method,
            limit=request.limit,
            context_file=request.context_file,
            context_symbol=request.context_symbol,
            kind=request.kind,
        )
    except DSLParseError as exc:
        return JSONResponse(
            status_code=422,
            content={"detail": str(exc), "position": exc.position},
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.post("/ask")
def ask_codebase_endpoint(request: AgentAskRequest) -> Dict[str, Any]:
    service = _get_retrieval_service()
    try:
        return service.ask(
            question=request.question,
            max_steps=request.max_steps,
            use_llm=request.use_llm,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.get("/index/status")
def index_status_endpoint() -> Dict[str, Any]:
    service = _get_retrieval_service()
    try:
        return service.index_status()
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@router.post("/index/update")
def index_update_endpoint(request: IndexUpdateRequest) -> Dict[str, Any]:
    service = _get_retrieval_service()
    try:
        return service.incremental_update(
            mode=request.mode,
            auto_compact=request.auto_compact,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))


@router.post("/index/embed")
def index_embed_endpoint(request: IndexEmbedRequest) -> Dict[str, Any]:
    service = _get_retrieval_service()
    try:
        return service.build_semantic_index(provider=request.provider)
    except RuntimeError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc))
