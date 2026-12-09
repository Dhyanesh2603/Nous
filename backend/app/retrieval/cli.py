"""Command-line interface for Nous Persistent Inverted & Semantic Index (Phases 1–3).

Usage:
    python -m app.retrieval.cli index <repo_path> [--index-dir <dir>]
    python -m app.retrieval.cli search <repo_path> <query> [--limit 10] [--kind <kind>] [--index-dir <dir>]
    python -m app.retrieval.cli inspect <repo_path> [--index-dir <dir>]
    python -m app.retrieval.cli update <repo_path> [--mode auto|fs|git] [--index-dir <dir>] [--no-compact]
    python -m app.retrieval.cli compact <repo_path> [--index-dir <dir>]
    python -m app.retrieval.cli watch <repo_path> [--interval 1.0] [--index-dir <dir>]
    python -m app.retrieval.cli embed-index <repo_path> [--provider auto|fastembed|hashing|api] [--index-dir <dir>]
    python -m app.retrieval.cli semantic-search <repo_path> <query> [--limit 5] [--ef-search 64] [--provider auto|fastembed|hashing|api] [--index-dir <dir>]
    python -m app.retrieval.cli benchmark-ann [--n-vectors 1500] [--dim 128] [--n-queries 50] [--k 10]
"""

from __future__ import annotations

import argparse
import os
import sys
import time
from pathlib import Path
from typing import Optional

from app.retrieval.engine import PersistentSearchEngine
from app.retrieval.incremental import (
    IncrementalIndexer,
    IncrementalUpdateReport,
    IncrementalWatcher,
)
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
    if manifest.file_fingerprints:
        print(f"Fingerprints    : {len(manifest.file_fingerprints)}")
    if manifest.last_indexed_commit:
        print(f"Last Commit     : {manifest.last_indexed_commit}")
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


def _print_update_report(
    repo_path: str,
    index_dir: Path,
    report: IncrementalUpdateReport,
) -> None:
    print("Nous Incremental Index Update")
    print("=" * 56)
    print(f"Repository      : {repo_path}")
    print(f"Index Directory : {index_dir}")
    print(f"Mode            : {report.mode}")
    print(
        f"Files           : +{len(report.files_added)} added, "
        f"~{len(report.files_modified)} modified, "
        f"-{len(report.files_deleted)} deleted, "
        f"{report.files_unchanged} unchanged"
    )
    print(
        f"Documents       : +{report.docs_added} added, "
        f"-{report.docs_tombstoned} tombstoned"
    )
    print(
        f"Terms           : {report.terms_touched} touched, "
        f"{report.terms_untouched} untouched"
    )
    if report.touched_term_sample:
        sample = ", ".join(report.touched_term_sample[:10])
        print(f"Touched Sample  : {sample}")
    print(f"Compacted       : {'yes' if report.compacted else 'no'}")
    print(f"Elapsed         : {report.elapsed_ms:.2f} ms")


def cmd_update(args: argparse.Namespace) -> int:
    repo_path = os.path.abspath(args.repo_path)
    if not os.path.exists(repo_path):
        print(f"Error: repository path does not exist: {repo_path}", file=sys.stderr)
        return 1

    base_dir = _resolve_base_dir(repo_path)
    index_dir = _resolve_index_dir(repo_path, args.index_dir)

    indexer = IncrementalIndexer(str(base_dir), index_dir=str(index_dir))
    report = indexer.update(mode=args.mode, auto_compact=not args.no_compact)
    _print_update_report(repo_path, index_dir, report)
    return 0


def cmd_compact(args: argparse.Namespace) -> int:
    repo_path = os.path.abspath(args.repo_path)
    base_dir = _resolve_base_dir(repo_path)
    index_dir = _resolve_index_dir(repo_path, args.index_dir)
    manifest_path = index_dir / "manifest.json"

    if not manifest_path.exists():
        print(
            f"Error: no manifest.json found at {index_dir}. "
            f"Run 'python -m app.retrieval.cli index \"{args.repo_path}\"' first.",
            file=sys.stderr,
        )
        return 1

    before_manifest = IndexManifest.load(manifest_path)
    before_bytes = _compute_index_bytes(index_dir)

    start = time.perf_counter()
    engine = PersistentSearchEngine(str(base_dir), index_dir=str(index_dir))
    try:
        after_manifest = engine.compact()
    finally:
        engine.close()
    elapsed_ms = (time.perf_counter() - start) * 1000.0

    after_bytes = _compute_index_bytes(index_dir)
    reclaimed = before_bytes - after_bytes

    print("Nous Persistent Index Compacted")
    print("=" * 56)
    print(f"Index Directory : {index_dir}")
    print(
        f"Documents       : {before_manifest.live_doc_count}/{before_manifest.doc_count} "
        f"-> {after_manifest.live_doc_count}/{after_manifest.doc_count}"
    )
    print(
        f"Tombstones      : {len(before_manifest.tombstones)} "
        f"-> {len(after_manifest.tombstones)}"
    )
    print(
        f"Index Size      : {before_bytes:,} bytes ({_format_bytes(before_bytes)}) "
        f"-> {after_bytes:,} bytes ({_format_bytes(after_bytes)})"
    )
    print(f"Reclaimed       : {reclaimed:,} bytes ({_format_bytes(abs(reclaimed))})")
    print(f"Elapsed         : {elapsed_ms:.2f} ms")
    return 0


def cmd_watch(args: argparse.Namespace) -> int:
    repo_path = os.path.abspath(args.repo_path)
    if not os.path.exists(repo_path):
        print(f"Error: repository path does not exist: {repo_path}", file=sys.stderr)
        return 1

    base_dir = _resolve_base_dir(repo_path)
    index_dir = _resolve_index_dir(repo_path, args.index_dir)
    interval = max(0.05, float(args.interval))

    def _on_update(report: IncrementalUpdateReport) -> None:
        ts = time.strftime("%H:%M:%S")
        print(
            f"[{ts}] mode={report.mode} "
            f"files=+{len(report.files_added)}/~{len(report.files_modified)}/-{len(report.files_deleted)} "
            f"docs=+{report.docs_added}/-{report.docs_tombstoned} "
            f"terms={report.terms_touched} touched/{report.terms_untouched} untouched "
            f"compacted={report.compacted} ({report.elapsed_ms:.2f} ms)",
            flush=True,
        )

    indexer = IncrementalIndexer(str(base_dir), index_dir=str(index_dir))
    watcher = IncrementalWatcher(
        indexer,
        interval_sec=interval,
        on_update=_on_update,
    )

    print(
        f"Watching {repo_path} (index: {index_dir}, interval: {interval:.2f}s). "
        "Press Ctrl+C to stop.",
        flush=True,
    )
    watcher.start()
    try:
        while True:
            time.sleep(0.25)
    except KeyboardInterrupt:
        print("\nStopping watcher...", flush=True)
    finally:
        watcher.stop()
    return 0


def cmd_embed_index(args: argparse.Namespace) -> int:
    repo_path = os.path.abspath(args.repo_path)
    if not os.path.exists(repo_path):
        print(f"Error: repository path does not exist: {repo_path}", file=sys.stderr)
        return 1

    index_dir = _resolve_index_dir(repo_path, args.index_dir)

    from app.retrieval.embeddings import get_embedding_provider
    from app.retrieval.semantic_index import SemanticIndex
    from app.scanner import RepoScanner

    start = time.perf_counter()
    scanner = RepoScanner(repo_path, index_dir=str(index_dir))
    try:
        scan_summary = scanner.scan_and_index()
        chunks = list(scanner.search_engine.chunks)
    finally:
        scanner.search_engine.close()

    provider = get_embedding_provider(args.provider)
    sem_index = SemanticIndex(index_dir=index_dir, provider=provider)
    try:
        stats = sem_index.build(chunks)
    finally:
        sem_index.close()
    total_ms = (time.perf_counter() - start) * 1000.0

    vec_files = ("vector_manifest.json", "vectors.bin", "hnsw.bin", "semantic_docs.json")
    vec_bytes = sum(
        (index_dir / name).stat().st_size
        for name in vec_files
        if (index_dir / name).is_file()
    )

    print("Nous Semantic HNSW Index Built")
    print("=" * 56)
    print(f"Repository      : {repo_path}")
    print(f"Index Directory : {index_dir}")
    print(f"Files Parsed    : {scan_summary.get('total_files_parsed', 0)}")
    print(f"Provider        : {stats['provider']} ({stats['model']})")
    print(f"Dimensions      : {stats['dim']}")
    print(f"Vectors Indexed : {stats['live_count']} (total: {stats['count']})")
    print(
        f"HNSW Graph      : M={stats['M']}, ef_construction={stats['ef_construction']}, "
        f"ef_search={stats['ef_search']}, max_level={stats['max_level']}"
    )
    print(f"Vector Size     : {vec_bytes:,} bytes ({_format_bytes(vec_bytes)})")
    print(f"Embed+Build     : {stats['elapsed_ms']:.2f} ms (total: {total_ms:.2f} ms)")
    return 0


def cmd_semantic_search(args: argparse.Namespace) -> int:
    repo_path = os.path.abspath(args.repo_path)
    index_dir = _resolve_index_dir(repo_path, args.index_dir)
    manifest_path = index_dir / "vector_manifest.json"

    if not manifest_path.is_file():
        print(
            f"Error: no semantic index found at {index_dir}. "
            f"Run 'python -m app.retrieval.cli embed-index \"{args.repo_path}\"' first.",
            file=sys.stderr,
        )
        return 1

    from app.retrieval.embeddings import get_embedding_provider
    from app.retrieval.semantic_index import SemanticIndex

    explicit_provider = (
        None if args.provider == "auto" else get_embedding_provider(args.provider)
    )
    sem_index = SemanticIndex.open(index_dir, provider=explicit_provider)
    try:
        start = time.perf_counter()
        results = sem_index.search(
            args.query,
            limit=args.limit,
            ef_search=args.ef_search,
        )
        elapsed_ms = (time.perf_counter() - start) * 1000.0
        prov_label = f"{sem_index.provider.provider_name} ({sem_index.provider.model_name})"
    finally:
        sem_index.close()

    print(
        f'Semantic Query: "{args.query}" | Showing: {len(results)} | '
        f"ef_search={args.ef_search} | Time: {elapsed_ms:.2f} ms"
    )
    print(f"Provider: {prov_label}")
    print("-" * 72)

    if not results:
        print("No matching results.")
        return 0

    for rank, (score, doc) in enumerate(results, start=1):
        sym_name = doc.get("symbol_name") or "<file>"
        sym_kind = doc.get("symbol_kind")
        symbol_label = f"{sym_name} ({sym_kind})" if sym_kind else sym_name
        rel_path = doc.get("relative_path") or doc.get("file_path") or ""
        start_line = doc.get("start_line", 1)
        end_line = doc.get("end_line", 1)
        print(f"[{rank}] cosine={score:.4f} | {symbol_label} | {rel_path}:{start_line}-{end_line}")

        snippet = (doc.get("content") or "").strip()
        if snippet:
            for line in snippet.splitlines()[:3]:
                print(f"    {line}")
        print()

    return 0


def cmd_benchmark_ann(args: argparse.Namespace) -> int:
    import numpy as np

    from app.retrieval.hnsw import HNSWIndex
    from app.retrieval.semantic_index import benchmark_ann_vs_bruteforce

    n_vectors = max(10, int(args.n_vectors))
    dim = max(4, int(args.dim))
    n_queries = max(1, int(args.n_queries))
    k = min(max(1, int(args.k)), n_vectors)

    rng = np.random.default_rng(42)
    n_clusters = max(4, min(20, n_vectors // 30))
    centers = rng.standard_normal((n_clusters, dim)).astype(np.float32)
    cluster_ids = rng.integers(0, n_clusters, size=n_vectors)
    vectors = centers[cluster_ids] + 0.35 * rng.standard_normal((n_vectors, dim)).astype(np.float32)
    norms = np.linalg.norm(vectors, axis=1, keepdims=True)
    vectors = (vectors / np.where(norms > 1e-12, norms, 1.0)).astype(np.float32)

    q_clusters = rng.integers(0, n_clusters, size=n_queries)
    queries = centers[q_clusters] + 0.35 * rng.standard_normal((n_queries, dim)).astype(np.float32)
    q_norms = np.linalg.norm(queries, axis=1, keepdims=True)
    queries = (queries / np.where(q_norms > 1e-12, q_norms, 1.0)).astype(np.float32)

    build_start = time.perf_counter()
    hnsw = HNSWIndex(dim=dim, M=16, ef_construction=100, ef_search=64, seed=42)
    hnsw.insert_batch(list(range(n_vectors)), vectors)
    build_ms = (time.perf_counter() - build_start) * 1000.0

    rows = benchmark_ann_vs_bruteforce(
        hnsw,
        queries,
        k=k,
        ef_search_values=(16, 32, 64, 128),
    )

    print("Nous Custom HNSW vs Exact Brute-Force Benchmark")
    print("=" * 64)
    print(
        f"Dataset : {n_vectors:,} vectors x {dim}d | {n_queries} queries | "
        f"k={k} | M=16, ef_construction=100"
    )
    print(f"Build   : {build_ms:.2f} ms (max_level={hnsw.max_level})")
    print()
    print(
        f"{'ef_search':>10} {f'Recall@{k}':>12} {'HNSW (ms)':>12} "
        f"{'Brute (ms)':>12} {'Speedup':>10}"
    )
    print("-" * 64)
    for row in rows:
        print(
            f"{row['ef_search']:>10d} {row['recall_at_k']:>12.4f} "
            f"{row['avg_hnsw_ms']:>12.4f} {row['avg_bruteforce_ms']:>12.4f} "
            f"{row['speedup']:>9.2f}x"
        )
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="python -m app.retrieval.cli",
        description="Nous Persistent Inverted Index CLI (Phase 1 & Phase 2)",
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

    p_update = subparsers.add_parser(
        "update",
        help="Incrementally re-index only added, modified, or deleted files.",
    )
    p_update.add_argument("repo_path", help="Path to the repository to update.")
    p_update.add_argument(
        "--mode",
        choices=("auto", "fs", "git"),
        default="auto",
        help="Change detection mode (default: auto).",
    )
    p_update.add_argument(
        "--index-dir",
        default=None,
        help="Override index directory (default: <repo_path>/.nous/index).",
    )
    p_update.add_argument(
        "--no-compact",
        action="store_true",
        help="Disable automatic compaction even if tombstone ratio exceeds threshold.",
    )
    p_update.set_defaults(func=cmd_update)

    p_compact = subparsers.add_parser(
        "compact",
        help="Compact an existing on-disk index to reclaim tombstones and dead space.",
    )
    p_compact.add_argument("repo_path", help="Path to the indexed repository.")
    p_compact.add_argument(
        "--index-dir",
        default=None,
        help="Override index directory (default: <repo_path>/.nous/index).",
    )
    p_compact.set_defaults(func=cmd_compact)

    p_watch = subparsers.add_parser(
        "watch",
        help="Poll a repository and incrementally update its index on file changes.",
    )
    p_watch.add_argument("repo_path", help="Path to the repository to watch.")
    p_watch.add_argument(
        "--interval",
        type=float,
        default=1.0,
        help="Polling interval in seconds (default: 1.0).",
    )
    p_watch.add_argument(
        "--index-dir",
        default=None,
        help="Override index directory (default: <repo_path>/.nous/index).",
    )
    p_watch.set_defaults(func=cmd_watch)

    p_embed = subparsers.add_parser(
        "embed-index",
        help="Chunk a repository along AST boundaries, embed chunks, and build the HNSW index.",
    )
    p_embed.add_argument("repo_path", help="Path to the repository or file to embed.")
    p_embed.add_argument(
        "--provider",
        choices=("auto", "fastembed", "hashing", "api"),
        default="auto",
        help="Embedding provider to use (default: auto).",
    )
    p_embed.add_argument(
        "--index-dir",
        default=None,
        help="Override index directory (default: <repo_path>/.nous/index).",
    )
    p_embed.set_defaults(func=cmd_embed_index)

    p_sem = subparsers.add_parser(
        "semantic-search",
        help="Run semantic ANN search over an existing on-disk HNSW index.",
    )
    p_sem.add_argument("repo_path", help="Path to the indexed repository.")
    p_sem.add_argument("query", help="Natural-language or conceptual query.")
    p_sem.add_argument(
        "--limit",
        type=int,
        default=5,
        help="Maximum number of results to display (default: 5).",
    )
    p_sem.add_argument(
        "--ef-search",
        type=int,
        default=64,
        help="HNSW beam width during search (default: 64).",
    )
    p_sem.add_argument(
        "--provider",
        choices=("auto", "fastembed", "hashing", "api"),
        default="auto",
        help="Embedding provider override (default: auto from vector_manifest.json).",
    )
    p_sem.add_argument(
        "--index-dir",
        default=None,
        help="Override index directory (default: <repo_path>/.nous/index).",
    )
    p_sem.set_defaults(func=cmd_semantic_search)

    p_bench = subparsers.add_parser(
        "benchmark-ann",
        help="Benchmark custom HNSW Recall@k and latency against exact brute-force cosine search.",
    )
    p_bench.add_argument(
        "--n-vectors",
        type=int,
        default=1500,
        help="Number of synthetic vectors to index (default: 1500).",
    )
    p_bench.add_argument(
        "--dim",
        type=int,
        default=128,
        help="Vector dimensionality (default: 128).",
    )
    p_bench.add_argument(
        "--n-queries",
        type=int,
        default=50,
        help="Number of benchmark queries (default: 50).",
    )
    p_bench.add_argument(
        "--k",
        type=int,
        default=10,
        help="Top-k neighbors for Recall@k (default: 10).",
    )
    p_bench.set_defaults(func=cmd_benchmark_ann)

    return parser


def main(argv: Optional[list[str]] = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    raise SystemExit(main())
