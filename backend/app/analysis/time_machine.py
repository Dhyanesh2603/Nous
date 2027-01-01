import os
import subprocess
from datetime import datetime
from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field


class CommitFrame(BaseModel):
    frame_index: int
    commit_hash: str
    short_hash: str
    author_name: str
    author_email: str
    date: str
    timestamp: int
    message: str
    files_changed: int
    additions: int
    deletions: int
    cumulative_loc: int
    active_branch: str
    tags: List[str] = Field(default_factory=list)


class TimeMachineReport(BaseModel):
    repository_name: str
    total_frames: int
    total_authors: int
    oldest_commit_date: str
    latest_commit_date: str
    average_velocity_commits_per_week: float
    frames: List[CommitFrame] = Field(default_factory=list)


class TimeMachineEngine:
    """
    Repository Time Machine & Git Evolution Engine:
    Reconstructs the chronological history of git commits into playback frames,
    tracking velocity, cumulative LOC trajectory, and author activity.
    """

    def __init__(self, root_dir: str):
        self.root_dir = os.path.abspath(root_dir)

    def _resolve_git_dir(self) -> Optional[str]:
        target = self.root_dir
        if os.path.isfile(target):
            target = os.path.dirname(target)

        # Check git rev-parse
        try:
            res = subprocess.run(
                ["git", "rev-parse", "--show-toplevel"],
                cwd=target,
                capture_output=True,
                text=True,
                check=False,
                encoding="utf-8",
                errors="replace",
                timeout=5,
            )
            if res.returncode == 0 and res.stdout.strip():
                top_level = res.stdout.strip()
                if os.path.exists(top_level):
                    return top_level
        except Exception:
            pass

        # Manual walk up looking for .git
        curr = target
        while curr:
            if os.path.exists(os.path.join(curr, ".git")):
                return curr
            parent = os.path.dirname(curr)
            if parent == curr:
                break
            curr = parent

        return target if os.path.exists(target) else None

    def get_frames(self, max_frames: int = 50) -> TimeMachineReport:
        repo_name = os.path.basename(self.root_dir) or "Repository"
        frames: List[CommitFrame] = []
        authors: set = set()

        git_dir = self._resolve_git_dir()
        raw_records: List[str] = []

        if git_dir and os.path.exists(git_dir):
            try:
                cmd = [
                    "git", "log",
                    "--pretty=format:%x1e%H%x1f%h%x1f%an%x1f%ae%x1f%ad%x1f%at%x1f%s",
                    "--date=short",
                    "--numstat",
                    f"-n{max(1, int(max_frames))}",
                ]
                res = subprocess.run(
                    cmd,
                    cwd=git_dir,
                    capture_output=True,
                    text=True,
                    check=False,
                    encoding="utf-8",
                    errors="replace",
                    timeout=15,
                )
                if res.returncode == 0 and res.stdout.strip():
                    raw_records = [r for r in res.stdout.split("\x1e") if r.strip()]
            except Exception:
                raw_records = []

        if not raw_records:
            now_ts = int(datetime.now().timestamp())
            now_str = datetime.now().strftime("%Y-%m-%d")
            fallback = CommitFrame(
                frame_index=0,
                commit_hash="SNAPSHOT_HEAD",
                short_hash="HEAD",
                author_name="Local Workspace",
                author_email="",
                date=now_str,
                timestamp=now_ts,
                message="No Git history available",
                files_changed=0,
                additions=0,
                deletions=0,
                cumulative_loc=0,
                active_branch="",
                tags=[],
            )
            return TimeMachineReport(
                repository_name=repo_name,
                total_frames=1,
                total_authors=0,
                oldest_commit_date=now_str,
                latest_commit_date=now_str,
                average_velocity_commits_per_week=0.0,
                frames=[fallback],
            )

        # Reverse records so frames are chronological (oldest to newest)
        raw_records.reverse()
        running_loc = 0

        # Detect active branch and real tags
        active_branch = "HEAD"
        tags_by_commit: Dict[str, List[str]] = {}
        if git_dir:
            try:
                b_res = subprocess.run(
                    ["git", "rev-parse", "--abbrev-ref", "HEAD"],
                    cwd=git_dir,
                    capture_output=True,
                    text=True,
                    check=False,
                    encoding="utf-8",
                    errors="replace",
                    timeout=5,
                )
                if b_res.returncode == 0 and b_res.stdout.strip():
                    active_branch = b_res.stdout.strip()
            except Exception:
                pass
            try:
                t_res = subprocess.run(
                    ["git", "show-ref", "--tags", "-d"],
                    cwd=git_dir,
                    capture_output=True,
                    text=True,
                    check=False,
                    encoding="utf-8",
                    errors="replace",
                    timeout=5,
                )
                if t_res.returncode == 0 and t_res.stdout.strip():
                    for tline in t_res.stdout.splitlines():
                        tparts = tline.strip().split(None, 1)
                        if len(tparts) != 2:
                            continue
                        tsha, tref = tparts
                        if not tref.startswith("refs/tags/"):
                            continue
                        tname = tref[len("refs/tags/"):]
                        if tname.endswith("^{}"):
                            tname = tname[:-3]
                            # Prefer peeled target commit for annotated tags
                            for existing_sha, existing_tags in list(tags_by_commit.items()):
                                if tname in existing_tags and existing_sha != tsha:
                                    existing_tags.remove(tname)
                        tags_by_commit.setdefault(tsha, [])
                        if tname not in tags_by_commit[tsha]:
                            tags_by_commit[tsha].append(tname)
            except Exception:
                pass

        for idx, record in enumerate(raw_records):
            rec_lines = record.splitlines()
            if not rec_lines:
                continue
            parts = rec_lines[0].split("\x1f", 6)
            if len(parts) < 7:
                continue

            c_full, c_short, author, email, date_str, ts_str, msg = parts
            authors.add(author)

            adds = 0
            dels = 0
            files_changed = 0
            for stat_line in rec_lines[1:]:
                cols = stat_line.split("\t", 2)
                if len(cols) < 3:
                    continue
                files_changed += 1
                if cols[0].isdigit():
                    adds += int(cols[0])
                if cols[1].isdigit():
                    dels += int(cols[1])

            running_loc = max(0, running_loc + adds - dels)
            commit_ts = int(ts_str) if ts_str.isdigit() else int(datetime.now().timestamp())

            tag_list = list(tags_by_commit.get(c_full, []))
            if idx == len(raw_records) - 1 and "HEAD" not in tag_list:
                tag_list.append("HEAD")

            frames.append(
                CommitFrame(
                    frame_index=len(frames),
                    commit_hash=c_full,
                    short_hash=c_short,
                    author_name=author,
                    author_email=email,
                    date=date_str,
                    timestamp=commit_ts,
                    message=msg,
                    files_changed=files_changed,
                    additions=adds,
                    deletions=dels,
                    cumulative_loc=running_loc,
                    active_branch=active_branch,
                    tags=tag_list,
                )
            )

        oldest = frames[0].date if frames else ""
        latest = frames[-1].date if frames else ""
        if len(frames) >= 2:
            span_seconds = max(0, frames[-1].timestamp - frames[0].timestamp)
            weeks = max(1.0, span_seconds / (7 * 86400))
            velocity = round(len(frames) / weeks, 1)
        elif frames:
            velocity = float(len(frames))
        else:
            velocity = 0.0

        return TimeMachineReport(
            repository_name=repo_name,
            total_frames=len(frames),
            total_authors=len(authors),
            oldest_commit_date=oldest,
            latest_commit_date=latest,
            average_velocity_commits_per_week=velocity,
            frames=frames,
        )
