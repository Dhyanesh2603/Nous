"""Persistent inverted index and retrieval engine for Nous."""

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

_LAZY_EXPORTS: dict[str, tuple[str, str]] = {
    "AgentQAResponse": ("app.retrieval.agent_qa", "AgentQAResponse"),
    "CitedChunk": ("app.retrieval.agent_qa", "CitedChunk"),
    "CodebaseQAAgent": ("app.retrieval.agent_qa", "CodebaseQAAgent"),
    "RetrievalStep": ("app.retrieval.agent_qa", "RetrievalStep"),
    "EmbeddingProvider": ("app.retrieval.embeddings", "EmbeddingProvider"),
    "FastEmbedProvider": ("app.retrieval.embeddings", "FastEmbedProvider"),
    "HashingEmbeddingProvider": ("app.retrieval.embeddings", "HashingEmbeddingProvider"),
    "OpenAICompatibleEmbeddingProvider": (
        "app.retrieval.embeddings",
        "OpenAICompatibleEmbeddingProvider",
    ),
    "chunk_to_embedding_text": ("app.retrieval.embeddings", "chunk_to_embedding_text"),
    "get_embedding_provider": ("app.retrieval.embeddings", "get_embedding_provider"),
    "FusedResult": ("app.retrieval.fusion", "FusedResult"),
    "FusionResponse": ("app.retrieval.fusion", "FusionResponse"),
    "GraphProximityScorer": ("app.retrieval.fusion", "GraphProximityScorer"),
    "HybridFusionEngine": ("app.retrieval.fusion", "HybridFusionEngine"),
    "SignalBreakdown": ("app.retrieval.fusion", "SignalBreakdown"),
    "compare_lexical_vs_fusion": ("app.retrieval.fusion", "compare_lexical_vs_fusion"),
    "HNSWIndex": ("app.retrieval.hnsw", "HNSWIndex"),
    "CodeQueryExecutor": ("app.retrieval.query_dsl", "CodeQueryExecutor"),
    "CodeQueryLexer": ("app.retrieval.query_dsl", "CodeQueryLexer"),
    "CodeQueryParser": ("app.retrieval.query_dsl", "CodeQueryParser"),
    "DSLParseError": ("app.retrieval.query_dsl", "DSLParseError"),
    "DSLResultItem": ("app.retrieval.query_dsl", "DSLResultItem"),
    "DSLSearchResponse": ("app.retrieval.query_dsl", "DSLSearchResponse"),
    "ParsedCodeQuery": ("app.retrieval.query_dsl", "ParsedCodeQuery"),
    "QueryFilter": ("app.retrieval.query_dsl", "QueryFilter"),
    "is_structured_query": ("app.retrieval.query_dsl", "is_structured_query"),
    "SemanticIndex": ("app.retrieval.semantic_index", "SemanticIndex"),
    "benchmark_ann_vs_bruteforce": (
        "app.retrieval.semantic_index",
        "benchmark_ann_vs_bruteforce",
    ),
    "RetrievalService": ("app.retrieval.service", "RetrievalService"),
}


def __getattr__(name: str):
    target = _LAZY_EXPORTS.get(name)
    if target is None:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    import importlib

    module_name, attr_name = target
    mod = importlib.import_module(module_name)
    value = getattr(mod, attr_name)
    globals()[name] = value
    return value

__all__ = [
    "AgentQAResponse",
    "CitedChunk",
    "CodeQueryExecutor",
    "CodeQueryLexer",
    "CodeQueryParser",
    "CodeTokenizer",
    "CodebaseQAAgent",
    "DOC_IDX_STRUCT",
    "DSLParseError",
    "DSLResultItem",
    "DSLSearchResponse",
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
    "ParsedCodeQuery",
    "Posting",
    "PostingsReader",
    "PostingsWriter",
    "QueryFilter",
    "RetrievalService",
    "RetrievalStep",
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
    "is_structured_query",
    "pack_postings",
    "unpack_postings",
]
