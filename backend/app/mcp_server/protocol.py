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
        self._protocol_version: str = MCP_PROTOCOL_VERSION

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

    def call_tool(
        self,
        name: str,
        arguments: Optional[dict[str, Any]] = None,
        *,
        include_structured: bool = True,
    ) -> dict[str, Any]:
        if name not in self._tool_handlers:
            raise KeyError(f"Unknown MCP tool: {name}")
        result = self._tool_handlers[name](arguments or {})
        if isinstance(result, str):
            text = result
            structured: Any = {"text": result}
        else:
            text = json.dumps(result, indent=2, ensure_ascii=False, default=str)
            structured = result
        payload: dict[str, Any] = {
            "content": [{"type": "text", "text": text}],
            "isError": False,
        }
        if include_structured:
            payload["structuredContent"] = structured
        return payload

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

        req_id = msg.get("id")
        is_notification = "id" not in msg

        if msg.get("jsonrpc") != "2.0":
            return self._err(req_id, -32600, "Invalid Request: 'jsonrpc' must be '2.0'")

        method = msg.get("method")
        if not isinstance(method, str) or not method:
            return self._err(req_id, -32600, "Invalid Request: missing method")

        raw_params = msg.get("params")
        if raw_params is not None and not isinstance(raw_params, dict):
            if is_notification:
                return None
            return self._err(req_id, -32602, "Invalid params: expected JSON object")
        params: dict[str, Any] = raw_params or {}

        if method == "notifications/initialized":
            return None

        if method == "initialize":
            req_ver = params.get("protocolVersion")
            if req_ver in ("2024-11-05", "2025-06-18"):
                self._protocol_version = req_ver
            else:
                self._protocol_version = MCP_PROTOCOL_VERSION
            if is_notification:
                return None
            return self._ok(
                req_id,
                {
                    "protocolVersion": self._protocol_version,
                    "capabilities": {
                        "tools": {"listChanged": False},
                        "resources": {"subscribe": False, "listChanged": False},
                    },
                    "serverInfo": SERVER_INFO,
                },
            )

        if method == "ping":
            return None if is_notification else self._ok(req_id, {})

        if method == "tools/list":
            return None if is_notification else self._ok(req_id, {"tools": self.list_tools()})

        if method == "tools/call":
            if is_notification:
                return None
            tool_name = params.get("name")
            if not isinstance(tool_name, str) or not tool_name:
                return self._err(req_id, -32602, "Invalid params: missing tool 'name'")
            if "arguments" not in params or params["arguments"] is None:
                arguments: Any = {}
            else:
                arguments = params["arguments"]
            if not isinstance(arguments, dict):
                return self._err(req_id, -32602, "Invalid params: 'arguments' must be an object")
            if tool_name not in self._tool_handlers:
                return self._err(req_id, -32602, f"Unknown MCP tool: {tool_name}")
            include_structured = self._protocol_version >= "2025-06-18"
            try:
                res = self.call_tool(
                    tool_name,
                    arguments,
                    include_structured=include_structured,
                )
                return self._ok(req_id, res)
            except Exception as exc:
                return self._ok(
                    req_id,
                    {
                        "content": [{"type": "text", "text": f"Error executing {tool_name}: {exc}"}],
                        "isError": True,
                    },
                )

        if method == "resources/list":
            return None if is_notification else self._ok(req_id, {"resources": self.list_resources()})

        if method == "resources/read":
            if is_notification:
                return None
            uri = params.get("uri")
            if not isinstance(uri, str) or not uri:
                return self._err(req_id, -32602, "Invalid params: missing resource 'uri'")
            if uri not in self._resource_handlers:
                return self._err(
                    req_id,
                    -32002,
                    f"Resource not found: {uri}",
                    data={"uri": uri},
                )
            try:
                return self._ok(req_id, self.read_resource(uri))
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
