"""Data models for Phase 11: Autonomous Software Analysts Hub."""

from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

AnalystName = Literal["architecture", "security", "performance", "refactoring", "testing"]
SeverityLevel = Literal["critical", "high", "medium", "low"]
ShipVerdict = Literal["PASS", "WARN", "BLOCK"]


class AnalystFinding(BaseModel):
    id: str
    analyst: AnalystName
    severity: SeverityLevel
    title: str
    description: str
    relative_path: Optional[str] = None
    line_number: Optional[int] = None
    symbol_name: Optional[str] = None
    remediation: str = ""
    metadata: dict[str, Any] = Field(default_factory=dict)


class AnalystVerdict(BaseModel):
    analyst: AnalystName
    display_name: str
    score: int = Field(ge=0, le=100)
    grade: str
    status: ShipVerdict
    findings_count: int
    critical_count: int
    high_count: int
    summary: str
    findings: list[AnalystFinding] = Field(default_factory=list)
    elapsed_ms: float = 0.0
    degraded: bool = False
    errors: list[str] = Field(default_factory=list)


class AnalystsRunRequest(BaseModel):
    analysts: Optional[list[AnalystName]] = None
    scope_files: list[str] = Field(default_factory=list)
    record_to_memory: bool = False


class AnalystsHubReport(BaseModel):
    scope_mode: Literal["full_repo", "scoped"]
    scope_files: list[str] = Field(default_factory=list)
    overall_score: int = Field(ge=0, le=100)
    overall_grade: str
    ship_verdict: ShipVerdict
    total_findings: int
    critical_count: int
    high_count: int
    analysts: list[AnalystVerdict] = Field(default_factory=list)
    top_blockers: list[AnalystFinding] = Field(default_factory=list)
    memories_recorded: int = 0
    elapsed_ms: float = 0.0
