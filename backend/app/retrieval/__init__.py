"""Persistent inverted index and retrieval engine for Nous."""

from app.retrieval.embeddings import (
    EmbeddingProvider,
    FastEmbedProvider,
    HashingEmbeddingProvider,
    OpenAICompatibleEmbeddingProvider,
    chunk_to_embedding_text,
    get_embedding_provider,
)
from app.retrieval.fusion import (
    FusedResult,
    FusionResponse,
    GraphProximityScorer,
    HybridFusionEngine,
    SignalBreakdown,
    compare_lexical_vs_fusion,
)
from app.retrieval.hnsw import HNSWIndex
from app.retrieval.semantic_index import SemanticIndex, benchmark_ann_vs_bruteforce
from app.retrieval.storage import (
    DOC_IDX_STRUCT,
    FORMAT_VERSION,
    MAGIC,
    DocStoreReader,
    DocStoreWriter,
    IndexManifest,
    Posting,
    PostingsReader,
    PostingsWriter,
    TermDictReader,
    TermDictWriter,
    TermEntry,
    compute_file_fingerprint,
    pack_postings,
    unpack_postings,
)
from app.retrieval.tokenizer import CodeTokenizer

__all__ = [
    "CodeTokenizer",
    "DOC_IDX_STRUCT",
    "DocStoreReader",
    "DocStoreWriter",
    "EmbeddingProvider",
    "FORMAT_VERSION",
    "FastEmbedProvider",
    "FusedResult",
    "FusionResponse",
    "GraphProximityScorer",
    "HNSWIndex",
    "HashingEmbeddingProvider",
    "HybridFusionEngine",
    "IndexManifest",
    "MAGIC",
    "OpenAICompatibleEmbeddingProvider",
    "Posting",
    "PostingsReader",
    "PostingsWriter",
    "SemanticIndex",
    "SignalBreakdown",
    "TermDictReader",
    "TermDictWriter",
    "TermEntry",
    "benchmark_ann_vs_bruteforce",
    "chunk_to_embedding_text",
    "compare_lexical_vs_fusion",
    "compute_file_fingerprint",
    "get_embedding_provider",
    "pack_postings",
    "unpack_postings",
]
