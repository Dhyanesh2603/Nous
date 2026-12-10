"""FastAPI router for Phase 8: Repository Memory System."""

from __future__ import annotations

from typing import Optional
from fastapi import APIRouter, HTTPException, Query

from app.memory.miner import DevelopmentMemoryMiner
from app.memory.models import (
    MemoryCreateRequest,
    MemoryMineReport,
    MemoryRecord,
    MemorySearchRequest,
    MemorySearchResponse,
    MemoryType,
    MemoryUpdateRequest,
)
from app.memory.store import RepositoryMemoryStore
from app.state import app_state

router = APIRouter(prefix="/api/memory", tags=["Repository Memory"])


def _get_store() -> RepositoryMemoryStore:
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository loaded.")
    base_dir = getattr(app_state.scanner.search_engine, "root_dir", app_state.scanner.root_dir)
    return RepositoryMemoryStore(base_dir)


@router.get("")
def list_memories(
    memory_type: Optional[MemoryType] = Query(None),
    file: Optional[str] = Query(None),
    symbol: Optional[str] = Query(None),
):
    store = _get_store()
    records = store.list_all(
        memory_type=memory_type,
        file_filter=file,
        symbol_filter=symbol,
    )
    return {
        "stats": store.stats(),
        "total": len(records),
        "memories": [r.model_dump() for r in records],
    }


@router.post("", response_model=MemoryRecord)
def create_memory(request: MemoryCreateRequest):
    store = _get_store()
    return store.add(request)


@router.post("/search", response_model=MemorySearchResponse)
def search_memories(request: MemorySearchRequest):
    store = _get_store()
    hits = store.search(
        query=request.query,
        memory_type=request.memory_type,
        files=request.files,
        symbols=request.symbols,
        limit=request.limit,
    )
    return MemorySearchResponse(
        query=request.query,
        total_matches=len(hits),
        results=hits,
    )


@router.post("/mine", response_model=MemoryMineReport)
def mine_repository_memories():
    store = _get_store()
    miner = DevelopmentMemoryMiner(app_state.scanner, store)
    return miner.mine()


@router.get("/{memory_id}", response_model=MemoryRecord)
def get_memory(memory_id: str):
    store = _get_store()
    rec = store.get(memory_id)
    if rec is None:
        raise HTTPException(status_code=404, detail=f"Memory not found: {memory_id}")
    return rec


@router.put("/{memory_id}", response_model=MemoryRecord)
def update_memory(memory_id: str, request: MemoryUpdateRequest):
    store = _get_store()
    updated = store.update(memory_id, request)
    if updated is None:
        raise HTTPException(status_code=404, detail=f"Memory not found: {memory_id}")
    return updated


@router.delete("/{memory_id}")
def delete_memory(memory_id: str):
    store = _get_store()
    if not store.delete(memory_id):
        raise HTTPException(status_code=404, detail=f"Memory not found: {memory_id}")
    return {"deleted": True, "id": memory_id}
