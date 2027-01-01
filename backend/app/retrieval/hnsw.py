"""From-scratch Hierarchical Navigable Small World (HNSW) ANN index.

Implements Malkov & Yashunin (2018) using ONLY Python stdlib + ``numpy``
(zero FAISS, hnswlib, Annoy, Chroma, Pinecone, Weaviate, or pgvector).

Vectors are L2-normalized at insert/query time so cosine similarity reduces
to a single float32 dot product (``cosine_dist = 1.0 - dot(u, v)``).
"""

from __future__ import annotations

import heapq
import json
import math
import os
import random
import struct
from pathlib import Path
from typing import Any, Optional, Sequence

import numpy as np

VECTOR_MAGIC = "NOUSVEC1"
VECTOR_FORMAT_VERSION = 1

_UINT32_STRUCT = struct.Struct("<I")
_NODE_HDR_STRUCT = struct.Struct("<II")  # (node_idx: uint32, degree: uint32)


class HNSWIndex:
    """Custom multi-layer HNSW Approximate Nearest Neighbor index."""

    def __init__(
        self,
        dim: int,
        M: int = 16,
        ef_construction: int = 100,
        ef_search: int = 64,
        seed: int = 42,
    ) -> None:
        if dim <= 0:
            raise ValueError(f"dim must be positive, got {dim}")
        if M < 2:
            raise ValueError(f"M must be >= 2, got {M}")
        if ef_construction < 1:
            raise ValueError(f"ef_construction must be >= 1, got {ef_construction}")
        if ef_search < 1:
            raise ValueError(f"ef_search must be >= 1, got {ef_search}")

        self.dim = int(dim)
        self.M = int(M)
        self.Mmax = self.M
        self.Mmax0 = 2 * self.M
        self.ef_construction = int(ef_construction)
        self.ef_search = int(ef_search)
        self.mL = 1.0 / math.log(self.M)
        self._seed = int(seed)
        self._rng = random.Random(self._seed)

        self._capacity = 256
        self._vectors: np.ndarray = np.empty(
            (self._capacity, self.dim), dtype=np.float32
        )
        self._size: int = 0

        self._layers: list[dict[int, list[int]]] = []
        self._node_to_doc: list[int] = []
        self._doc_to_node: dict[int, int] = {}
        self._tombstones: set[int] = set()
        self._tombstone_nodes: set[int] = set()
        self._entry_point: int = -1
        self._max_level: int = -1

    @property
    def size(self) -> int:
        """Total number of inserted nodes (including tombstoned nodes)."""
        return self._size

    @property
    def live_count(self) -> int:
        """Number of non-tombstoned live vectors in the index."""
        return max(0, self._size - len(self._tombstone_nodes))

    @property
    def entry_point(self) -> int:
        return self._entry_point

    @property
    def max_level(self) -> int:
        return self._max_level

    @property
    def vectors(self) -> np.ndarray:
        """View of all L2-normalized float32 vectors, shape ``(size, dim)``."""
        return self._vectors[: self._size]

    def _normalize(self, vec: np.ndarray) -> np.ndarray:
        arr = np.asarray(vec, dtype=np.float32).reshape(-1)
        if arr.shape[0] != self.dim:
            raise ValueError(
                f"Vector dimension mismatch: expected {self.dim}, got {arr.shape[0]}"
            )
        if not np.all(np.isfinite(arr)):
            arr = np.nan_to_num(arr, nan=0.0, posinf=0.0, neginf=0.0)
        norm = float(np.linalg.norm(arr))
        if norm > 1e-12:
            arr = arr / norm
        return arr

    def _ensure_capacity(self, required: int) -> None:
        if required <= self._capacity:
            return
        new_cap = self._capacity
        while new_cap < required:
            new_cap *= 2
        grown = np.empty((new_cap, self.dim), dtype=np.float32)
        if self._size > 0:
            grown[: self._size] = self._vectors[: self._size]
        self._vectors = grown
        self._capacity = new_cap

    def _sample_level(self) -> int:
        u = max(self._rng.random(), 1e-12)
        return int(-math.log(u) * self.mL)

    def _search_layer_greedy(
        self, query_vec: np.ndarray, entry_node: int, level: int
    ) -> tuple[int, float]:
        """Greedy descent (ef=1) on an upper express layer."""
        curr = entry_node
        curr_dist = float(1.0 - np.dot(self._vectors[curr], query_vec))
        layer = self._layers[level]

        while True:
            neighbors = layer.get(curr)
            if not neighbors:
                break
            dists = 1.0 - (self._vectors[neighbors] @ query_vec)
            best_pos = int(np.argmin(dists))
            best_dist = float(dists[best_pos])
            if best_dist < curr_dist:
                curr = neighbors[best_pos]
                curr_dist = best_dist
            else:
                break

        return curr, curr_dist

    def _search_layer(
        self,
        query_vec: np.ndarray,
        entry_nodes: list[int],
        ef: int,
        level: int,
    ) -> list[tuple[float, int]]:
        """Beam search (Malkov & Yashunin Algorithm 2) returning ``(dist, node_idx)`` ascending."""
        visited: set[int] = set(entry_nodes)
        candidates: list[tuple[float, int]] = []  # min-heap: (dist, node_idx)
        results: list[tuple[float, int]] = []  # max-heap: (-dist, node_idx)

        entry_dists = 1.0 - (self._vectors[entry_nodes] @ query_vec)
        for node_idx, dist in zip(entry_nodes, entry_dists.tolist()):
            heapq.heappush(candidates, (dist, node_idx))
            heapq.heappush(results, (-dist, node_idx))
            if len(results) > ef:
                heapq.heappop(results)

        layer = self._layers[level]
        vectors = self._vectors

        while candidates:
            c_dist, c_node = heapq.heappop(candidates)
            if c_dist > -results[0][0] and len(results) >= ef:
                break

            neighbors = layer.get(c_node)
            if not neighbors:
                continue

            unvisited = [n for n in neighbors if n not in visited]
            if not unvisited:
                continue
            visited.update(unvisited)

            dists = 1.0 - (vectors[unvisited] @ query_vec)
            furthest = -results[0][0]
            for n_node, n_dist in zip(unvisited, dists.tolist()):
                if len(results) < ef or n_dist < furthest:
                    heapq.heappush(candidates, (n_dist, n_node))
                    heapq.heappush(results, (-n_dist, n_node))
                    if len(results) > ef:
                        heapq.heappop(results)
                    furthest = -results[0][0]

        out = [(-neg_d, idx) for neg_d, idx in results]
        out.sort(key=lambda pair: pair[0])
        return out

    def _select_neighbors_heuristic(
        self,
        target_vec: np.ndarray,
        candidates: list[tuple[float, int]],
        max_m: int,
    ) -> list[int]:
        """Select up to ``max_m`` diverse neighbors (Algorithm 4 with keepPrunedConnections)."""
        if len(candidates) <= max_m:
            return [node_idx for _, node_idx in candidates]

        selected: list[int] = []
        discarded: list[int] = []
        vectors = self._vectors

        for cand_dist, cand_node in candidates:
            if len(selected) >= max_m:
                break
            if not selected:
                selected.append(cand_node)
                continue

            cand_vec = vectors[cand_node]
            dists_to_selected = 1.0 - (vectors[selected] @ cand_vec)
            if cand_dist < float(dists_to_selected.min()):
                selected.append(cand_node)
            else:
                discarded.append(cand_node)

        if len(selected) < max_m and discarded:
            needed = max_m - len(selected)
            selected.extend(discarded[:needed])

        return selected

    def insert(self, doc_id: int, vector: np.ndarray) -> int:
        """Insert a vector for ``doc_id`` into the HNSW graph and return its ``node_idx``."""
        doc_id = int(doc_id)
        norm_vec = self._normalize(vector)

        # If doc_id was already present, tombstone its previous node cleanly.
        if doc_id in self._doc_to_node:
            old_node = self._doc_to_node[doc_id]
            self._tombstone_nodes.add(old_node)
            self._tombstones.discard(doc_id)

        node_idx = self._size
        self._ensure_capacity(node_idx + 1)
        self._vectors[node_idx] = norm_vec
        self._size += 1

        self._node_to_doc.append(doc_id)
        self._doc_to_node[doc_id] = node_idx
        self._tombstones.discard(doc_id)

        level = self._sample_level()
        while len(self._layers) <= level:
            self._layers.append({})
        for lv in range(level + 1):
            self._layers[lv][node_idx] = []

        if self._entry_point == -1:
            self._entry_point = node_idx
            self._max_level = level
            return node_idx

        curr_ep = self._entry_point
        # Phase 1: Greedy descent from top layer down to level + 1.
        for lv in range(self._max_level, level, -1):
            curr_ep, _ = self._search_layer_greedy(norm_vec, curr_ep, lv)

        # Phase 2: Beam search & bidirectional linking from min(level, max_level) down to 0.
        top_insert_layer = min(level, self._max_level)
        for lv in range(top_insert_layer, -1, -1):
            candidates = self._search_layer(
                norm_vec, [curr_ep], self.ef_construction, lv
            )
            max_m = self.Mmax0 if lv == 0 else self.Mmax
            neighbors = self._select_neighbors_heuristic(norm_vec, candidates, max_m)
            self._layers[lv][node_idx] = neighbors

            layer_adj = self._layers[lv]
            for nb in neighbors:
                nb_list = layer_adj.setdefault(nb, [])
                if node_idx not in nb_list:
                    nb_list.append(node_idx)
                if len(nb_list) > max_m:
                    nb_vec = self._vectors[nb]
                    nb_dists = 1.0 - (self._vectors[nb_list] @ nb_vec)
                    nb_cands = sorted(
                        zip(nb_dists.tolist(), nb_list), key=lambda pair: pair[0]
                    )
                    layer_adj[nb] = self._select_neighbors_heuristic(
                        nb_vec, nb_cands, max_m
                    )

            if candidates:
                curr_ep = candidates[0][1]

        if level > self._max_level:
            self._max_level = level
            self._entry_point = node_idx

        return node_idx

    def insert_batch(
        self, doc_ids: Sequence[int], vectors: np.ndarray
    ) -> list[int]:
        """Insert a batch of ``(doc_id, vector)`` pairs into the HNSW graph."""
        mat = np.asarray(vectors, dtype=np.float32)
        if mat.ndim != 2 or mat.shape[0] != len(doc_ids) or mat.shape[1] != self.dim:
            raise ValueError(
                f"Expected vectors shape ({len(doc_ids)}, {self.dim}), got {mat.shape}"
            )
        self._ensure_capacity(self._size + len(doc_ids))
        node_indices: list[int] = []
        for doc_id, vec in zip(doc_ids, mat):
            node_indices.append(self.insert(int(doc_id), vec))
        return node_indices

    def mark_deleted(self, doc_id: int) -> bool:
        """Mark ``doc_id`` as tombstoned so it is excluded from search results."""
        doc_id = int(doc_id)
        node_idx = self._doc_to_node.get(doc_id)
        if node_idx is None:
            return False
        self._tombstones.add(doc_id)
        self._tombstone_nodes.add(node_idx)
        return True

    def search(
        self,
        query_vec: np.ndarray,
        k: int = 10,
        ef_search: Optional[int] = None,
    ) -> list[tuple[int, float]]:
        """Approximate nearest neighbor search returning live ``(doc_id, cosine_sim)``."""
        if self._size == 0 or self._entry_point == -1 or k <= 0 or self.live_count == 0:
            return []

        q = self._normalize(query_vec)
        ef = max(int(k), int(ef_search) if ef_search is not None else self.ef_search)
        if self._tombstone_nodes:
            ef = min(self._size, ef + len(self._tombstone_nodes))

        curr_ep = self._entry_point
        for lv in range(self._max_level, 0, -1):
            curr_ep, _ = self._search_layer_greedy(q, curr_ep, lv)

        candidates = self._search_layer(q, [curr_ep], ef, level=0)

        results: list[tuple[int, float]] = []
        tombstone_nodes = self._tombstone_nodes
        node_to_doc = self._node_to_doc
        for dist, node_idx in candidates:
            if node_idx in tombstone_nodes:
                continue
            results.append((node_to_doc[node_idx], float(1.0 - dist)))
            if len(results) >= k:
                break

        return results

    def brute_force_search(
        self, query_vec: np.ndarray, k: int = 10
    ) -> list[tuple[int, float]]:
        """Exact cosine similarity search over all live vectors (reference baseline)."""
        if self._size == 0 or k <= 0 or self.live_count == 0:
            return []

        q = self._normalize(query_vec)
        sims = self._vectors[: self._size] @ q

        if self._tombstone_nodes:
            sims = sims.copy()
            for dead_node in self._tombstone_nodes:
                sims[dead_node] = -np.inf

        top_k = min(int(k), self.live_count)
        if top_k < self._size:
            part_idx = np.argpartition(sims, -top_k)[-top_k:]
            top_indices = part_idx[np.argsort(sims[part_idx])[::-1]]
        else:
            top_indices = np.argsort(sims)[::-1][:top_k]

        node_to_doc = self._node_to_doc
        return [
            (node_to_doc[int(idx)], float(sims[int(idx)]))
            for idx in top_indices
            if np.isfinite(sims[int(idx)])
        ]

    def save(
        self,
        index_dir: str | Path,
        extra_metadata: Optional[dict[str, Any]] = None,
    ) -> None:
        """Persist vectors, HNSW adjacency graph, and manifest to ``index_dir``."""
        target_dir = Path(index_dir)
        target_dir.mkdir(parents=True, exist_ok=True)

        # 1. vectors.bin: raw contiguous float32 matrix (size, dim)
        vectors_path = target_dir / "vectors.bin"
        vectors_tmp = target_dir / "vectors.bin.tmp"
        contiguous = np.ascontiguousarray(self._vectors[: self._size], dtype=np.float32)
        with open(vectors_tmp, "wb") as fh:
            fh.write(contiguous.tobytes())
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(vectors_tmp, vectors_path)

        # 2. hnsw.bin: custom packed <I layer / node / neighbor lists
        hnsw_path = target_dir / "hnsw.bin"
        hnsw_tmp = target_dir / "hnsw.bin.tmp"
        parts: list[bytes] = [_UINT32_STRUCT.pack(len(self._layers))]
        for layer in self._layers:
            parts.append(_UINT32_STRUCT.pack(len(layer)))
            for node_idx in sorted(layer.keys()):
                neighbors = layer[node_idx]
                deg = len(neighbors)
                parts.append(_NODE_HDR_STRUCT.pack(node_idx, deg))
                if deg:
                    parts.append(struct.pack(f"<{deg}I", *neighbors))

        with open(hnsw_tmp, "wb") as fh:
            fh.write(b"".join(parts))
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(hnsw_tmp, hnsw_path)

        # 3. vector_manifest.json
        manifest: dict[str, Any] = {
            "magic": VECTOR_MAGIC,
            "version": VECTOR_FORMAT_VERSION,
            "dim": self.dim,
            "metric": "cosine",
            "count": self._size,
            "live_count": self.live_count,
            "M": self.M,
            "ef_construction": self.ef_construction,
            "ef_search": self.ef_search,
            "seed": self._seed,
            "entry_point": self._entry_point,
            "max_level": self._max_level,
            "doc_ids": list(self._node_to_doc),
            "tombstones": sorted(self._tombstones),
            "tombstone_nodes": sorted(self._tombstone_nodes),
        }
        if extra_metadata:
            manifest.update(extra_metadata)

        manifest_path = target_dir / "vector_manifest.json"
        manifest_tmp = target_dir / "vector_manifest.json.tmp"
        with open(manifest_tmp, "w", encoding="utf-8") as fh:
            json.dump(manifest, fh, indent=2, sort_keys=True)
            fh.flush()
            os.fsync(fh.fileno())
        os.replace(manifest_tmp, manifest_path)

    @classmethod
    def load(cls, index_dir: str | Path) -> HNSWIndex:
        """Load a persisted ``HNSWIndex`` from ``index_dir``."""
        target_dir = Path(index_dir)
        manifest_path = target_dir / "vector_manifest.json"
        with open(manifest_path, "r", encoding="utf-8") as fh:
            manifest = json.load(fh)

        magic = manifest.get("magic")
        version = int(manifest.get("version", -1))
        if magic != VECTOR_MAGIC:
            raise ValueError(
                f"Invalid vector manifest magic: expected {VECTOR_MAGIC!r}, got {magic!r}"
            )
        if version != VECTOR_FORMAT_VERSION:
            raise ValueError(
                f"Unsupported vector format version: expected {VECTOR_FORMAT_VERSION}, got {version}"
            )

        dim = int(manifest["dim"])
        count = int(manifest["count"])
        index = cls(
            dim=dim,
            M=int(manifest.get("M", 16)),
            ef_construction=int(manifest.get("ef_construction", 100)),
            ef_search=int(manifest.get("ef_search", 64)),
            seed=int(manifest.get("seed", 42)),
        )

        # Load vectors.bin
        vectors_path = target_dir / "vectors.bin"
        if count > 0:
            raw = vectors_path.read_bytes()
            expected_bytes = count * dim * 4
            if len(raw) != expected_bytes:
                raise ValueError(
                    f"vectors.bin size mismatch: expected {expected_bytes} bytes, got {len(raw)}"
                )
            arr = np.frombuffer(raw, dtype=np.float32).reshape(count, dim).copy()
            index._vectors = arr
            index._capacity = count
            index._size = count

        # Load hnsw.bin
        hnsw_bytes = (target_dir / "hnsw.bin").read_bytes()
        hnsw_len = len(hnsw_bytes)
        offset = 0
        if offset + _UINT32_STRUCT.size > hnsw_len:
            raise ValueError("Corrupted hnsw.bin: truncated layer count header")
        num_layers = _UINT32_STRUCT.unpack_from(hnsw_bytes, offset)[0]
        offset += _UINT32_STRUCT.size

        layers: list[dict[int, list[int]]] = []
        for _ in range(num_layers):
            if offset + _UINT32_STRUCT.size > hnsw_len:
                raise ValueError("Corrupted hnsw.bin: truncated node count header")
            num_nodes = _UINT32_STRUCT.unpack_from(hnsw_bytes, offset)[0]
            offset += _UINT32_STRUCT.size
            layer_adj: dict[int, list[int]] = {}
            for _ in range(num_nodes):
                if offset + _NODE_HDR_STRUCT.size > hnsw_len:
                    raise ValueError("Corrupted hnsw.bin: truncated node header")
                node_idx, deg = _NODE_HDR_STRUCT.unpack_from(hnsw_bytes, offset)
                offset += _NODE_HDR_STRUCT.size
                if node_idx >= count:
                    raise ValueError(
                        f"Corrupted hnsw.bin: node_idx {node_idx} out of bounds for count {count}"
                    )
                if deg > 0:
                    byte_len = deg * 4
                    if offset + byte_len > hnsw_len:
                        raise ValueError("Corrupted hnsw.bin: truncated neighbor list")
                    neighbors = list(struct.unpack_from(f"<{deg}I", hnsw_bytes, offset))
                    if any(nb >= count for nb in neighbors):
                        raise ValueError(
                            f"Corrupted hnsw.bin: neighbor index out of bounds for count {count}"
                        )
                    offset += byte_len
                else:
                    neighbors = []
                layer_adj[node_idx] = neighbors
            layers.append(layer_adj)

        entry_point = int(manifest.get("entry_point", -1))
        if entry_point != -1 and not (0 <= entry_point < count):
            raise ValueError(
                f"Invalid vector manifest entry_point {entry_point} for count {count}"
            )
        doc_ids = [int(d) for d in manifest.get("doc_ids", [])]
        if len(doc_ids) != count:
            raise ValueError(
                f"vector_manifest.json doc_ids length ({len(doc_ids)}) does not match count ({count})"
            )

        index._layers = layers
        index._entry_point = entry_point
        index._max_level = int(manifest.get("max_level", -1))
        index._node_to_doc = doc_ids
        index._doc_to_node = {
            doc_id: node_idx for node_idx, doc_id in enumerate(index._node_to_doc)
        }
        index._tombstones = {int(d) for d in manifest.get("tombstones", [])}
        if "tombstone_nodes" in manifest:
            index._tombstone_nodes = {int(n) for n in manifest["tombstone_nodes"]}
        else:
            index._tombstone_nodes = {
                index._doc_to_node[d]
                for d in index._tombstones
                if d in index._doc_to_node
            }

        return index
