"""Custom binary storage primitives for Nous's on-disk persistent inverted index.

Implements memory-mapped readers and sequential binary writers for:
- ``manifest.json``: Index metadata, stats, tombstones, and file-to-doc mappings
- ``doc_store.bin`` / ``doc_store.idx``: Length-prefixed UTF-8 JSON documents with O(1) offset lookup
- ``terms.dict`` / ``terms.idx``: Lexicographically sorted term dictionary with binary search over mmap
- ``postings.bin``: Binary packed postings lists (doc_id, tf, uint16 positions)
"""

from __future__ import annotations

import hashlib
import json
import mmap
import os
import struct
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, BinaryIO, Iterable, Iterator, Optional

MAGIC = "NOUSIDX1"
FORMAT_VERSION = 1

# Fixed-width 16-byte document index record: (doc_id: uint32, byte_offset: uint64, byte_len: uint32)
DOC_IDX_STRUCT = struct.Struct("<IQI")

_UINT16_STRUCT = struct.Struct("<H")
_UINT32_STRUCT = struct.Struct("<I")
_UINT64_STRUCT = struct.Struct("<Q")
_TERM_META_STRUCT = struct.Struct("<IQI")  # (doc_freq: uint32, postings_offset: uint64, postings_len: uint32)
_POSTING_HEADER_STRUCT = struct.Struct("<IHH")  # (doc_id: uint32, tf: uint16, pos_count: uint16)

_MAX_UINT16 = 65535


@dataclass
class Posting:
    """Single document posting within a term's postings list."""

    doc_id: int
    tf: int
    positions: list[int] = field(default_factory=list)


@dataclass
class TermEntry:
    """Term dictionary record pointing to a postings block in ``postings.bin``."""

    term: str
    doc_freq: int
    postings_offset: int
    postings_len: int


@dataclass
class IndexManifest:
    """Persistent index metadata stored in ``manifest.json``."""

    magic: str = MAGIC
    version: int = FORMAT_VERSION
    doc_count: int = 0
    live_doc_count: int = 0
    term_count: int = 0
    avg_doc_len: float = 0.0
    total_tokens: int = 0
    next_doc_id: int = 0
    tombstones: list[int] = field(default_factory=list)
    file_to_doc_ids: dict[str, list[int]] = field(default_factory=dict)
    file_fingerprints: dict[str, dict[str, Any]] = field(default_factory=dict)
    last_indexed_commit: Optional[str] = None
    lexical_generation: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "magic": self.magic,
            "version": self.version,
            "doc_count": self.doc_count,
            "live_doc_count": self.live_doc_count,
            "term_count": self.term_count,
            "avg_doc_len": self.avg_doc_len,
            "total_tokens": self.total_tokens,
            "next_doc_id": self.next_doc_id,
            "tombstones": list(self.tombstones),
            "file_to_doc_ids": {k: list(v) for k, v in self.file_to_doc_ids.items()},
            "file_fingerprints": {
                str(k): {
                    "mtime_ns": int(v.get("mtime_ns", 0)),
                    "size": int(v.get("size", 0)),
                    "sha256": str(v.get("sha256", "")),
                }
                for k, v in self.file_fingerprints.items()
            },
            "last_indexed_commit": self.last_indexed_commit,
            "lexical_generation": self.lexical_generation,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> IndexManifest:
        magic = data.get("magic", MAGIC)
        version = int(data.get("version", FORMAT_VERSION))
        if magic != MAGIC:
            raise ValueError(f"Invalid index magic: expected {MAGIC!r}, got {magic!r}")
        if version != FORMAT_VERSION:
            raise ValueError(
                f"Unsupported index format version: expected {FORMAT_VERSION}, got {version}"
            )
        raw_fingerprints = data.get("file_fingerprints") or {}
        file_fingerprints: dict[str, dict[str, Any]] = {
            str(k): {
                "mtime_ns": int(v.get("mtime_ns", 0)),
                "size": int(v.get("size", 0)),
                "sha256": str(v.get("sha256", "")),
            }
            for k, v in raw_fingerprints.items()
            if isinstance(v, dict)
        }
        raw_commit = data.get("last_indexed_commit")
        last_indexed_commit = str(raw_commit) if raw_commit is not None else None
        raw_gen = data.get("lexical_generation")
        lexical_generation = str(raw_gen) if raw_gen is not None else ""
        return cls(
            magic=magic,
            version=version,
            doc_count=int(data.get("doc_count", 0)),
            live_doc_count=int(data.get("live_doc_count", 0)),
            term_count=int(data.get("term_count", 0)),
            avg_doc_len=float(data.get("avg_doc_len", 0.0)),
            total_tokens=int(data.get("total_tokens", 0)),
            next_doc_id=int(data.get("next_doc_id", 0)),
            tombstones=[int(x) for x in data.get("tombstones", [])],
            file_to_doc_ids={
                str(k): [int(doc_id) for doc_id in v]
                for k, v in data.get("file_to_doc_ids", {}).items()
            },
            file_fingerprints=file_fingerprints,
            last_indexed_commit=last_indexed_commit,
            lexical_generation=lexical_generation,
        )

    def save(self, path: str | Path) -> None:
        target = Path(path)
        target.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = target.with_suffix(target.suffix + ".tmp")
        payload = json.dumps(self.to_dict(), indent=2, sort_keys=True)
        with open(tmp_path, "w", encoding="utf-8") as fh:
            fh.write(payload)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(tmp_path, target)

    @classmethod
    def load(cls, path: str | Path) -> IndexManifest:
        with open(Path(path), "r", encoding="utf-8") as fh:
            data = json.load(fh)
        return cls.from_dict(data)


def compute_file_fingerprint(path: str | Path) -> dict[str, Any]:
    """Compute a file fingerprint containing ``mtime_ns``, ``size``, and ``sha256``."""
    target = Path(path)
    stat = target.stat()
    hasher = hashlib.sha256()
    with open(target, "rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            hasher.update(chunk)
    return {
        "mtime_ns": int(stat.st_mtime_ns),
        "size": int(stat.st_size),
        "sha256": hasher.hexdigest(),
    }


def pack_postings(postings: list[Posting]) -> bytes:
    """Serialize a list of ``Posting`` objects into compact binary form.

    Format:
        ``<I`` (num_postings)
        For each posting:
            ``<IHH`` (doc_id, tf, pos_count)
            ``<{pos_count}H`` (positions)
    """
    parts: list[bytes] = [_UINT32_STRUCT.pack(len(postings))]
    for p in postings:
        tf = min(max(int(p.tf), 0), _MAX_UINT16)
        raw_positions = p.positions[:_MAX_UINT16]
        pos_count = len(raw_positions)
        parts.append(_POSTING_HEADER_STRUCT.pack(int(p.doc_id), tf, pos_count))
        if pos_count:
            clamped = [min(max(int(pos), 0), _MAX_UINT16) for pos in raw_positions]
            parts.append(struct.pack(f"<{pos_count}H", *clamped))
    return b"".join(parts)


def unpack_postings(data: bytes) -> list[Posting]:
    """Deserialize binary postings produced by ``pack_postings``."""
    if not data:
        return []

    num_postings = _UINT32_STRUCT.unpack_from(data, 0)[0]
    offset = _UINT32_STRUCT.size
    result: list[Posting] = []
    header_size = _POSTING_HEADER_STRUCT.size

    for _ in range(num_postings):
        doc_id, tf, pos_count = _POSTING_HEADER_STRUCT.unpack_from(data, offset)
        offset += header_size
        if pos_count:
            positions = list(struct.unpack_from(f"<{pos_count}H", data, offset))
            offset += pos_count * 2
        else:
            positions = []
        result.append(Posting(doc_id=doc_id, tf=tf, positions=positions))

    return result


def _open_mmap_readonly(path: Path) -> tuple[Optional[BinaryIO], Optional[mmap.mmap], int]:
    """Open a file read-only and memory-map it, gracefully handling missing or empty files."""
    if not path.exists():
        return None, None, 0
    size = path.stat().st_size
    if size == 0:
        return None, None, 0
    fh = open(path, "rb")
    try:
        mm = mmap.mmap(fh.fileno(), 0, access=mmap.ACCESS_READ)
    except Exception:
        fh.close()
        raise
    return fh, mm, size


def _close_mmap_and_file(mm: Optional[mmap.mmap], fh: Optional[BinaryIO]) -> None:
    """Close an mmap object before its underlying file handle (required on Windows)."""
    if mm is not None:
        try:
            mm.close()
        except Exception:
            pass
    if fh is not None:
        try:
            fh.close()
        except Exception:
            pass


class DocStoreWriter:
    """Appends/writes document payloads to ``doc_store.bin`` and 16-byte offsets to ``doc_store.idx``."""

    def __init__(self, index_dir: str | Path, append: bool = False) -> None:
        self.index_dir = Path(index_dir)
        self.index_dir.mkdir(parents=True, exist_ok=True)
        self.bin_path = self.index_dir / "doc_store.bin"
        self.idx_path = self.index_dir / "doc_store.idx"

        mode = "ab" if append else "wb"
        self._bin_fh: Optional[BinaryIO] = open(self.bin_path, mode)
        try:
            self._idx_fh: Optional[BinaryIO] = open(self.idx_path, mode)
        except Exception:
            self._bin_fh.close()
            self._bin_fh = None
            raise

        self._bin_offset: int = self.bin_path.stat().st_size if append else 0

    def write_doc(self, doc_id: int, doc: dict[str, Any]) -> tuple[int, int]:
        """Write a single document dict and return ``(byte_offset, json_byte_len)``."""
        if self._bin_fh is None or self._idx_fh is None:
            raise ValueError("DocStoreWriter is closed")

        payload = json.dumps(doc, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        payload_len = len(payload)
        offset = self._bin_offset

        self._bin_fh.write(_UINT32_STRUCT.pack(payload_len))
        self._bin_fh.write(payload)
        self._idx_fh.write(DOC_IDX_STRUCT.pack(int(doc_id), offset, payload_len))

        self._bin_offset += _UINT32_STRUCT.size + payload_len
        return offset, payload_len

    def flush(self) -> None:
        if self._bin_fh is not None:
            self._bin_fh.flush()
        if self._idx_fh is not None:
            self._idx_fh.flush()

    def close(self) -> None:
        if self._bin_fh is not None:
            self._bin_fh.flush()
            self._bin_fh.close()
            self._bin_fh = None
        if self._idx_fh is not None:
            self._idx_fh.flush()
            self._idx_fh.close()
            self._idx_fh = None

    def __enter__(self) -> DocStoreWriter:
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self.close()


class DocStoreReader:
    """Memory-mapped reader for ``doc_store.bin`` and ``doc_store.idx`` with O(1) doc_id lookup."""

    def __init__(self, index_dir: str | Path) -> None:
        self.index_dir = Path(index_dir)
        self.bin_path = self.index_dir / "doc_store.bin"
        self.idx_path = self.index_dir / "doc_store.idx"

        self._bin_fh, self._bin_mm, self._bin_size = _open_mmap_readonly(self.bin_path)
        try:
            self._idx_fh, self._idx_mm, self._idx_size = _open_mmap_readonly(self.idx_path)
        except Exception:
            _close_mmap_and_file(self._bin_mm, self._bin_fh)
            self._bin_mm = None
            self._bin_fh = None
            raise

        self._count: int = self._idx_size // DOC_IDX_STRUCT.size

    @property
    def doc_count(self) -> int:
        return self._count

    def _lookup_record(self, doc_id: int) -> Optional[tuple[int, int]]:
        """Return ``(byte_offset, byte_len)`` for ``doc_id`` or ``None`` if absent."""
        if self._idx_mm is None or self._count == 0 or doc_id < 0:
            return None

        record_size = DOC_IDX_STRUCT.size

        # O(1) direct index fast path for contiguous 0..N-1 doc_ids.
        if doc_id < self._count:
            rec_id, byte_offset, byte_len = DOC_IDX_STRUCT.unpack_from(
                self._idx_mm, doc_id * record_size
            )
            if rec_id == doc_id:
                return byte_offset, byte_len

        # Fallback O(log N) binary search if doc_ids are sparse or non-contiguous.
        lo = 0
        hi = self._count - 1
        while lo <= hi:
            mid = (lo + hi) // 2
            rec_id, byte_offset, byte_len = DOC_IDX_STRUCT.unpack_from(
                self._idx_mm, mid * record_size
            )
            if rec_id == doc_id:
                return byte_offset, byte_len
            if rec_id < doc_id:
                lo = mid + 1
            else:
                hi = mid - 1
        return None

    def get_doc(self, doc_id: int) -> Optional[dict[str, Any]]:
        """Fetch and decode the document dict for ``doc_id`` via mmap."""
        if self._bin_mm is None:
            return None
        loc = self._lookup_record(doc_id)
        if loc is None:
            return None

        byte_offset, _ = loc
        if byte_offset + _UINT32_STRUCT.size > self._bin_size:
            return None
        json_len = _UINT32_STRUCT.unpack_from(self._bin_mm, byte_offset)[0]
        start = byte_offset + _UINT32_STRUCT.size
        end = start + json_len
        if end > self._bin_size:
            return None
        raw = self._bin_mm[start:end]
        return json.loads(raw.decode("utf-8"))

    def iter_docs(self) -> Iterator[tuple[int, dict[str, Any]]]:
        """Iterate over all ``(doc_id, doc)`` records stored in the doc store."""
        if self._idx_mm is None or self._bin_mm is None:
            return
        record_size = DOC_IDX_STRUCT.size
        for i in range(self._count):
            rec_id, byte_offset, _ = DOC_IDX_STRUCT.unpack_from(self._idx_mm, i * record_size)
            if byte_offset + _UINT32_STRUCT.size > self._bin_size:
                continue
            json_len = _UINT32_STRUCT.unpack_from(self._bin_mm, byte_offset)[0]
            start = byte_offset + _UINT32_STRUCT.size
            end = start + json_len
            if end > self._bin_size:
                continue
            raw = self._bin_mm[start:end]
            yield rec_id, json.loads(raw.decode("utf-8"))

    def close(self) -> None:
        _close_mmap_and_file(self._idx_mm, self._idx_fh)
        self._idx_mm = None
        self._idx_fh = None
        _close_mmap_and_file(self._bin_mm, self._bin_fh)
        self._bin_mm = None
        self._bin_fh = None

    def __enter__(self) -> DocStoreReader:
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self.close()


class TermDictWriter:
    """Writes sorted ``TermEntry`` records to ``terms.dict`` and a ``<Q`` offset table to ``terms.idx``."""

    def __init__(self, index_dir: str | Path) -> None:
        self.index_dir = Path(index_dir)
        self.index_dir.mkdir(parents=True, exist_ok=True)
        self.dict_path = self.index_dir / "terms.dict"
        self.idx_path = self.index_dir / "terms.idx"
        self._dict_tmp = self.index_dir / "terms.dict.tmp"
        self._idx_tmp = self.index_dir / "terms.idx.tmp"

        self._dict_fh: Optional[BinaryIO] = open(self._dict_tmp, "wb")
        try:
            self._idx_fh: Optional[BinaryIO] = open(self._idx_tmp, "wb")
        except Exception:
            self._dict_fh.close()
            self._dict_fh = None
            try:
                self._dict_tmp.unlink(missing_ok=True)
            except OSError:
                pass
            raise

        self._dict_offset: int = 0
        self._count: int = 0
        self._aborted: bool = False

    def write_entry(self, entry: TermEntry) -> None:
        """Write a single ``TermEntry`` (caller must supply entries in sorted term order)."""
        if self._dict_fh is None or self._idx_fh is None:
            raise ValueError("TermDictWriter is closed")

        term_bytes = entry.term.encode("utf-8")
        if len(term_bytes) > _MAX_UINT16:
            raise ValueError(f"Term exceeds maximum uint16 byte length: {len(term_bytes)}")

        self._idx_fh.write(_UINT64_STRUCT.pack(self._dict_offset))
        record = (
            _UINT16_STRUCT.pack(len(term_bytes))
            + term_bytes
            + _TERM_META_STRUCT.pack(
                int(entry.doc_freq),
                int(entry.postings_offset),
                int(entry.postings_len),
            )
        )
        self._dict_fh.write(record)
        self._dict_offset += len(record)
        self._count += 1

    def write_entries(self, entries: Iterable[TermEntry]) -> int:
        """Sort entries lexicographically by term and write them all. Returns count written."""
        sorted_entries = sorted(entries, key=lambda e: e.term)
        for entry in sorted_entries:
            self.write_entry(entry)
        return len(sorted_entries)

    def flush(self) -> None:
        if self._dict_fh is not None:
            self._dict_fh.flush()
        if self._idx_fh is not None:
            self._idx_fh.flush()

    def close(self, commit: bool = True) -> None:
        should_commit = commit and not self._aborted
        had_open = self._dict_fh is not None or self._idx_fh is not None
        if self._dict_fh is not None:
            self._dict_fh.flush()
            if should_commit:
                os.fsync(self._dict_fh.fileno())
            self._dict_fh.close()
            self._dict_fh = None
        if self._idx_fh is not None:
            self._idx_fh.flush()
            if should_commit:
                os.fsync(self._idx_fh.fileno())
            self._idx_fh.close()
            self._idx_fh = None

        if not had_open:
            return
        if should_commit:
            os.replace(self._dict_tmp, self.dict_path)
            os.replace(self._idx_tmp, self.idx_path)
        else:
            for tmp in (self._dict_tmp, self._idx_tmp):
                try:
                    tmp.unlink(missing_ok=True)
                except OSError:
                    pass

    def __enter__(self) -> TermDictWriter:
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        if exc_type is not None:
            self._aborted = True
        self.close(commit=(exc_type is None))


class TermDictReader:
    """Memory-mapped term dictionary supporting O(log V) binary search without loading all terms."""

    def __init__(self, index_dir: str | Path) -> None:
        self.index_dir = Path(index_dir)
        self.dict_path = self.index_dir / "terms.dict"
        self.idx_path = self.index_dir / "terms.idx"

        self._dict_fh, self._dict_mm, self._dict_size = _open_mmap_readonly(self.dict_path)
        try:
            self._idx_fh, self._idx_mm, self._idx_size = _open_mmap_readonly(self.idx_path)
        except Exception:
            _close_mmap_and_file(self._dict_mm, self._dict_fh)
            self._dict_mm = None
            self._dict_fh = None
            raise

        self._fallback_offsets: Optional[list[int]] = None
        if self._idx_mm is not None:
            self._count = self._idx_size // _UINT64_STRUCT.size
        elif self._dict_mm is not None:
            # Fallback if terms.idx is missing: scan record boundaries once.
            offsets: list[int] = []
            pos = 0
            meta_size = _TERM_META_STRUCT.size
            while pos + _UINT16_STRUCT.size <= self._dict_size:
                term_len = _UINT16_STRUCT.unpack_from(self._dict_mm, pos)[0]
                next_pos = pos + _UINT16_STRUCT.size + term_len + meta_size
                if next_pos > self._dict_size:
                    break
                offsets.append(pos)
                pos = next_pos
            self._fallback_offsets = offsets
            self._count = len(offsets)
        else:
            self._count = 0

    @property
    def term_count(self) -> int:
        return self._count

    def _get_record_offset(self, index: int) -> int:
        if self._idx_mm is not None:
            return _UINT64_STRUCT.unpack_from(self._idx_mm, index * _UINT64_STRUCT.size)[0]
        assert self._fallback_offsets is not None
        return self._fallback_offsets[index]

    def _read_entry_at(self, rec_offset: int) -> TermEntry:
        assert self._dict_mm is not None
        term_len = _UINT16_STRUCT.unpack_from(self._dict_mm, rec_offset)[0]
        term_start = rec_offset + _UINT16_STRUCT.size
        term_end = term_start + term_len
        term = self._dict_mm[term_start:term_end].decode("utf-8")
        doc_freq, postings_offset, postings_len = _TERM_META_STRUCT.unpack_from(
            self._dict_mm, term_end
        )
        return TermEntry(
            term=term,
            doc_freq=doc_freq,
            postings_offset=postings_offset,
            postings_len=postings_len,
        )

    def lookup(self, term: str) -> Optional[TermEntry]:
        """Perform binary search over mmap'd ``terms.dict`` for ``term``."""
        if self._dict_mm is None or self._count == 0:
            return None

        target = term.encode("utf-8")
        lo = 0
        hi = self._count - 1

        while lo <= hi:
            mid = (lo + hi) // 2
            rec_offset = self._get_record_offset(mid)
            term_len = _UINT16_STRUCT.unpack_from(self._dict_mm, rec_offset)[0]
            term_start = rec_offset + _UINT16_STRUCT.size
            term_end = term_start + term_len
            mid_bytes = self._dict_mm[term_start:term_end]

            if mid_bytes == target:
                doc_freq, postings_offset, postings_len = _TERM_META_STRUCT.unpack_from(
                    self._dict_mm, term_end
                )
                return TermEntry(
                    term=term,
                    doc_freq=doc_freq,
                    postings_offset=postings_offset,
                    postings_len=postings_len,
                )
            if mid_bytes < target:
                lo = mid + 1
            else:
                hi = mid - 1

        return None

    def prefix_search(self, prefix: str, limit: int = 50) -> list[TermEntry]:
        """Return up to ``limit`` ``TermEntry`` records whose term starts with ``prefix``."""
        if self._dict_mm is None or self._count == 0 or limit <= 0:
            return []

        target = prefix.encode("utf-8")
        lo = 0
        hi = self._count
        while lo < hi:
            mid = (lo + hi) // 2
            rec_offset = self._get_record_offset(mid)
            term_len = _UINT16_STRUCT.unpack_from(self._dict_mm, rec_offset)[0]
            term_start = rec_offset + _UINT16_STRUCT.size
            mid_bytes = self._dict_mm[term_start : term_start + term_len]
            if mid_bytes < target:
                lo = mid + 1
            else:
                hi = mid

        matches: list[TermEntry] = []
        idx = lo
        while idx < self._count and len(matches) < limit:
            rec_offset = self._get_record_offset(idx)
            term_len = _UINT16_STRUCT.unpack_from(self._dict_mm, rec_offset)[0]
            term_start = rec_offset + _UINT16_STRUCT.size
            term_bytes = self._dict_mm[term_start : term_start + term_len]
            if not term_bytes.startswith(target):
                break
            matches.append(self._read_entry_at(rec_offset))
            idx += 1
        return matches

    def iter_entries(self) -> Iterator[TermEntry]:
        """Iterate over all ``TermEntry`` records in sorted order."""
        if self._dict_mm is None or self._count == 0:
            return
        for i in range(self._count):
            yield self._read_entry_at(self._get_record_offset(i))

    def close(self) -> None:
        _close_mmap_and_file(self._idx_mm, self._idx_fh)
        self._idx_mm = None
        self._idx_fh = None
        _close_mmap_and_file(self._dict_mm, self._dict_fh)
        self._dict_mm = None
        self._dict_fh = None
        self._fallback_offsets = None

    def __enter__(self) -> TermDictReader:
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self.close()


class PostingsWriter:
    """Writes/appends binary packed postings lists to ``postings.bin``."""

    def __init__(self, index_dir: str | Path, append: bool = False) -> None:
        self.index_dir = Path(index_dir)
        self.index_dir.mkdir(parents=True, exist_ok=True)
        self.bin_path = self.index_dir / "postings.bin"

        mode = "ab" if append else "wb"
        self._fh: Optional[BinaryIO] = open(self.bin_path, mode)
        self._offset: int = self.bin_path.stat().st_size if append else 0

    def write_postings(self, postings: list[Posting]) -> tuple[int, int]:
        """Pack and write postings, returning ``(byte_offset, byte_len)``."""
        if self._fh is None:
            raise ValueError("PostingsWriter is closed")
        data = pack_postings(postings)
        offset = self._offset
        self._fh.write(data)
        self._offset += len(data)
        return offset, len(data)

    def flush(self) -> None:
        if self._fh is not None:
            self._fh.flush()

    def close(self) -> None:
        if self._fh is not None:
            self._fh.flush()
            self._fh.close()
            self._fh = None

    def __enter__(self) -> PostingsWriter:
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self.close()


class PostingsReader:
    """Memory-mapped reader for on-demand postings retrieval from ``postings.bin``."""

    def __init__(self, index_dir: str | Path) -> None:
        self.index_dir = Path(index_dir)
        self.bin_path = self.index_dir / "postings.bin"
        self._fh, self._mm, self._size = _open_mmap_readonly(self.bin_path)

    def read_postings(self, offset: int, length: int) -> list[Posting]:
        """Slice ``[offset : offset + length]`` from mmap and unpack ``list[Posting]``."""
        if self._mm is None or length <= 0 or offset < 0 or offset + length > self._size:
            return []
        raw = self._mm[offset : offset + length]
        return unpack_postings(raw)

    def close(self) -> None:
        _close_mmap_and_file(self._mm, self._fh)
        self._mm = None
        self._fh = None

    def __enter__(self) -> PostingsReader:
        return self

    def __exit__(self, exc_type: Any, exc_val: Any, exc_tb: Any) -> None:
        self.close()
