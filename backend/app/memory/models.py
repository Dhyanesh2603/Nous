"""Data models for Phase 8: Repository Memory System."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal, Optional
import uuid

from pydantic import BaseModel, Field

MemoryType = Literal["architecture", "decision", "bug", "development"]
MemorySource = Literal["user", "agent", "auto_mined"]


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat()


class MemoryRecord(BaseModel):
    """A durable repository memory item persisted under ``.nous/memory/``."""

    id: str = Field(default_factory=lambda: f"mem_{uuid.uuid4().hex[:12]}")
    memory_type: MemoryType = "decision"
    title: str
    content: str
    rationale: Optional[str] = None
    alternatives: list[str] = Field(default_factory=list)
    tradeoffs: list[str] = Field(default_factory=list)
    root_cause: Optional[str] = None
    fix_summary: Optional[str] = None
    linked_files: list[str] = Field(default_factory=list)
    linked_symbols: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    source: MemorySource = "user"
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    fingerprint: Optional[str] = None
    metadata: dict[str, Any] = Field(default_factory=dict)
    created_at: str = Field(default_factory=utc_now_iso)
    updated_at: str = Field(default_factory=utc_now_iso)

    def searchable_text(self) -> str:
        parts = [
            self.memory_type,
            self.title,
            self.content,
            self.rationale or "",
            " ".join(self.alternatives),
            " ".join(self.tradeoffs),
            self.root_cause or "",
            self.fix_summary or "",
            " ".join(self.linked_files),
            " ".join(self.linked_symbols),
            " ".join(self.tags),
        ]
        return "\n".join(p for p in parts if p)


class MemoryCreateRequest(BaseModel):
    memory_type: MemoryType = "decision"
    title: str = Field(..., min_length=1, max_length=240)
    content: str = Field(..., min_length=1)
    rationale: Optional[str] = None
    alternatives: list[str] = Field(default_factory=list)
    tradeoffs: list[str] = Field(default_factory=list)
    root_cause: Optional[str] = None
    fix_summary: Optional[str] = None
    linked_files: list[str] = Field(default_factory=list)
    linked_symbols: list[str] = Field(default_factory=list)
    tags: list[str] = Field(default_factory=list)
    source: MemorySource = "user"
    confidence: float = Field(default=1.0, ge=0.0, le=1.0)
    metadata: dict[str, Any] = Field(default_factory=dict)


class MemoryUpdateRequest(BaseModel):
    memory_type: Optional[MemoryType] = None
    title: Optional[str] = Field(default=None, min_length=1, max_length=240)
    content: Optional[str] = Field(default=None, min_length=1)
    rationale: Optional[str] = None
    alternatives: Optional[list[str]] = None
    tradeoffs: Optional[list[str]] = None
    root_cause: Optional[str] = None
    fix_summary: Optional[str] = None
    linked_files: Optional[list[str]] = None
    linked_symbols: Optional[list[str]] = None
    tags: Optional[list[str]] = None
    confidence: Optional[float] = Field(default=None, ge=0.0, le=1.0)


class MemorySearchRequest(BaseModel):
    query: str = ""
    memory_type: Optional[MemoryType] = None
    files: list[str] = Field(default_factory=list)
    symbols: list[str] = Field(default_factory=list)
    limit: int = Field(default=10, ge=1, le=50)


class MemoryQueryResult(BaseModel):
    record: MemoryRecord
    score: float
    match_reason: str


class MemorySearchResponse(BaseModel):
    query: str
    total_matches: int
    results: list[MemoryQueryResult] = Field(default_factory=list)


class MemoryMineReport(BaseModel):
    added_count: int
    skipped_existing: int
    total_memories: int
    sources_scanned: dict[str, int] = Field(default_factory=dict)
    added_ids: list[str] = Field(default_factory=list)
