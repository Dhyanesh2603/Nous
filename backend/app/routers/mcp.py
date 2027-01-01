"""FastAPI router for Phase 10: MCP HTTP Bridge & Client Config Generator."""

from __future__ import annotations

from pathlib import Path
import shlex
import sys
from typing import Any, Optional

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from app.mcp_server import MCP_PROTOCOL_VERSION, SERVER_INFO, NousMCPToolbox
from app.state import app_state

router = APIRouter(prefix="/api/mcp", tags=["MCP Integration"])


class MCPToolCallRequest(BaseModel):
    name: str
    arguments: dict[str, Any] = Field(default_factory=dict)


def _get_server():
    if not app_state.scanner:
        raise HTTPException(status_code=400, detail="No repository loaded.")
    return NousMCPToolbox(
        app_state.scanner,
        retrieval_service=app_state.get_retrieval_service(),
        memory_store=app_state.get_memory_store(),
    ).build_server()


@router.get("/tools")
def list_mcp_tools():
    server = _get_server()
    return {
        "protocol_version": MCP_PROTOCOL_VERSION,
        "server_info": SERVER_INFO,
        "tools": server.list_tools(),
        "resources": server.list_resources(),
    }


@router.post("/rpc")
def mcp_json_rpc(payload: dict[str, Any]):
    server = _get_server()
    response = server.handle_message(payload)
    if response is None:
        return {"status": "accepted"}
    return response


@router.post("/call")
def call_mcp_tool(request: MCPToolCallRequest):
    server = _get_server()
    known_tools = {t["name"] for t in server.list_tools()}
    if request.name not in known_tools:
        raise HTTPException(status_code=404, detail=f"Unknown MCP tool: {request.name}")
    try:
        return server.call_tool(request.name, request.arguments)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"MCP tool '{request.name}' failed: {exc}")


@router.get("/config")
def get_mcp_client_configs(request: Request, repo_path: Optional[str] = None):
    """Generate ready-to-paste MCP client configs for Claude Code, Cursor, VS Code, and Gemini CLI."""
    active_repo = (
        repo_path
        or (app_state.scanner.root_dir if app_state.scanner else str(Path.cwd()))
    )
    backend_dir = str(Path(__file__).resolve().parent.parent.parent)
    python_exe = sys.executable

    stdio_entry = {
        "command": python_exe,
        "args": ["-m", "app.mcp_server", "--repo", active_repo],
        "env": {"PYTHONPATH": backend_dir},
    }

    http_rpc_url = f"{str(request.base_url).rstrip('/')}/api/mcp/rpc"
    cli_command = (
        f"claude mcp add nous -e PYTHONPATH={shlex.quote(backend_dir)} -- "
        f"{shlex.quote(python_exe)} -m app.mcp_server --repo {shlex.quote(active_repo)}"
    )

    return {
        "protocol_version": MCP_PROTOCOL_VERSION,
        "server_info": SERVER_INFO,
        "active_repo": active_repo,
        "http_rpc_url": http_rpc_url,
        "clients": {
            "claude_code": {
                "label": "Claude Code",
                "file_hint": ".mcp.json (project root) or ~/.claude.json",
                "config": {"mcpServers": {"nous": stdio_entry}},
                "cli_command": cli_command,
            },
            "cursor": {
                "label": "Cursor",
                "file_hint": ".cursor/mcp.json",
                "config": {"mcpServers": {"nous": stdio_entry}},
            },
            "vscode_copilot": {
                "label": "VS Code / GitHub Copilot",
                "file_hint": ".vscode/mcp.json",
                "config": {
                    "servers": {
                        "nous": {
                            "type": "stdio",
                            **stdio_entry,
                        }
                    }
                },
            },
            "gemini_cli": {
                "label": "Gemini CLI",
                "file_hint": "~/.gemini/settings.json",
                "config": {"mcpServers": {"nous": stdio_entry}},
            },
        },
    }
