"""CLI entry point for running Nous as a stdio MCP server.

Usage:
    python -m app.mcp_server --repo /path/to/codebase
"""

from __future__ import annotations

import argparse
import logging
import os
import sys

# Route ALL logging strictly to stderr so stdout stays clean for JSON-RPC 2.0
logging.basicConfig(stream=sys.stderr, level=logging.WARNING)


def main() -> int:
    parser = argparse.ArgumentParser(
        prog="python -m app.mcp_server",
        description="Run Nous Ultimate as a standards-compliant stdio MCP server.",
    )
    parser.add_argument(
        "--repo",
        required=True,
        help="Path to the repository to index and expose via MCP tools.",
    )
    parser.add_argument(
        "--mine-memory",
        action="store_true",
        help="Auto-mine Git hotspots, legacy flags, and cycles into Repository Memory on startup.",
    )
    args = parser.parse_args()

    repo_path = os.path.abspath(args.repo)
    if not os.path.exists(repo_path):
        sys.stderr.write(f"[nous-mcp] Error: path does not exist: {repo_path}\n")
        return 1

    # Preserve the real stdout stream for JSON-RPC 2.0 and redirect any stray
    # print() diagnostics in scanners/analyzers to stderr.
    if hasattr(sys.stdin, "reconfigure"):
        sys.stdin.reconfigure(encoding="utf-8", errors="replace")
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    protocol_out = sys.stdout
    sys.stdout = sys.stderr

    from app.mcp_server.tools import NousMCPToolbox
    from app.memory import DevelopmentMemoryMiner
    from app.scanner import RepoScanner

    scanner = RepoScanner(repo_path)
    toolbox = None
    try:
        scanner.scan_and_index()
        toolbox = NousMCPToolbox(scanner)
        if args.mine_memory:
            DevelopmentMemoryMiner(scanner, toolbox.memory).mine()

        server = toolbox.build_server()
        server.serve_stdio(in_stream=sys.stdin, out_stream=protocol_out)
    finally:
        if toolbox is not None:
            toolbox.close()
        scanner.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
