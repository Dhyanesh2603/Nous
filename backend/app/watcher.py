import os
import threading
from pathlib import Path
from typing import Optional, Dict

from app.config import settings
from app.state import app_state


class RepoWatcher:
    def __init__(self):
        self._lock = threading.RLock()
        self.is_watching = False
        self.watched_path: Optional[str] = None
        self._thread: Optional[threading.Thread] = None
        self._stop_event: Optional[threading.Event] = None

    def start_watching(self, path: str):
        norm_path = os.path.abspath(path)
        with self._lock:
            if self.is_watching and self.watched_path == norm_path:
                return
            old_event = self._stop_event
            old_thread = self._thread
            if old_event is not None:
                old_event.set()

            stop_event = threading.Event()
            self.watched_path = norm_path
            self.is_watching = True
            self._stop_event = stop_event
            initial_mtimes = self._snapshot_mtimes(norm_path)
            thread = threading.Thread(
                target=self._watch_loop,
                args=(norm_path, stop_event, initial_mtimes),
                daemon=True,
            )
            self._thread = thread
            thread.start()

        if old_thread is not None and old_thread is not threading.current_thread():
            old_thread.join(timeout=2.0)
        print(f"[RepoWatcher] Started watching: {norm_path}")

    def stop_watching(self, join: bool = True):
        with self._lock:
            was_watching = self.is_watching
            old_event = self._stop_event
            old_thread = self._thread
            if old_event is not None:
                old_event.set()
            self.is_watching = False
            self.watched_path = None
            self._stop_event = None
            self._thread = None

        if join and old_thread is not None and old_thread is not threading.current_thread():
            old_thread.join(timeout=2.0)
        if was_watching:
            print("[RepoWatcher] Stopped watching.")

    def _snapshot_mtimes(self, target_path: str) -> Dict[str, float]:
        snapshot: Dict[str, float] = {}
        if not target_path or not os.path.exists(target_path):
            return snapshot

        if os.path.isfile(target_path):
            try:
                snapshot[target_path] = os.path.getmtime(target_path)
            except OSError:
                pass
            return snapshot

        for dirpath, dirnames, filenames in os.walk(target_path):
            dirnames[:] = [
                d for d in dirnames
                if d not in settings.DEFAULT_IGNORE_DIRS and not d.startswith(".")
            ]
            for f in filenames:
                if f.startswith("."):
                    continue
                ext = Path(f).suffix.lower()
                if ext in settings.SUPPORTED_EXTENSIONS:
                    full_p = os.path.join(dirpath, f)
                    try:
                        snapshot[full_p] = os.path.getmtime(full_p)
                    except OSError:
                        pass
        return snapshot

    def _watch_loop(
        self,
        target_path: str,
        stop_event: threading.Event,
        mtimes: Dict[str, float],
    ):
        while not stop_event.wait(1.5):
            if not os.path.exists(target_path):
                if mtimes:
                    mtimes = {}
                continue

            current = self._snapshot_mtimes(target_path)
            changed = current != mtimes
            if changed:
                mtimes = current

            if changed and not stop_event.is_set():
                print(f"[RepoWatcher] Detected file changes in {target_path}. Reloading...")
                try:
                    app_state.reload_if_current(target_path)
                except Exception as e:
                    print(f"[RepoWatcher] Reload error: {e}")


repo_watcher = RepoWatcher()
