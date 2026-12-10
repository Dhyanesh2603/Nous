"""Pure-Python JSON-RPC 2.0 Model Context Protocol (MCP) Server (Phase 10).

Implements MCP over both ``stdio`` (universal transport for Claude Code, Cursor,
VS Code, GitHub Copilot, Gemini CLI) and HTTP JSON-RPC via FastAPI without
requiring external MCP SDK dependencies.
"""

from __future__ import annotations

import json
import sys
from typing import Any, Callable, Optional

MCP_PROTOCOL_VERSION = "2024-11-05"
SERVER_INFO = {"name": "nous", "version": "2.0.0"}

ToolHandler = Callable[[dict[str, Any]], Any]
ResourceHandler = Callable[[], str]


class MCPServer:
    """Standards-compliant JSON-RPC 2.0 MCP server dispatcher."""

    def __init__(self) -> None:
        self._tools: dict[str, dict[str, Any]] = {}
        self._tool_handlers: dict[str, ToolHandler] = {}
        self._resources: dict[str, dict[str, Any]] = {}
        self._resource_handlers: dict[str, ResourceHandler] = {}

    def register_tool(
        self,
        name: str,
        description: str,
        input_schema: dict[str, Any],
        handler: ToolHandler,
    ) -> None:
        self._tools[name] = {
            "name": name,
            "description": description,
            "inputSchema": input_schema,
        }
        self._tool_handlers[name] = handler

    def register_resource(
        self,
        uri: str,
        name: str,
        description: str,
        mime_type: str,
        handler: ResourceHandler,
    ) -> None:
        self._resources[uri] = {
            "uri": uri,
            "name": name,
            "description": description,
            "mimeType": mime_type,
        }
        self._resource_handlers[uri] = handler

    def list_tools(self) -> list[dict[str, Any]]:
        return list(self._tools.values())

    def list_resources(self) -> list[dict[str, Any]]:
        return list(self._resources.values())

    def call_tool(self, name: str, arguments: Optional[dict[str, Any]] = None) -> dict[str, Any]:
        if name not in self._tool_handlers:
            raise KeyError(f"Unknown MCP tool: {name}")
        result = self._tool_handlers[name](arguments or {})
        if isinstance(result, str):
            text = result
            structured: Any = {"text": result}
        else:
            text = json.dumps(result, indent=2, ensure_ascii=False, default=str)
            structured = result
        return {
            "content": [{"type": "text", "text": text}],
            "structuredContent": structured,
            "isError": False,
        }

    def read_resource(self, uri: str) -> dict[str, Any]:
        if uri not in self._resource_handlers:
            raise KeyError(f"Unknown MCP resource: {uri}")
        meta = self._resources[uri]
        text = self._resource_handlers[uri]()
        return {
            "contents": [
                {
                    "uri": uri,
                    "mimeType": meta["mimeType"],
                    "text": text,
                }
            ]
        }

    # ------------------------------------------------------------- JSON-RPC 2.0

    @staticmethod
    def _ok(req_id: Any, result: Any) -> dict[str, Any]:
        return {"jsonrpc": "2.0", "id": req_id, "result": result}

    @staticmethod
    def _err(req_id: Any, code: int, message: str, data: Any = None) -> dict[str, Any]:
        err_obj: dict[str, Any] = {"code": code, "message": message}
        if data is not None:
            err_obj["data"] = data
        return {"jsonrpc": "2.0", "id": req_id, "error": err_obj}

    def handle_message(self, msg: dict[str, Any]) -> Optional[dict[str, Any]]:
        """Dispatch one JSON-RPC 2.0 request/notification. Returns None for notifications."""
        if not isinstance(msg, dict):
            return self._err(None, -32600, "Invalid Request: expected JSON object")

        method = msg.get("method")
        req_id = msg.get("id")
        raw_params = msg.get("params")
        is_notification = "id" not in msg

        if not isinstance(method, str):
            return self._err(req_id, -32600, "Invalid Request: missing method")

        if raw_params is not None and not isinstance(raw_params, dict):
            return self._err(req_id, -32602, "Invalid params: expected JSON object")
        params: dict[str, Any] = raw_params or {}

        if method == "notifications/initialized":
            return None

        if method == "initialize":
            return self._ok(
                req_id,
                {
                    "protocolVersion": MCP_PROTOCOL_VERSION,
                    "capabilities": {
                        "tools": {"listChanged": False},
                        "resources": {"subscribe": False, "listChanged": False},
                    },
                    "serverInfo": SERVER_INFO,
                },
            )

        if method == "ping":
            return self._ok(req_id, {})

        if method == "tools/list":
            return self._ok(req_id, {"tools": self.list_tools()})

        if method == "tools/call":
            tool_name = params.get("name")
            arguments = params.get("arguments") or {}
            if not isinstance(tool_name, str) or not tool_name:
                return self._err(req_id, -32602, "Invalid params: missing tool 'name'")
            if not isinstance(arguments, dict):
                return self._err(req_id, -32602, "Invalid params: 'arguments' must be an object")
            try:
                res = self.call_tool(tool_name, arguments)
                return self._ok(req_id, res)
            except KeyError as exc:
                return self._err(req_id, -32602, str(exc))
            except Exception as exc:
                return self._ok(
                    req_id,
                    {
                        "content": [{"type": "text", "text": f"Error executing {tool_name}: {exc}"}],
                        "isError": True,
                    },
                )

        if method == "resources/list":
            return self._ok(req_id, {"resources": self.list_resources()})

        if method == "resources/read":
            uri = params.get("uri")
            if not isinstance(uri, str) or not uri:
                return self._err(req_id, -32602, "Invalid params: missing resource 'uri'")
            try:
                return self._ok(req_id, self.read_resource(uri))
            except KeyError as exc:
                return self._err(req_id, -32602, str(exc))
            except Exception as exc:
                return self._err(req_id, -32603, f"Failed reading resource: {exc}")

        if is_notification:
            return None
        return self._err(req_id, -32601, f"Method not found: {method}")

    def serve_stdio(self, in_stream: Any = None, out_stream: Any = None) -> None:
        """Run the blocking stdio JSON-RPC loop (newline-delimited JSON)."""
        inp = in_stream if in_stream is not None else sys.stdin
        out = out_stream if out_stream is not None else sys.stdout
        for raw_line in inp:
            line = raw_line.strip()
            if not line:
                continue
            try:
                msg = json.loads(line)
            except ValueError as exc:
                resp = self._err(None, -32700, f"Parse error: {exc}")
                out.write(json.dumps(resp, ensure_ascii=True) + "\n")
                out.flush()
                continue

            try:
                resp = self.handle_message(msg)
            except Exception as exc:
                req_id = msg.get("id") if isinstance(msg, dict) else None
                resp = self._err(req_id, -32603, f"Internal error: {exc}")
            if resp is not None:
                out.write(json.dumps(resp, ensure_ascii=True, default=str) + "\n")
                out.flush()
