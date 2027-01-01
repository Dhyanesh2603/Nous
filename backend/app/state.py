from __future__ import annotations

import os
import threading
from typing import Any, Optional

from app.scanner import RepoScanner


class AppState:
    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.scanner: Optional[RepoScanner] = None
        self.current_repo_path: Optional[str] = None
        self.is_indexing: bool = False
        self._retrieval_service: Any = None
        self._retrieval_scanner_id: Optional[int] = None
        self._memory_store: Any = None
        self._memory_store_root: Optional[str] = None

    def _close_cached_resources_locked(self) -> None:
        if self._retrieval_service is not None:
            try:
                self._retrieval_service.close()
            except Exception:
                pass
            self._retrieval_service = None
            self._retrieval_scanner_id = None
        if self.scanner is not None:
            try:
                self.scanner.close()
            except Exception:
                pass
        self._memory_store = None
        self._memory_store_root = None

    def get_retrieval_service(self) -> Any:
        with self._lock:
            if self.scanner is None:
                return None
            sid = id(self.scanner)
            if self._retrieval_service is None or self._retrieval_scanner_id != sid:
                if self._retrieval_service is not None:
                    try:
                        self._retrieval_service.close()
                    except Exception:
                        pass
                from app.retrieval.service import RetrievalService

                self._retrieval_service = RetrievalService(self.scanner)
                self._retrieval_scanner_id = sid
            return self._retrieval_service

    def get_memory_store(self) -> Any:
        with self._lock:
            if self.scanner is None:
                return None
            base_dir = os.path.normcase(
                os.path.abspath(
                    getattr(
                        self.scanner,
                        "base_dir",
                        getattr(self.scanner.search_engine, "root_dir", self.scanner.root_dir),
                    )
                )
            )
            if self._memory_store is None or self._memory_store_root != base_dir:
                from app.memory.store import RepositoryMemoryStore

                self._memory_store = RepositoryMemoryStore(base_dir)
                self._memory_store_root = base_dir
            return self._memory_store

    def load_repository(self, path: str) -> dict:
        norm_path = os.path.abspath(path)
        if not os.path.exists(norm_path):
            raise ValueError(f"Path does not exist: {norm_path}")

        with self._lock:
            # Stop watcher if switching to a different repository (non-joining to avoid deadlock)
            if self.current_repo_path is not None and os.path.abspath(self.current_repo_path) != norm_path:
                try:
                    from app.watcher import repo_watcher

                    if repo_watcher.is_watching:
                        repo_watcher.stop_watching(join=False)
                except Exception:
                    pass

            self.is_indexing = True
            new_scanner: Optional[RepoScanner] = None
            try:
                # Release active mmap handles before building/overwriting index files on Windows
                self._close_cached_resources_locked()
                self.scanner = None

                new_scanner = RepoScanner(norm_path)
                stats = new_scanner.scan_and_index()
                self.scanner = new_scanner
                self.current_repo_path = norm_path
                new_scanner = None
                return stats
            except Exception:
                self.current_repo_path = None
                if new_scanner is not None:
                    try:
                        new_scanner.close()
                    except Exception:
                        pass
                raise
            finally:
                self.is_indexing = False

    def reload_if_current(self, expected_path: str) -> Optional[dict]:
        """Atomically reload repository only if it is still the active repo."""
        norm_expected = os.path.abspath(expected_path)
        with self._lock:
            if not self.current_repo_path or os.path.abspath(self.current_repo_path) != norm_expected:
                return None
            return self.load_repository(norm_expected)

    def reset(self) -> None:
        """Clears all in-memory repository caches, closes mmap handles, and stops watchers."""
        with self._lock:
            try:
                from app.watcher import repo_watcher

                if repo_watcher.is_watching:
                    repo_watcher.stop_watching(join=False)
            except Exception:
                pass
            self._close_cached_resources_locked()
            self.scanner = None
            self.current_repo_path = None
            self.is_indexing = False


app_state = AppState()
