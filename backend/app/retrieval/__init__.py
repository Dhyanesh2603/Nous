"""Persistent inverted index and retrieval engine for Nous."""

from app.retrieval.embeddings import (
    EmbeddingProvider,
    FastEmbedProvider,
    HashingEmbeddingProvider,
    OpenAICompatibleEmbeddingProvider,
    chunk_to_embedding_text,
    get_embedding_provider,
)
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
    "HashingEmbeddingProvider",
    "IndexManifest",
    "MAGIC",
    "OpenAICompatibleEmbeddingProvider",
    "Posting",
    "PostingsReader",
    "PostingsWriter",
    "TermDictReader",
    "TermDictWriter",
    "TermEntry",
    "chunk_to_embedding_text",
    "compute_file_fingerprint",
    "get_embedding_provider",
    "pack_postings",
    "unpack_postings",
]
