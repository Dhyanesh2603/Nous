# Future Ideas & Deferred Enhancements

This document tracks deferred scope, performance optimizations, and future enhancements identified during subsystem development, ensuring that each phase remains strictly focused on its core deliverables.

---

### Phase 1: Inverted Index Enhancements
- **SIMD / Varint Compression**: Elias-Fano or Group Varint encoding for delta-compressed doc_ids in postings lists to compress disk space by 4-8x on repositories with >100k files.
- **Skip Pointers / Skip Lists**: Insert skip pointers every $\sqrt{L}$ entries in long postings lists to accelerate conjunctive (AND) queries.
- **Full Phrase Query Operator**: Positional verification using positional data to support quoted phrase queries (e.g. `"class AuthService"`).
- **Background Automatic Compaction Worker**: Daemon thread that triggers merge compaction of segment files when tombstone fraction exceeds 20%.

### Phase 2: Incremental Indexing
- **Cross-Platform File System Events**: Integration with `watchdog` / OS-native inotify / ReadDirectoryChangesW for sub-second reactive background indexing.
- **Git Hook Integration**: Pre-commit / post-checkout hooks that invoke `python -m app.retrieval.cli delta-index` automatically.

### Phase 3: Semantic & ANN Index
- **Quantization (PQ / SQ8)**: Scalar or product quantization for embeddings to reduce memory footprint by 75%.
- **GPU Acceleration**: Optional PyTorch / CuPy acceleration for vector distance calculations when an NVIDIA GPU is detected.

### Phase 4: Fusion & Ranking
- **Learned Ranker**: Small LambdaMART / GBDT model trained on click/selection signals to tune BM25 vs Graph vs Vector fusion weights.

### Phase 5: Structured Query DSL
- **Fuzzy Token Matching in DSL**: Levenshtein distance matching for symbol names in structured queries.

### Phase 6: Agentic Q&A
- **Multi-Hop Graph Traversal Tracing**: Visualizing the agent's graph reasoning path directly in the frontend canvas.
