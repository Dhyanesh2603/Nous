"""Pluggable dense embedding providers for Nous's Phase 3 semantic index.

Supports:
- ``FastEmbedProvider``: Local-first ONNX embeddings (``BAAI/bge-small-en-v1.5``, 384-dim)
- ``OpenAICompatibleEmbeddingProvider``: NVIDIA NIM / OpenAI HTTP API adapter via ``httpx``
- ``HashingEmbeddingProvider``: Deterministic, zero-network feature-hashing embedder for fast tests
"""

from __future__ import annotations

import hashlib
import os
from abc import ABC, abstractmethod
from typing import Any, Optional

import httpx
import numpy as np

from app.retrieval.tokenizer import CodeTokenizer

_KNOWN_FASTEMBED_DIMS: dict[str, int] = {
    "BAAI/bge-small-en-v1.5": 384,
    "BAAI/bge-base-en-v1.5": 768,
    "BAAI/bge-large-en-v1.5": 1024,
    "sentence-transformers/all-MiniLM-L6-v2": 384,
}

_KNOWN_API_DIMS: dict[str, int] = {
    "nvidia/nv-embedqa-e5-v5": 1024,
    "nvidia/llama-3.2-nv-embedqa-1b-v2": 2048,
    "text-embedding-3-small": 1536,
    "text-embedding-3-large": 3072,
    "text-embedding-ada-002": 1536,
}


def _l2_normalize(arr: np.ndarray) -> np.ndarray:
    """Return L2-normalized contiguous float32 array (1D or 2D)."""
    vec = np.asarray(arr, dtype=np.float32)
    if vec.ndim == 1:
        if vec.size and not np.all(np.isfinite(vec)):
            vec = np.nan_to_num(vec, nan=0.0, posinf=0.0, neginf=0.0)
        norm = float(np.linalg.norm(vec))
        if norm > 1e-12:
            vec = vec / norm
        return np.ascontiguousarray(vec, dtype=np.float32)
    if vec.ndim == 2:
        if vec.shape[0] == 0:
            return np.ascontiguousarray(vec, dtype=np.float32)
        if not np.all(np.isfinite(vec)):
            vec = np.nan_to_num(vec, nan=0.0, posinf=0.0, neginf=0.0)
        norms = np.linalg.norm(vec, axis=1, keepdims=True)
        safe_norms = np.where(norms > 1e-12, norms, 1.0)
        return np.ascontiguousarray(vec / safe_norms, dtype=np.float32)
    raise ValueError(f"Expected 1D or 2D array for L2 normalization, got shape {vec.shape}")


class EmbeddingProvider(ABC):
    """Abstract base class for dense text/code embedding providers."""

    @property
    @abstractmethod
    def dim(self) -> int:
        """Dimensionality of output embedding vectors."""

    @property
    @abstractmethod
    def provider_name(self) -> str:
        """Short identifier for the provider (e.g. 'fastembed', 'api', 'hashing')."""

    @property
    @abstractmethod
    def model_name(self) -> str:
        """Underlying embedding model name."""

    @abstractmethod
    def embed_texts(self, texts: list[str]) -> np.ndarray:
        """Embed a batch of documents/chunks into an L2-normalized ``(N, dim)`` float32 array."""

    def embed_query(self, text: str) -> np.ndarray:
        """Embed a single query string into an L2-normalized ``(dim,)`` float32 vector."""
        vecs = self.embed_texts([text])
        return np.ascontiguousarray(vecs[0], dtype=np.float32)


class FastEmbedProvider(EmbeddingProvider):
    """Local-first ONNX transformer embedder powered by ``fastembed``."""

    def __init__(
        self,
        model_name: str = "BAAI/bge-small-en-v1.5",
        cache_dir: Optional[str] = None,
        threads: Optional[int] = None,
    ) -> None:
        self._model_name = model_name
        self._cache_dir = cache_dir
        self._threads = threads
        self._model: Any = None
        self._dim: Optional[int] = _KNOWN_FASTEMBED_DIMS.get(model_name)

    def _get_model(self) -> Any:
        if self._model is None:
            from fastembed import TextEmbedding

            kwargs: dict[str, Any] = {"model_name": self._model_name}
            if self._cache_dir is not None:
                kwargs["cache_dir"] = self._cache_dir
            if self._threads is not None:
                kwargs["threads"] = self._threads
            self._model = TextEmbedding(**kwargs)
        return self._model

    @property
    def dim(self) -> int:
        if self._dim is None:
            probe = self.embed_texts(["probe"])
            self._dim = int(probe.shape[1])
        return self._dim

    @property
    def provider_name(self) -> str:
        return "fastembed"

    @property
    def model_name(self) -> str:
        return self._model_name

    def embed_texts(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.empty((0, self.dim), dtype=np.float32)
        model = self._get_model()
        raw = list(model.embed(texts))
        arr = np.asarray(raw, dtype=np.float32)
        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        self._dim = int(arr.shape[1])
        return _l2_normalize(arr)

    def embed_query(self, text: str) -> np.ndarray:
        model = self._get_model()
        if hasattr(model, "query_embed"):
            raw = list(model.query_embed(text))
            if not raw:
                raise RuntimeError("Embedding model returned empty response for query")
            arr = np.asarray(raw[0], dtype=np.float32)
            self._dim = int(arr.shape[0])
            return _l2_normalize(arr)
        return super().embed_query(text)


class OpenAICompatibleEmbeddingProvider(EmbeddingProvider):
    """HTTP embedding provider compatible with NVIDIA NIM and OpenAI ``/embeddings`` APIs."""

    def __init__(
        self,
        api_key: str,
        base_url: str = "https://integrate.api.nvidia.com/v1",
        model: str = "nvidia/nv-embedqa-e5-v5",
        dim: Optional[int] = None,
        timeout: float = 30.0,
        batch_size: int = 32,
    ) -> None:
        if not api_key:
            raise ValueError("api_key is required for OpenAICompatibleEmbeddingProvider")
        self._api_key = api_key
        self._base_url = base_url.rstrip("/")
        self._model_name = model
        self._dim: Optional[int] = dim if dim is not None else _KNOWN_API_DIMS.get(model)
        self._timeout = timeout
        self._batch_size = max(1, int(batch_size))

    @property
    def dim(self) -> int:
        if self._dim is None:
            probe = self.embed_texts(["probe"])
            self._dim = int(probe.shape[1])
        return self._dim

    @property
    def provider_name(self) -> str:
        return "api"

    @property
    def model_name(self) -> str:
        return self._model_name

    def _is_nvidia_nim(self) -> bool:
        return "nvidia.com" in self._base_url.lower() or "nv-embed" in self._model_name.lower()

    def _request_batch(self, texts: list[str], input_type: str) -> list[list[float]]:
        url = f"{self._base_url}/embeddings"
        headers = {
            "Authorization": f"Bearer {self._api_key}",
            "Content-Type": "application/json",
        }
        payload: dict[str, Any] = {
            "model": self._model_name,
            "input": texts,
        }
        if self._is_nvidia_nim():
            payload["input_type"] = input_type
            payload["truncate"] = "END"

        with httpx.Client(timeout=self._timeout) as client:
            resp = client.post(url, headers=headers, json=payload)
            resp.raise_for_status()
            body = resp.json()

        items = sorted(body["data"], key=lambda item: item.get("index", 0))
        return [item["embedding"] for item in items]

    def embed_texts(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.empty((0, self.dim), dtype=np.float32)

        all_vecs: list[list[float]] = []
        for start in range(0, len(texts), self._batch_size):
            batch = texts[start : start + self._batch_size]
            all_vecs.extend(self._request_batch(batch, input_type="passage"))

        arr = np.asarray(all_vecs, dtype=np.float32)
        if arr.ndim == 1:
            arr = arr.reshape(1, -1)
        self._dim = int(arr.shape[1])
        return _l2_normalize(arr)

    def embed_query(self, text: str) -> np.ndarray:
        vecs = self._request_batch([text], input_type="query")
        if not vecs:
            raise RuntimeError("Embedding API returned empty response for query")
        arr = np.asarray(vecs[0], dtype=np.float32)
        self._dim = int(arr.shape[0])
        return _l2_normalize(arr)


class HashingEmbeddingProvider(EmbeddingProvider):
    """Deterministic, zero-network char-ngram + code-token projection embedder."""

    def __init__(self, dim: int = 256, model_name: str = "nous-hashing-v1") -> None:
        if dim <= 0:
            raise ValueError("dim must be positive")
        self._dim = int(dim)
        self._model_name = model_name
        self._tokenizer = CodeTokenizer()

    @property
    def dim(self) -> int:
        return self._dim

    @property
    def provider_name(self) -> str:
        return "hashing"

    @property
    def model_name(self) -> str:
        return self._model_name

    def _hash_feature(self, feature: str) -> tuple[int, float]:
        digest = hashlib.blake2b(feature.encode("utf-8"), digest_size=8).digest()
        val = int.from_bytes(digest, byteorder="little", signed=False)
        bucket = val % self._dim
        sign = 1.0 if ((val >> 63) & 1) == 0 else -1.0
        return bucket, sign

    def _embed_single(self, text: str) -> np.ndarray:
        vec = np.zeros(self._dim, dtype=np.float32)
        if not text:
            return vec

        # Code-aware sub-tokens carry higher weight than character n-grams.
        tokens = self._tokenizer.tokenize(text)
        for tok in tokens:
            bucket, sign = self._hash_feature(f"tok:{tok}")
            vec[bucket] += 2.0 * sign
            # Character 3-grams within each token capture morphological similarity.
            if len(tok) >= 3:
                padded = f"^{tok}$"
                for i in range(len(padded) - 2):
                    ng = padded[i : i + 3]
                    ng_bucket, ng_sign = self._hash_feature(f"ng3:{ng}")
                    vec[ng_bucket] += 0.5 * ng_sign

        return _l2_normalize(vec)

    def embed_texts(self, texts: list[str]) -> np.ndarray:
        if not texts:
            return np.empty((0, self._dim), dtype=np.float32)
        matrix = np.vstack([self._embed_single(t) for t in texts])
        return np.ascontiguousarray(matrix, dtype=np.float32)

    def embed_query(self, text: str) -> np.ndarray:
        return self._embed_single(text)


def get_embedding_provider(provider: str = "auto", **kwargs: Any) -> EmbeddingProvider:
    """Factory returning an ``EmbeddingProvider`` for ``auto``, ``fastembed``, ``api``, or ``hashing``."""
    mode = (provider or "auto").strip().lower()

    if mode == "hashing":
        allowed = {k: v for k, v in kwargs.items() if k in {"dim", "model_name"}}
        return HashingEmbeddingProvider(**allowed)

    if mode == "fastembed":
        allowed = {k: v for k, v in kwargs.items() if k in {"model_name", "cache_dir", "threads"}}
        return FastEmbedProvider(**allowed)

    if mode == "api":
        api_key = (
            kwargs.get("api_key")
            or os.environ.get("NVIDIA_API_KEY")
            or os.environ.get("OPENAI_API_KEY")
        )
        if not api_key:
            raise ValueError(
                "No API key provided for 'api' embedding provider "
                "(pass api_key=... or set NVIDIA_API_KEY / OPENAI_API_KEY)"
            )
        default_base = (
            "https://integrate.api.nvidia.com/v1"
            if os.environ.get("NVIDIA_API_KEY") and not kwargs.get("base_url")
            else "https://api.openai.com/v1"
        )
        resolved_base = (
            kwargs.get("base_url")
            or os.environ.get("EMBEDDING_BASE_URL")
            or default_base
        )
        default_model = (
            "nvidia/nv-embedqa-e5-v5"
            if "nvidia.com" in resolved_base.lower()
            else "text-embedding-3-small"
        )
        return OpenAICompatibleEmbeddingProvider(
            api_key=api_key,
            base_url=resolved_base,
            model=kwargs.get("model")
            or kwargs.get("model_name")
            or os.environ.get("EMBEDDING_MODEL")
            or default_model,
            dim=kwargs.get("dim"),
            timeout=float(kwargs.get("timeout", 30.0)),
            batch_size=int(kwargs.get("batch_size", 32)),
        )

    if mode == "auto":
        try:
            import fastembed  # noqa: F401

            allowed = {
                k: v for k, v in kwargs.items() if k in {"model_name", "cache_dir", "threads"}
            }
            return FastEmbedProvider(**allowed)
        except ImportError:
            pass

        if kwargs.get("api_key") or os.environ.get("NVIDIA_API_KEY") or os.environ.get("OPENAI_API_KEY"):
            return get_embedding_provider("api", **kwargs)

        allowed = {k: v for k, v in kwargs.items() if k in {"dim", "model_name"}}
        return HashingEmbeddingProvider(**allowed)

    raise ValueError(
        f"Unknown embedding provider {provider!r}. Expected one of: 'auto', 'fastembed', 'api', 'hashing'."
    )


def chunk_to_embedding_text(chunk: Any, max_chars: int = 1600) -> str:
    """Format an AST ``CodeChunk`` or document dict into clean text for embedding."""
    if isinstance(chunk, dict):
        context_header = str(chunk.get("context_header") or "").strip()
        content = str(chunk.get("content") or "").strip()
        relative_path = str(chunk.get("relative_path") or "").strip()
        symbol_name = str(chunk.get("symbol_name") or "").strip()
    else:
        context_header = str(getattr(chunk, "context_header", "") or "").strip()
        content = str(getattr(chunk, "content", "") or "").strip()
        relative_path = str(getattr(chunk, "relative_path", "") or "").strip()
        symbol_name = str(getattr(chunk, "symbol_name", "") or "").strip()

    if not context_header and (relative_path or symbol_name):
        header_parts = [p for p in (relative_path, symbol_name) if p]
        context_header = " | ".join(header_parts)

    if context_header and content:
        combined = f"{context_header}\n{content}"
    else:
        combined = context_header or content

    if max_chars > 0 and len(combined) > max_chars:
        return combined[:max_chars]
    return combined
