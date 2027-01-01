import os
from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field


class MigrationChecklistItem(BaseModel):
    step_number: int
    title: str
    target_files_count: int
    estimated_hours: float
    command_or_codemod: Optional[str] = None
    description: str


class MigrationPlan(BaseModel):
    id: str
    title: str
    source_framework: str
    target_framework: str
    readiness_score: float  # 0.0 to 100.0
    risk_level: str  # 'Low', 'Moderate', 'High'
    total_estimated_hours: float
    affected_files_count: int
    rationale: str
    benefits: List[str] = Field(default_factory=list)
    checklist: List[MigrationChecklistItem] = Field(default_factory=list)


class MigrationPlannerReport(BaseModel):
    total_plans: int
    recommended_plan_id: str
    plans: List[MigrationPlan] = Field(default_factory=list)


class MigrationPlannerEngine:
    """
    AI Refactoring & Modernization Migration Planner Engine:
    Detects modernization and framework upgrade opportunities:
    - JavaScript to TypeScript
    - Flask / Express to FastAPI / NestJS
    - Synchronous to Asynchronous IO
    - Raw SQL to Typed ORM / Prisma
    - REST to OpenAPI 3.1 / gRPC Contracts
    """

    def __init__(self, scanner: Any):
        self.scanner = scanner

    def generate_plans(self) -> MigrationPlannerReport:
        plans: List[MigrationPlan] = []
        file_asts = self.scanner.file_asts if self.scanner else {}
        fact_store = getattr(self.scanner, "fact_store", None) if self.scanner else None
        total_files = len(file_asts)

        # Plan 1: JavaScript to TypeScript Migration (only when JS/JSX files exist)
        js_files = [f for f in file_asts.keys() if f.endswith((".js", ".jsx"))]
        if js_files:
            ts_files = [f for f in file_asts.keys() if f.endswith((".ts", ".tsx"))]
            ts_ratio = len(ts_files) / max(1, len(js_files) + len(ts_files))
            readiness = round(min(98.0, 60.0 + ts_ratio * 35.0), 1)
            step1_hrs = 1.0
            step2_hrs = round(max(1.0, len(js_files) * 0.5), 1)
            step3_hrs = round(max(1.0, len(js_files) * 0.75), 1)
            checklist = [
                MigrationChecklistItem(
                    step_number=1,
                    title="Initialize tsconfig.json with strict compiler options",
                    target_files_count=1,
                    estimated_hours=step1_hrs,
                    command_or_codemod="npx tsc --init --strict",
                    description="Setup modern compiler target ESNext and strict null checks.",
                ),
                MigrationChecklistItem(
                    step_number=2,
                    title="Extract shared domain models and payload interfaces",
                    target_files_count=max(1, len(js_files) // 2),
                    estimated_hours=step2_hrs,
                    command_or_codemod=None,
                    description="Declare TypeScript interfaces for entity request and response payloads.",
                ),
                MigrationChecklistItem(
                    step_number=3,
                    title="Rename file extensions from .js/.jsx to .ts/.tsx",
                    target_files_count=len(js_files),
                    estimated_hours=step3_hrs,
                    command_or_codemod="git mv *.js *.ts",
                    description="Incrementally migrate files and resolve type annotations.",
                ),
            ]
            plans.append(
                MigrationPlan(
                    id="plan_js_to_ts",
                    title="JavaScript to Strict TypeScript Migration",
                    source_framework="JavaScript (ES6+)",
                    target_framework="TypeScript 5.x Strict",
                    readiness_score=readiness,
                    risk_level="Low" if len(js_files) <= 10 else "Moderate",
                    total_estimated_hours=round(sum(c.estimated_hours for c in checklist), 1),
                    affected_files_count=len(js_files),
                    rationale=f"Detected {len(js_files)} JavaScript file(s) that can adopt strict TypeScript typing.",
                    benefits=[
                        "Compile-time type safety across API boundaries",
                        "Self-documenting function contracts and payload interfaces",
                        "Faster refactoring with fewer runtime type regressions",
                    ],
                    checklist=checklist,
                )
            )

        # Plan 2: Async/Await Concurrency Upgrade (only when sync function/method files exist)
        sync_files: List[str] = []
        async_files: List[str] = []
        for f, ast in file_asts.items():
            kinds = [getattr(s.kind, "value", str(s.kind)) for s in ast.symbols]
            has_async = any(k == "async_function" or getattr(s, "is_async", False) for s, k in zip(ast.symbols, kinds))
            has_sync = any(k in ("function", "method") and not getattr(s, "is_async", False) for s, k in zip(ast.symbols, kinds))
            if has_async:
                async_files.append(f)
            if has_sync:
                sync_files.append(f)
        if sync_files:
            async_ratio = len(async_files) / max(1, len(sync_files) + len(async_files))
            readiness = round(min(95.0, 55.0 + async_ratio * 35.0), 1)
            convert_count = max(1, len(sync_files) // 2)
            step1_hrs = round(max(1.0, min(4.0, len(sync_files) * 0.15)), 1)
            step2_hrs = round(max(1.0, convert_count * 0.5), 1)
            step3_hrs = round(max(1.0, min(6.0, convert_count * 0.25)), 1)
            checklist = [
                MigrationChecklistItem(
                    step_number=1,
                    title="Audit synchronous database and HTTP clients",
                    target_files_count=max(1, min(len(sync_files), max(1, len(sync_files) // 4))),
                    estimated_hours=step1_hrs,
                    command_or_codemod=None,
                    description="Identify blocking DB drivers and HTTP clients along hot request paths.",
                ),
                MigrationChecklistItem(
                    step_number=2,
                    title="Convert service orchestrators to async def / async functions",
                    target_files_count=convert_count,
                    estimated_hours=step2_hrs,
                    command_or_codemod=None,
                    description="Add async/await keywords across repository data pipelines.",
                ),
                MigrationChecklistItem(
                    step_number=3,
                    title="Update test suites with async test runners",
                    target_files_count=max(1, min(len(sync_files), 3)),
                    estimated_hours=step3_hrs,
                    command_or_codemod="pytest --asyncio-mode=auto",
                    description="Verify async coroutines pass integration test suites.",
                ),
            ]
            plans.append(
                MigrationPlan(
                    id="plan_async_concurrency",
                    title="Async/Await IO Concurrency Modernization",
                    source_framework="Synchronous Blocking IO",
                    target_framework="Asynchronous Non-Blocking IO (AsyncIO / Promise)",
                    readiness_score=readiness,
                    risk_level="Moderate",
                    total_estimated_hours=round(sum(c.estimated_hours for c in checklist), 1),
                    affected_files_count=len(sync_files),
                    rationale=f"Detected {len(sync_files)} file(s) with synchronous functions/methods and {len(async_files)} already using async.",
                    benefits=[
                        "Higher request concurrency without thread pool exhaustion",
                        "Non-blocking database and network IO execution",
                        "Better alignment with modern async ASGI and event loops",
                    ],
                    checklist=checklist,
                )
            )

        # Plan 3: REST to Typed OpenAPI 3.1 & Contract Schemas (only when routes exist)
        routes = list(getattr(fact_store, "routes", []) or [])
        route_files = sorted({r.file_path for r in routes if getattr(r, "file_path", None)})
        if not route_files:
            route_files = [
                f for f in file_asts.keys()
                if any(seg in f.replace("\\", "/").lower().split("/") for seg in ("routers", "routes", "controllers", "endpoints"))
            ]
        if route_files:
            route_count = len(routes) if routes else len(route_files)
            readiness = round(min(96.0, 65.0 + (15.0 if routes else 0.0)), 1)
            step1_hrs = round(max(1.0, len(route_files) * 0.4), 1)
            step2_hrs = round(max(1.0, len(route_files) * 0.4), 1)
            step3_hrs = 1.5
            checklist = [
                MigrationChecklistItem(
                    step_number=1,
                    title="Define inbound request and response DTO schemas",
                    target_files_count=len(route_files),
                    estimated_hours=step1_hrs,
                    command_or_codemod=None,
                    description="Create structured models with field validators and constraints.",
                ),
                MigrationChecklistItem(
                    step_number=2,
                    title="Attach response_model / schema validators to handlers",
                    target_files_count=len(route_files),
                    estimated_hours=step2_hrs,
                    command_or_codemod=None,
                    description="Annotate HTTP endpoints with strict response models.",
                ),
                MigrationChecklistItem(
                    step_number=3,
                    title="Generate OpenAPI 3.1 schema and client typings",
                    target_files_count=1,
                    estimated_hours=step3_hrs,
                    command_or_codemod="openapi-typescript openapi.json -o api-types.ts",
                    description="Publish typed client definitions for frontend consumption.",
                ),
            ]
            plans.append(
                MigrationPlan(
                    id="plan_openapi_contracts",
                    title="API Contracts & OpenAPI 3.1 Pydantic/Zod Schemas",
                    source_framework="HTTP Endpoints",
                    target_framework="Type-Safe Contract Schemas (Pydantic v2 / Zod)",
                    readiness_score=readiness,
                    risk_level="Low",
                    total_estimated_hours=round(sum(c.estimated_hours for c in checklist), 1),
                    affected_files_count=len(route_files),
                    rationale=f"Detected {route_count} endpoint(s) across {len(route_files)} route file(s) out of {total_files} indexed file(s).",
                    benefits=[
                        "Automatic interactive Swagger & Redoc documentation generation",
                        "Runtime validation on client inputs and responses",
                        "Automated TypeScript client SDK code generation from OpenAPI schema",
                    ],
                    checklist=checklist,
                )
            )

        recommended_id = max(plans, key=lambda p: p.readiness_score).id if plans else ""
        return MigrationPlannerReport(
            total_plans=len(plans),
            recommended_plan_id=recommended_id,
            plans=plans,
        )
