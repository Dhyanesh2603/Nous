# Nous Ultimate — MCP Agent Integration Guide

Connect **Claude Code**, **Cursor**, **VS Code / GitHub Copilot**, **Gemini CLI**, or any MCP-compatible AI coding agent directly to Nous as an external codebase intelligence server.

## Exposed MCP Tools

| Tool | Purpose |
|---|---|
| `nous.search` | Auto-routed Structured Code Query DSL or 3-signal Hybrid Fusion (BM25 + Graph + HNSW) |
| `nous.explain` | Deep explanation of any function, class, or file (signature, callers, callees, risks, memories) |
| `nous.context` | Task-aware, token-budgeted Context Compiler (`feature`, `bugfix`, `refactor`, `migration`, `debug`, `security`) |
| `nous.impact` | Downstream blast-radius simulation + retrieval-grounded ripple explanation |
| `nous.history` | Long-term Repository Memories (Architecture, ADR, Bug, Development) + Git Archaeology |
| `nous.remember` | Persist new architectural decisions & bug root causes back into `.nous/memory/` |
| `nous.review` | Run all 5 Autonomous Software Analysts (Architecture, Security, Performance, Refactoring, Testing) |

## Exposed MCP Resources
- `nous://architecture/overview`
- `nous://memory/all`
- `nous://index/status`

## Running Standalone via `stdio`
```powershell
$env:PYTHONPATH="D:\Nous\backend"
& "D:\Nous\backend\.venv\Scripts\python.exe" -m app.mcp_server --repo "D:\path\to\your\repo"
```

Or open the **MCP Agent Connect** modal in Nous UI (`http://localhost:5173`) or hit `GET http://127.0.0.1:8000/api/mcp/config` for auto-populated JSON configs tailored to your active repository.
