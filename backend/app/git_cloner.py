import hashlib
import os
import re
import shutil
import stat
import subprocess
import time
from pathlib import Path
from typing import Optional, Tuple
from urllib.parse import urlsplit

_KNOWN_GIT_HOST_RE = re.compile(
    r"^(?:www\.)?(?:github\.com|gitlab\.com|bitbucket\.org)/[^\s/]+/[^\s/]+",
    re.IGNORECASE,
)
_SCP_GIT_URL_RE = re.compile(
    r"^[A-Za-z0-9._\-]+@[A-Za-z0-9.\-]+:[A-Za-z0-9._\-~]+(?:/[A-Za-z0-9._\-~]+)*(?:\.git)?$"
)
_ALLOWED_SCHEMES = {"http", "https", "ssh"}
_CRED_URL_RE = re.compile(r"([a-zA-Z][a-zA-Z0-9+.\-]*://)([^/\s@]+)@")
_CONTROL_OR_SPACE_RE = re.compile(r"[\s\x00-\x1f\x7f]")


def _redact_url_creds(text: str) -> str:
    return _CRED_URL_RE.sub(r"\1***@", text)


def _handle_remove_readonly(func, path, _exc_info=None):
    """Clear read-only attributes (e.g. .git/objects/pack/*) before retrying delete."""
    try:
        parent = os.path.dirname(path)
        if parent and os.path.isdir(parent):
            pmode = os.stat(parent).st_mode
            if (pmode & (stat.S_IRUSR | stat.S_IWUSR | stat.S_IXUSR)) != (
                stat.S_IRUSR | stat.S_IWUSR | stat.S_IXUSR
            ):
                os.chmod(parent, pmode | stat.S_IRUSR | stat.S_IWUSR | stat.S_IXUSR)
        if os.path.exists(path):
            mode = os.stat(path).st_mode
            add_bits = stat.S_IWUSR | stat.S_IRUSR
            if stat.S_ISDIR(mode):
                add_bits |= stat.S_IXUSR
            os.chmod(path, mode | add_bits)
        func(path)
    except OSError:
        pass


def _force_rmtree(path: Path) -> bool:
    """Recursively delete a directory on Windows/POSIX even with read-only .git pack files."""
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

    def _validate_url(self, url: str) -> str:
        trimmed = (url or "").strip()
        if not trimmed or trimmed.startswith("-") or _CONTROL_OR_SPACE_RE.search(trimmed):
            raise ValueError("Invalid git repository URL.")
        if _SCP_GIT_URL_RE.match(trimmed):
            return trimmed
        parsed = urlsplit(trimmed)
        if parsed.scheme.lower() not in _ALLOWED_SCHEMES or not parsed.hostname:
            raise ValueError(
                f"Unsupported git URL scheme '{parsed.scheme or 'none'}'. Allowed: https, http, ssh, or git@host:repo."
            )
        return trimmed

    def is_git_url(self, text: str) -> bool:
        trimmed = (text or "").strip()
        if not trimmed or trimmed.startswith("-") or _CONTROL_OR_SPACE_RE.search(trimmed):
            return False
        if trimmed.startswith(("http://", "https://", "ssh://")):
            parsed = urlsplit(trimmed)
            return bool(parsed.hostname)
        if _SCP_GIT_URL_RE.match(trimmed):
            return True
        if _KNOWN_GIT_HOST_RE.match(trimmed):
            return True
        # Only treat bare .git suffix as URL if it is not a local filesystem path
        if trimmed.endswith(".git") and not re.match(r"^[A-Za-z]:[\\/]", trimmed) and not trimmed.startswith("/"):
            return True
        return False

    def normalize_url(self, raw_url: str) -> str:
        trimmed = (raw_url or "").strip().rstrip("/")
        if (
            not trimmed.startswith(("http://", "https://", "ssh://", "-"))
            and not _SCP_GIT_URL_RE.match(trimmed)
            and _KNOWN_GIT_HOST_RE.match(trimmed)
        ):
            trimmed = f"https://{trimmed}"
        # Strip GitHub/GitLab /tree/<branch> or /blob/... and Bitbucket /src/... web paths back to repo URL
        tree_match = re.match(
            r"^(https?://(?:www\.)?(?:github\.com|gitlab\.com)/[^/]+/[^/]+?)(?:/(?:tree|blob)/.*)?$",
            trimmed,
            re.IGNORECASE,
        )
        if tree_match:
            trimmed = tree_match.group(1)
        else:
            bb_match = re.match(
                r"^(https?://(?:www\.)?bitbucket\.org/[^/]+/[^/]+?)(?:/src/.*)?$",
                trimmed,
                re.IGNORECASE,
            )
            if bb_match:
                trimmed = bb_match.group(1)
        return trimmed

    def extract_branch_from_url(self, raw_url: str) -> Optional[str]:
        m = re.match(
            r"^https?://(?:www\.)?(?:github\.com|gitlab\.com)/[^/]+/[^/]+/tree/([^/?#]+)",
            (raw_url or "").strip(),
            re.IGNORECASE,
        )
        if m:
            return m.group(1)
        bb = re.match(
            r"^https?://(?:www\.)?bitbucket\.org/[^/]+/[^/]+/src/([^/?#]+)",
            (raw_url or "").strip(),
            re.IGNORECASE,
        )
        return bb.group(1) if bb else None

    def _canonical_compare_url(self, url: str) -> str:
        return re.sub(r"\.git$", "", (url or "").strip().rstrip("/"), flags=re.IGNORECASE).lower()

    def clone_repository(self, git_url: str, branch: Optional[str] = None) -> Tuple[str, str]:
        """
        Clones a remote git repository non-interactively (--depth 50 --single-branch).
        Returns (local_cloned_dir, repo_name).
        """
        effective_branch = (branch or "").strip() or self.extract_branch_from_url(git_url)
        if effective_branch and (
            effective_branch.startswith("-") or _CONTROL_OR_SPACE_RE.search(effective_branch)
        ):
            raise ValueError("Invalid git branch name.")

        normalized_url = self._validate_url(self.normalize_url(git_url))
        safe_url_for_err = _redact_url_creds(normalized_url)

        # Derive a collision-resistant directory name from URL
        slug_base = re.sub(r"^https?://", "", normalized_url, flags=re.IGNORECASE)
        slug_base = re.sub(r"^ssh://", "", slug_base, flags=re.IGNORECASE)
        slug_base = re.sub(r"^github\.com/", "", slug_base, flags=re.IGNORECASE)
        slug_base = re.sub(r"\.git$", "", slug_base, flags=re.IGNORECASE)
        clean_slug = re.sub(r"[^a-zA-Z0-9_\-]", "_", slug_base).strip("_") or "cloned_repo"
        url_hash = hashlib.sha256(normalized_url.encode("utf-8")).hexdigest()[:8]
        clean_name = f"{clean_slug}_{url_hash}"
        target_dir = self.cache_dir / clean_name

        git_env = {
            **os.environ,
            "GIT_TERMINAL_PROMPT": "0",
            "GIT_ALLOW_PROTOCOL": "https:http:ssh",
        }

        # If cached repo directory exists, verify origin URL & branch before fast non-interactive pull
        if target_dir.exists():
            git_dir = target_dir / ".git"
            can_reuse = git_dir.exists()
            if can_reuse:
                try:
                    origin_res = subprocess.run(
                        ["git", "-C", str(target_dir), "remote", "get-url", "origin"],
                        capture_output=True,
                        text=True,
                        encoding="utf-8",
                        errors="replace",
                        timeout=10,
                        env=git_env,
                    )
                    if origin_res.returncode != 0 or (
                        self._canonical_compare_url(origin_res.stdout)
                        != self._canonical_compare_url(normalized_url)
                    ):
                        can_reuse = False
                except Exception:
                    can_reuse = False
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
        cmd.extend(["--", normalized_url, str(target_dir)])

        active_timeout = 60
        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=active_timeout,
                env=git_env,
            )
            if proc.returncode != 0:
                if not _force_rmtree(target_dir):
                    target_dir = self.cache_dir / f"{clean_name}_{int(time.time())}_d1"
                cmd_shallow = ["git", "clone", "--depth", "1"]
                if effective_branch:
                    cmd_shallow.extend(["--branch", effective_branch])
                cmd_shallow.extend(["--", normalized_url, str(target_dir)])
                active_timeout = 45
                proc_shallow = subprocess.run(
                    cmd_shallow,
                    capture_output=True,
                    text=True,
                    encoding="utf-8",
                    errors="replace",
                    timeout=active_timeout,
                    env=git_env,
                )
                if proc_shallow.returncode != 0:
                    err_detail = _redact_url_creds(
                        (proc_shallow.stderr or proc.stderr or proc.stdout or "").strip()
                    )
                    raise RuntimeError(f"Git clone failed: {err_detail}")
        except subprocess.TimeoutExpired:
            _force_rmtree(target_dir)
            raise RuntimeError(
                f"Git clone timed out after {active_timeout} seconds. Check URL or network access."
            )
        except FileNotFoundError:
            raise RuntimeError("'git' command not found on host system. Please ensure git is installed.")

        if not target_dir.exists():
            raise RuntimeError(f"Failed to clone repository from {safe_url_for_err}")

        return str(target_dir.resolve()), clean_name
