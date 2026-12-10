"""Data models for Phase 9: Context Compiler Engine."""

from __future__ import annotations

from typing import Any, Literal, Optional
from pydantic import BaseModel, Field

TaskType = Literal["feature", "bugfix", "refactor", "migration", "debug", "security"]


class ContextCompileRequest(BaseModel):
    task: str = Field(..., min_length=1, description="Developer or AI agent task description")
    task_type: TaskType = "feature"
    token_budget: int = Field(default=8000, ge=500, le=64000)
    focus_files: list[str] = Field(default_factory=list)
    focus_symbols: list[str] = Field(default_factory=list)
    fusion_method: Literal["rrf", "linear", "lexical"] = "rrf"


class CompiledSection(BaseModel):
    name: str
    title: str
    allocated_budget: int
    used_tokens: int
    item_count: int
    content_markdown: str
    items: list[dict[str, Any]] = Field(default_factory=list)


class TokenBudgetReport(BaseModel):
    raw_repo_tokens: int
    raw_repo_files: int
    compiled_tokens: int
    token_budget: int
    tokens_saved: int
    tokens_saved_pct: float
    compression_ratio: float


class CompiledContextPackage(BaseModel):
    task: str
    task_type: TaskType
    fusion_method: str
    sections: list[CompiledSection] = Field(default_factory=list)
    relevant_files: list[str] = Field(default_factory=list)
    important_symbols: list[dict[str, Any]] = Field(default_factory=list)
    dependency_chain: list[dict[str, Any]] = Field(default_factory=list)
    memories: list[dict[str, Any]] = Field(default_factory=list)
    risks: list[dict[str, Any]] = Field(default_factory=list)
    recommended_tests: list[dict[str, Any]] = Field(default_factory=list)
    budget_report: TokenBudgetReport
    compiled_markdown: str
    elapsed_ms: float
