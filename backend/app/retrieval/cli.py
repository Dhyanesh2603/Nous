"""Command-line interface for Nous Phase 1 Persistent Inverted Index.

Usage:
    python -m app.retrieval.cli index <repo_path> [--index-dir <dir>]
    python -m app.retrieval.cli search <repo_path> <query> [--limit 10] [--kind <kind>] [--index-dir <dir>]
    python -m app.retrieval.cli inspect <repo_path> [--index-dir <dir>]
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path
from typing import Optional

from app.retrieval.engine import PersistentSearchEngine
from app.retrieval.storage import IndexManifest


INDEX_BINARY_FILES = (
    "doc_store.idx",
    "doc_store.bin",
    "terms.dict",
    "terms.idx",
    "postings.bin",
    "manifest.json",
)


def _resolve_base_dir(repo_path: str) -> Path:
    abs_path = Path(os.path.abspath(repo_path))
    if abs_path.is_file():
        return abs_path.parent
    return abs_path


def _resolve_index_dir(repo_path: str, index_dir: Optional[str]) -> Path:
    if index_dir:
        return Path(os.path.abspath(index_dir))
    return _resolve_base_dir(repo_path) / ".nous" / "index"


def _format_bytes(num_bytes: int) -> str:
    if num_bytes < 1024:
        return f"{num_bytes} B"
    if num_bytes < 1024 * 1024:
        return f"{num_bytes / 1024:.2f} KB"
    return f"{num_bytes / (1024 * 1024):.2f} MB"


def _compute_index_bytes(index_dir: Path) -> int:
    total = 0
    if not index_dir.exists():
        return 0
    for entry in index_dir.iterdir():
        if entry.is_file():
            total += entry.stat().st_size
    return total


def cmd_index(args: argparse.Namespace) -> int:
    repo_path = os.path.abspath(args.repo_path)
    if not os.path.exists(repo_path):
        print(f"Error: repository path does not exist: {repo_path}", file=sys.stderr)
        return 1

    index_dir = _resolve_index_dir(repo_path, args.index_dir)

    # Lazy import so `search` and `inspect` never pull in RepoScanner or parsers.
    from app.scanner import RepoScanner

    start = time.perf_counter()
    scanner = RepoScanner(repo_path, index_dir=str(index_dir))
    try:
        scan_summary = scanner.scan_and_index()
    finally:
        scanner.search_engine.close()
    elapsed_ms = (time.perf_counter() - start) * 1000.0

    manifest_path = index_dir / "manifest.json"
    if not manifest_path.exists():
        print(f"Error: indexing completed but manifest was not written to {manifest_path}", file=sys.stderr)
        return 1

    manifest = IndexManifest.load(manifest_path)
    total_bytes = _compute_index_bytes(index_dir)

    print("Nous Persistent Index Built")
    print("=" * 48)
    print(f"Repository      : {repo_path}")
    print(f"Index Directory : {index_dir}")
    print(f"Files Parsed    : {scan_summary.get('total_files_parsed', 0)}")
    print(f"Documents       : {manifest.live_doc_count} (total: {manifest.doc_count})")
    print(f"Unique Terms    : {manifest.term_count}")
    print(f"Avg Doc Length  : {manifest.avg_doc_len:.2f} tokens")
    print(f"Index Size      : {total_bytes:,} bytes ({_format_bytes(total_bytes)})")
    print(f"Elapsed         : {elapsed_ms:.2f} ms")
    return 0


def cmd_search(args: argparse.Namespace) -> int:
    repo_path = os.path.abspath(args.repo_path)
    base_dir = _resolve_base_dir(repo_path)
    index_dir = _resolve_index_dir(repo_path, args.index_dir)

    engine = PersistentSearchEngine(str(base_dir), index_dir=str(index_dir))
    try:
        if not engine.load_existing_index():
            print(
                f"Error: no persistent index found at {index_dir}. "
                f"Run 'python -m app.retrieval.cli index \"{args.repo_path}\"' first.",
                file=sys.stderr,
            )
            return 1

        start = time.perf_counter()
        response = engine.search(args.query, limit=args.limit, kind_filter=args.kind)
        elapsed_ms = (time.perf_counter() - start) * 1000.0
    finally:
        engine.close()

    print(
        f'Query: "{response.query}" | Matches: {response.total_matches} | '
        f"Showing: {len(response.results)} | Time: {elapsed_ms:.2f} ms"
    )
    print("-" * 72)

    if not response.results:
        print("No matching results.")
        return 0

    for rank, item in enumerate(response.results, start=1):
        symbol_label = item.symbol_name or "<file>"
        if item.symbol_kind:
            symbol_label = f"{symbol_label} ({item.symbol_kind})"
        location = f"{item.relative_path}:{item.start_line}-{item.end_line}"
        print(f"[{rank}] score={item.score:.4f} | {symbol_label} | {location}")

        snippet = (item.matched_snippet or "").strip()
        if snippet:
            for line in snippet.splitlines()[:3]:
                print(f"    {line}")
        print()

    return 0


def cmd_inspect(args: argparse.Namespace) -> int:
    repo_path = os.path.abspath(args.repo_path)
    index_dir = _resolve_index_dir(repo_path, args.index_dir)
    manifest_path = index_dir / "manifest.json"

    if not manifest_path.exists():
        print(
            f"Error: no manifest.json found at {index_dir}. "
            f"Run 'python -m app.retrieval.cli index \"{args.repo_path}\"' first.",
            file=sys.stderr,
        )
        return 1

    manifest = IndexManifest.load(manifest_path)

    print("Nous Persistent Index Inspection")
    print("=" * 56)
    print(f"Index Directory : {index_dir}")
    print(f"Magic / Version : {manifest.magic} (v{manifest.version})")
    print(f"Documents       : {manifest.live_doc_count} live / {manifest.doc_count} total")
    print(f"Tombstones      : {len(manifest.tombstones)}")
    print(f"Indexed Files   : {len(manifest.file_to_doc_ids)}")
    print(f"Unique Terms    : {manifest.term_count}")
    print(f"Total Tokens    : {manifest.total_tokens}")
    print(f"Avg Doc Length  : {manifest.avg_doc_len:.2f} tokens")
    print()
    print(f"{'File':<20} {'Bytes':>14} {'Human':>12}")
    print("-" * 48)

    total_bytes = 0
    seen: set[str] = set()
    for filename in INDEX_BINARY_FILES:
        file_path = index_dir / filename
        if file_path.exists():
            size = file_path.stat().st_size
            total_bytes += size
            seen.add(filename)
            print(f"{filename:<20} {size:>14,} {_format_bytes(size):>12}")

    for entry in sorted(index_dir.iterdir(), key=lambda p: p.name):
        if entry.is_file() and entry.name not in seen:
            size = entry.stat().st_size
            total_bytes += size
            print(f"{entry.name:<20} {size:>14,} {_format_bytes(size):>12}")

    print("-" * 48)
    print(f"{'TOTAL':<20} {total_bytes:>14,} {_format_bytes(total_bytes):>12}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m app.retrieval.cli",
        description="Nous Phase 1 Persistent Inverted Index CLI",
    )
    subparsers = parser.add_subparsers(dest="command", required=True)

    p_index = subparsers.add_parser(
        "index",
        help="Scan a repository and build its persistent on-disk inverted index.",
    )
    p_index.add_argument("repo_path", help="Path to the repository or file to index.")
    p_index.add_argument(
        "--index-dir",
        default=None,
        help="Override index output directory (default: <repo_path>/.nous/index).",
    )
    p_index.set_defaults(func=cmd_index)

    p_search = subparsers.add_parser(
        "search",
        help="Search an existing on-disk index without re-parsing source files.",
    )
    p_search.add_argument("repo_path", help="Path to the indexed repository.")
    p_search.add_argument("query", help="Search query string.")
    p_search.add_argument(
        "--limit",
        type=int,
        default=10,
        help="Maximum number of results to display (default: 10).",
    )
    p_search.add_argument(
        "--kind",
        default=None,
        help="Optional symbol kind filter (e.g. function, class, method).",
    )
    p_search.add_argument(
        "--index-dir",
        default=None,
        help="Override index directory (default: <repo_path>/.nous/index).",
    )
    p_search.set_defaults(func=cmd_search)

    p_inspect = subparsers.add_parser(
        "inspect",
        help="Inspect manifest metadata and binary file sizes of an on-disk index.",
    )
    p_inspect.add_argument("repo_path", help="Path to the indexed repository.")
    p_inspect.add_argument(
        "--index-dir",
        default=None,
        help="Override index directory (default: <repo_path>/.nous/index).",
    )
    p_inspect.set_defaults(func=cmd_inspect)

    return parser


def main(argv: Optional[list[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
