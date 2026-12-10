import os
import re
import shutil
import stat
import subprocess
import time
from pathlib import Path
from typing import Optional, Tuple


def _handle_remove_readonly(func, path, _exc_info=None):
    """Clear read-only attributes on Windows (e.g. .git/objects/pack/*) before retrying delete."""
    try:
        os.chmod(path, stat.S_IWRITE)
        func(path)
    except OSError:
        pass


def _force_rmtree(path: Path) -> bool:
    """Recursively delete a directory on Windows even with read-only .git pack files."""
    if not path.exists():
        return True
    try:
        shutil.rmtree(path, onexc=_handle_remove_readonly)
    except TypeError:
        # Python < 3.12 fallback
        shutil.rmtree(path, onerror=_handle_remove_readonly)
    except OSError:
        pass
    return not path.exists()


class GitCloner:
    def __init__(self, base_cache_dir: Optional[str] = None):
        if base_cache_dir:
            self.cache_dir = Path(base_cache_dir)
        else:
            self.cache_dir = Path(__file__).resolve().parent.parent / ".cloned_repos"
        self.cache_dir.mkdir(parents=True, exist_ok=True)

    def is_git_url(self, text: str) -> bool:
        trimmed = text.strip()
        if (
            trimmed.startswith("http://")
            or trimmed.startswith("https://")
            or trimmed.startswith("git@")
            or trimmed.endswith(".git")
            or "github.com/" in trimmed
            or "gitlab.com/" in trimmed
            or "bitbucket.org/" in trimmed
        ):
            return True
        return False

    def normalize_url(self, raw_url: str) -> str:
        trimmed = raw_url.strip().rstrip("/")
        if not trimmed.startswith("http://") and not trimmed.startswith("https://") and not trimmed.startswith("git@"):
            if "github.com" in trimmed or "gitlab.com" in trimmed or "bitbucket.org" in trimmed:
                trimmed = f"https://{trimmed}"
        # Strip GitHub /tree/<branch> or /blob/... web paths back to cloneable repo URL
        tree_match = re.match(
            r"^(https?://(?:github\.com|gitlab\.com)/[^/]+/[^/]+?)(?:/(?:tree|blob)/.*)?$",
            trimmed,
        )
        if tree_match:
            trimmed = tree_match.group(1)
        return trimmed

    def extract_branch_from_url(self, raw_url: str) -> Optional[str]:
        m = re.match(
            r"^https?://(?:github\.com|gitlab\.com)/[^/]+/[^/]+/tree/([^/?#]+)",
            raw_url.strip(),
        )
        return m.group(1) if m else None

    def clone_repository(self, git_url: str, branch: Optional[str] = None) -> Tuple[str, str]:
        """
        Clones a remote git repository non-interactively (--depth 50 --single-branch).
        Returns (local_cloned_dir, repo_name).
        """
        effective_branch = (branch or "").strip() or self.extract_branch_from_url(git_url)
        normalized_url = self.normalize_url(git_url)

        # Derive a clean directory name from URL (e.g. https://github.com/fastapi/fastapi -> fastapi_fastapi)
        clean_name = re.sub(
            r"[^a-zA-Z0-9_\-]",
            "_",
            normalized_url.replace("https://", "")
            .replace("http://", "")
            .replace("github.com/", "")
            .replace(".git", ""),
        )
        clean_name = clean_name.strip("_") or "cloned_repo"
        target_dir = self.cache_dir / clean_name

        git_env = {**os.environ, "GIT_TERMINAL_PROMPT": "0"}

        # If cached repo directory exists, try fast non-interactive reuse/pull when valid
        if target_dir.exists():
            git_dir = target_dir / ".git"
            can_reuse = git_dir.exists()
            if can_reuse and effective_branch:
                try:
                    head_res = subprocess.run(
                        ["git", "-C", str(target_dir), "rev-parse", "--abbrev-ref", "HEAD"],
                        capture_output=True,
                        text=True,
                        encoding="utf-8",
                        errors="replace",
                        timeout=10,
                        env=git_env,
                    )
                    if head_res.returncode != 0 or head_res.stdout.strip() != effective_branch:
                        can_reuse = False
                except Exception:
                    can_reuse = False

            if can_reuse:
                try:
                    res = subprocess.run(
                        ["git", "-C", str(target_dir), "pull", "--ff-only"],
                        capture_output=True,
                        text=True,
                        encoding="utf-8",
                        errors="replace",
                        timeout=20,
                        env=git_env,
                    )
                    if res.returncode == 0:
                        return str(target_dir.resolve()), clean_name
                except Exception:
                    pass

            # Clean stale/broken cache directory (handles Windows read-only .git pack files)
            if not _force_rmtree(target_dir):
                # Directory still locked externally on Windows — allocate fresh directory
                target_dir = self.cache_dir / f"{clean_name}_{int(time.time())}"

        # Fast shallow clone (--depth 50 --single-branch) keeps 50 commits for Time Machine / Drift / Churn
        cmd = ["git", "clone", "--depth", "50", "--single-branch"]
        if effective_branch:
            cmd.extend(["--branch", effective_branch])
        cmd.extend([normalized_url, str(target_dir)])

        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=60,
                env=git_env,
            )
            if proc.returncode != 0:
                if not _force_rmtree(target_dir):
                    target_dir = self.cache_dir / f"{clean_name}_{int(time.time())}_d1"
                cmd_shallow = ["git", "clone", "--depth", "1"]
                if effective_branch:
                    cmd_shallow.extend(["--branch", effective_branch])
                cmd_shallow.extend([normalized_url, str(target_dir)])
                proc_shallow = subprocess.run(
                    cmd_shallow,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=45,
                    env=git_env,
                )
                if proc_shallow.returncode != 0:
                    err_detail = (proc_shallow.stderr or proc.stderr or proc.stdout or "").strip()
                    raise RuntimeError(f"Git clone failed: {err_detail}")
        except subprocess.TimeoutExpired:
            _force_rmtree(target_dir)
            raise RuntimeError("Git clone timed out after 60 seconds. Check URL or network access.")
        except FileNotFoundError:
            raise RuntimeError("'git' command not found on host system. Please ensure git is installed.")

        if not target_dir.exists():
            raise RuntimeError(f"Failed to clone repository from {normalized_url}")

        return str(target_dir.resolve()), clean_name
