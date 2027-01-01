from concurrent.futures import ThreadPoolExecutor
import hashlib
import os
from pathlib import Path
import tempfile
from typing import Dict, List, Optional, Tuple, Any
from app.config import settings
from app.parsers.factory import ParserFactory
from app.parsers.ripex_parser import RipExASTParser
from app.parsers.symbol_types import FileAST
from app.graph.graph_store import GraphStore
from app.retrieval.engine import PersistentSearchEngine
from app.analysis.metrics import CodeQualityAnalyzer
from app.analysis.git_analytics import GitChurnAnalyzer
from app.analysis.clone_detector import CodeCloneDetector
from app.graph.sequence_generator import SequenceDiagramGenerator
from app.analysis.rules_engine import ArchitectureRulesEngine
from app.analysis.pattern_detector import DesignPatternDetector
from app.facts.fact_extractor import FactExtractor
from app.facts.fact_store import FactStore


class RepoScanner:
    def __init__(self, root_dir: str, index_dir: Optional[str] = None):
        self.root_dir = os.path.abspath(root_dir)
        self.is_single_file = os.path.isfile(self.root_dir)
        self.factory = ParserFactory()
        self.file_asts: Dict[str, FileAST] = {}

        # In single file mode, root_dir parent is used for path relativity,
        # while the persistent index goes into an isolated temp cache dir per file.
        self.base_dir = os.path.dirname(self.root_dir) if self.is_single_file else self.root_dir
        base_dir = self.base_dir
        effective_index_dir = index_dir
        if self.is_single_file and effective_index_dir is None:
            file_hash = hashlib.sha256(self.root_dir.encode("utf-8")).hexdigest()[:16]
            effective_index_dir = os.path.join(
                tempfile.gettempdir(), "nous_single_file_indexes", file_hash
            )
        self.graph_store = GraphStore(base_dir)
        self.search_engine = PersistentSearchEngine(base_dir, index_dir=effective_index_dir)
        self.analyzer = CodeQualityAnalyzer(self.graph_store)
        self.git_analyzer = GitChurnAnalyzer(base_dir, self.graph_store)
        self.clone_detector = CodeCloneDetector(self.graph_store)
        self.sequence_generator = SequenceDiagramGenerator(self.graph_store)
        self.rules_engine = ArchitectureRulesEngine(self.graph_store)
        self.pattern_detector = DesignPatternDetector(self.graph_store)

        # RipEx Fact Extraction & Relational Store
        self.fact_extractor = FactExtractor()
        self.fact_store = FactStore()

    def scan_and_index(self) -> Dict[str, Any]:
        self.file_asts.clear()

        # 1. Collect candidate file paths
        candidate_files: List[str] = []
        if self.is_single_file:
            candidate_files.append(self.root_dir)
        else:
            for dirpath, dirnames, filenames in os.walk(self.root_dir):
                # Prune ignored directories in-place
                dirnames[:] = [
                    d for d in dirnames
                    if d not in settings.DEFAULT_IGNORE_DIRS and not d.startswith(".")
                ]

                for filename in filenames:
                    if filename.startswith("."):
                        continue
                    ext = Path(filename).suffix.lower()
                    if ext in settings.SUPPORTED_EXTENSIONS:
                        candidate_files.append(os.path.join(dirpath, filename))

        # 2. Split into RipEx subprocess files (parallelizable pure-stdlib I/O) vs native files
        ripex_jobs: List[Tuple[str, str, str, RipExASTParser]] = []
        native_jobs: List[Tuple[str, str, str, Any]] = []

        for file_path in candidate_files:
            try:
                stat = os.stat(file_path)
                if stat.st_size > settings.MAX_FILE_SIZE_BYTES:
                    continue
                with open(file_path, "r", encoding="utf-8", errors="replace") as f:
                    content = f.read()
                rel_path = os.path.relpath(file_path, self.base_dir)
                parser = self.factory.get_parser_for_file(file_path)
                if not parser:
                    continue
                if isinstance(parser, RipExASTParser):
                    ripex_jobs.append((file_path, rel_path, content, parser))
                else:
                    native_jobs.append((file_path, rel_path, content, parser))
            except Exception as e:
                print(f"[Scanner] Error reading {file_path}: {e}")

        # Stage 2A: Run ripex.exe subprocesses in parallel (pure stdlib only — zero C/Pydantic calls in threads)
        def _run_ripex_job(job: Tuple[str, str, str, RipExASTParser]) -> Tuple[Optional[Dict[str, Any]], Optional[Exception]]:
            fp, _rel, content, rparser = job
            try:
                return rparser.run_raw(fp, content), None
            except Exception as exc:
                return None, exc

        ripex_results: List[Tuple[Optional[Dict[str, Any]], Optional[Exception]]] = []
        if len(ripex_jobs) <= 2:
            ripex_results = [_run_ripex_job(j) for j in ripex_jobs]
        else:
            max_workers = min(8, max(2, os.cpu_count() or 4), len(ripex_jobs))
            with ThreadPoolExecutor(max_workers=max_workers) as pool:
                ripex_results = list(pool.map(_run_ripex_job, ripex_jobs))

        # Stage 2B: Convert payloads & run Tree-sitter fallbacks strictly on the calling thread
        for (file_path, rel_path, content, rparser), (payload, err) in zip(ripex_jobs, ripex_results):
            if payload is not None:
                try:
                    self.file_asts[file_path] = rparser._convert_ripex_payload_to_ast(
                        file_path, rel_path, content, payload
                    )
                    continue
                except Exception as conv_err:
                    err = conv_err
            # Automatic fallback to pure-Python MultiLanguageASTParser when ripex.exe times out or fails
            # (avoids native C tree-sitter wheel access violations on complex TSX/TS files)
            fallback = self.factory.multi_lang_parser
            if fallback is not None and fallback is not rparser:
                try:
                    print(f"[Scanner] RipEx fallback to MultiLanguageASTParser for {rel_path}: {err}")
                    self.file_asts[file_path] = fallback.parse_file(file_path, rel_path, content)
                    continue
                except Exception as fb_err:
                    print(f"[Scanner] Fallback parse failed for {file_path}: {fb_err}")
            else:
                print(f"[Scanner] Error parsing {file_path}: {err}")

        # Stage 2C: Native non-RipEx files on the calling thread
        for file_path, rel_path, content, parser in native_jobs:
            try:
                self.file_asts[file_path] = parser.parse_file(file_path, rel_path, content)
            except Exception as e:
                print(f"[Scanner] Error parsing {file_path}: {e}")

        # Update graph and search indexes
        self.graph_store.set_file_asts(self.file_asts)
        self.search_engine.index_repository(self.file_asts)

        # RipEx Fact Extraction & Relational Store Loading
        facts, routes = self.fact_extractor.extract_facts(self.file_asts)
        self.fact_store.load_facts(facts, routes)

        return {
            "root_dir": self.root_dir,
            "is_single_file": self.is_single_file,
            "total_files_parsed": len(self.file_asts),
            "total_symbols": len(self.search_engine.symbols),
            "total_chunks": len(self.search_engine.chunks),
            "total_facts": len(self.fact_store.facts),
            "total_routes": len(self.fact_store.routes),
            "languages": list({ast.language for ast in self.file_asts.values()}),
        }

    def close(self) -> None:
        """Release any open on-disk index mmap handles cleanly."""
        if hasattr(self, "search_engine") and self.search_engine is not None:
            self.search_engine.close()

    def _process_file(self, file_path: str):
        try:
            stat = os.stat(file_path)
            if stat.st_size > settings.MAX_FILE_SIZE_BYTES:
                return

            with open(file_path, "r", encoding="utf-8", errors="replace") as f:
                content = f.read()

            rel_path = os.path.relpath(file_path, self.base_dir)
            parser = self.factory.get_parser_for_file(file_path)
            if not parser:
                return

            try:
                self.file_asts[file_path] = parser.parse_file(file_path, rel_path, content)
            except Exception as err:
                if isinstance(parser, RipExASTParser):
                    fallback = self.factory.multi_lang_parser
                    if fallback is not None and fallback is not parser:
                        self.file_asts[file_path] = fallback.parse_file(file_path, rel_path, content)
                        return
                raise err
        except Exception as e:
            print(f"[Scanner] Error parsing {file_path}: {e}")
