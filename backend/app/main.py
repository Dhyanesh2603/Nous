from contextlib import asynccontextmanager
import os
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import (
    ingest_router,
    graph_router,
    search_router,
    analysis_router,
    files_router,
    facts_router,
    database_router,
    security_router,
    performance_router,
    framework_router,
    health_score_router,
    timeline_router,
    api_flow_router,
    dependencies_router,
    compare_router,
    code_review_router,
    dead_code_router,
    impact_router,
    data_flow_router,
    api_mapper_router,
    architecture_router,
    drift_router,
    tech_debt_router,
    module_health_router,
    refactoring_router,
    doc_gen_router,
    pr_analyzer_router,
    test_advisor_router,
    time_machine_router,
    playback_router,
    knowledge_graph_router,
    migration_planner_router,
    executive_report_router,
    architect_ai_router,
    ripple_router,
    archaeology_router,
    memory_router,
    context_compiler_router,
    analysts_router,
    mcp_router,
)
from app.state import app_state


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Keep state clean until the user explicitly selects or ingests a repository
    yield
    # Release active scanners, mmap readers, and watchers cleanly on shutdown
    app_state.reset()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.VERSION,
    description="Enterprise Software Intelligence Platform with Time Machine, Execution Playback, Multi-Entity Knowledge Graph, and Migration Planner.",
    lifespan=lifespan,
)

# CORS Configuration for frontend dev/preview servers (override via CORS_ALLOW_ORIGINS env var)
_DEFAULT_CORS_ORIGINS = [
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    "http://localhost:8000",
    "http://127.0.0.1:8000",
]
_cors_env = os.getenv("CORS_ALLOW_ORIGINS", "").strip()
_allow_origins = (
    [origin.strip() for origin in _cors_env.split(",") if origin.strip()]
    if _cors_env
    else _DEFAULT_CORS_ORIGINS
)
_allow_credentials = "*" not in _allow_origins

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allow_origins,
    allow_credentials=_allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount API routers (Total 40 routers)
app.include_router(ingest_router)
app.include_router(graph_router)
app.include_router(search_router)
app.include_router(analysis_router)
app.include_router(files_router)
app.include_router(facts_router)
app.include_router(database_router)
app.include_router(security_router)
app.include_router(performance_router)
app.include_router(framework_router)
app.include_router(health_score_router)
app.include_router(timeline_router)
app.include_router(api_flow_router)
app.include_router(dependencies_router)
app.include_router(compare_router)
app.include_router(code_review_router)
app.include_router(dead_code_router)
app.include_router(impact_router)
app.include_router(data_flow_router)
app.include_router(api_mapper_router)
app.include_router(architecture_router)
app.include_router(drift_router)
app.include_router(tech_debt_router)
app.include_router(module_health_router)
app.include_router(refactoring_router)
app.include_router(doc_gen_router)
app.include_router(pr_analyzer_router)
app.include_router(test_advisor_router)
app.include_router(time_machine_router)
app.include_router(playback_router)
app.include_router(knowledge_graph_router)
app.include_router(migration_planner_router)
app.include_router(executive_report_router)
app.include_router(architect_ai_router)
app.include_router(ripple_router)
app.include_router(archaeology_router)
app.include_router(memory_router)
app.include_router(context_compiler_router)
app.include_router(analysts_router)
app.include_router(mcp_router)


@app.get("/api/health")
def health_check():
    return {
        "status": "healthy",
        "service": settings.APP_NAME,
        "version": settings.VERSION,
        "has_active_repo": app_state.scanner is not None,
    }


# Static Frontend SPA Serving (Single-Container / Production Deployment)
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

frontend_dist = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if not frontend_dist.exists():
    frontend_dist = Path(__file__).resolve().parent.parent / "static"

if frontend_dist.exists() and (frontend_dist / "index.html").exists():
    assets_dir = frontend_dist / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        # Never shadow unknown /api/* routes with 200 OK index.html
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not Found")
        dist_root = frontend_dist.resolve()
        if full_path:
            try:
                target = (dist_root / full_path).resolve()
            except OSError:
                raise HTTPException(status_code=400, detail="Invalid path")
            if target.is_relative_to(dist_root) and target.is_file():
                return FileResponse(target)
        return FileResponse(dist_root / "index.html")
else:
    @app.get("/")
    def root():
        return {
            "message": "Welcome to Nous Enterprise Software Intelligence Platform",
            "version": settings.VERSION,
            "docs_url": "/docs",
            "health_url": "/api/health",
            "frontend_url": "http://127.0.0.1:5173",
        }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)
