# Phase 1 Design Note: Persistent Inverted Index

## 1. Overview & Objectives

In Nous's current implementation (`app/search/hybrid_search.py`), search is entirely ephemeral: code chunks are stored in an in-memory list (`self.chunks: List[CodeChunk]`), and search performs an unindexed linear scan over all chunks (`chunk.content.lower().count(term)`). Whenever the server or scanner restarts, all index state is lost and must be re-parsed from source.

**Phase 1 Goal**: Replace this ephemeral scan with an **on-disk, custom persistent inverted index**.
- Build the index once across the codebase and write it to disk under `.nous/index/`.
- On process restart, open the index from disk via memory mapping (`mmap`) or structured binary seek without keeping the whole corpus in RAM or re-parsing the codebase.
- Execute BM25 ranking over on-disk postings lists.
- Support incremental additions/updates without requiring a total index rebuild.
- Adhere strictly to **Constraint 2**: Zero off-the-shelf search engines (no Lucene, Tantivy, Whoosh, SQLite FTS). Build the term dictionary, postings list, and binary layout from scratch in Python.

---

## 2. Architecture Decisions & Tradeoff Analysis (Constraint 6)

Per Constraint 6, before locking in the on-disk storage format, we evaluate 3 candidate architectures:

### Option A: Segmented Binary Log + Offset Directory (Custom Binary Format with `mmap`) [RECOMMENDED]
- **Structure**:
  - `manifest.json`: Index metadata (version, total documents $N$, total terms, average document length $avg\_dl$, active segment list, deleted/tombstoned `doc_id` set).
  - `doc_store.bin` & `doc_store.idx`: Sequential record store of AST chunks. `doc_store.idx` contains fixed-width 16-byte records `(doc_id: uint32, byte_offset: uint64, byte_len: uint32)`. `doc_store.bin` contains length-prefixed UTF-8 JSON representations of `CodeChunk` metadata and snippets.
  - `terms.dict`: Lexicographically sorted term dictionary records `(term_len: uint16, term_utf8, doc_freq: uint32, postings_offset: uint64, postings_len: uint32)`. An in-memory or memory-mapped binary search allows $O(\log |\text{terms}|)$ lookup.
  - `postings.bin`: Sequential postings lists. Each posting is packed as `(doc_id: uint32, tf: uint16, pos_count: uint16, [pos_0, pos_1, ...: uint16])`.
- **Pros**:
  - **100% custom implementation**: Demonstrates core systems engineering (binary packing, byte alignments, memory mapping).
  - **Zero full-index RAM footprint**: The postings and document store reside on disk; `mmap` pages in only the specific posting lists needed for query terms.
  - **Clean incremental model**: New files are indexed into an append segment or delta postings block; manifest tracks segments.
  - **Highest throughput**: Binary `struct.unpack` is orders of magnitude faster than parsing text/JSON on every search.
- **Cons**:
  - Requires careful handling of file endianness, byte offsets, and struct packing in Python.

---

### Option B: Single-File Monolithic Container (`.nidx`)
- **Structure**:
  - A single binary file with a 64-byte file header (`NOUSIDX1`, version, $N$, offsets to Header, DocTable, TermDict, Postings), followed by packed blocks in a single contiguous file.
- **Pros**:
  - Portable: only one file (`.nous/index.nidx`) to manage.
- **Cons**:
  - Appending new postings or documents incrementally is awkward in a single contiguous file because blocks have to be shifted or fragmented into free lists.
  - Risk of entire file corruption if a write is interrupted midway.

---

### Option C: Key-Value SQLite Storage (Without SQLite FTS)
- **Structure**:
  - SQLite database storing terms in a table `terms(term TEXT PRIMARY KEY, df INT, postings BLOB)` and documents in `docs(doc_id INT PRIMARY KEY, metadata TEXT)`.
- **Pros**:
  - Built-in ACID transactions and crash-safe updates.
- **Cons**:
  - Violates the spirit of Constraint 2 (even without FTS, SQLite abstracts away low-level on-disk file layouts, postings compression, and offset indexes).
  - Harder to explain low-level binary layout tradeoffs in an interview whiteboard setting.

### Decision & Recommendation
We choose **Option A (Segmented Binary On-Disk Index with Memory Mapping)**. It is robust, demonstrably custom, memory-efficient, and cleanly extensible for Phase 2 incremental updates.

---

## 3. Data Structures & File Specification

### Directory Layout
When indexing a repository at `<repo_root>`, the index is stored under `<repo_root>/.nous/index/`:
```
.nous/index/
├── manifest.json         # Header: magic, version, N, avg_dl, segments, deleted_docs
├── doc_store.idx         # Fixed-width offset table for chunks (16 bytes per doc)
├── doc_store.bin         # Binary packed chunk metadata & content
├── terms.dict            # Sorted term dictionary with byte offsets into postings.bin
└── postings.bin          # Binary packed postings (doc_id, tf, positions)
```

### Binary File Formats

#### 1. Document Index (`doc_store.idx`)
Fixed-size 16-byte record for each `doc_id`:
```
[uint32: doc_id][uint64: byte_offset_in_bin][uint32: byte_len]
Format string: '<IQI' (16 bytes)
```

#### 2. Document Store (`doc_store.bin`)
Length-prefixed UTF-8 payload:
```
[uint32: json_byte_length][UTF-8 JSON string of CodeChunk fields]
```

#### 3. Term Dictionary (`terms.dict`)
Variable-width sorted records:
```
[uint16: term_len][UTF-8 string: term][uint32: doc_freq][uint64: postings_offset][uint32: postings_byte_len]
```
Because terms are stored in sorted alphabetical order, term lookup uses binary search over offsets or a compact prefix-index in memory.

#### 4. Postings List (`postings.bin`)
For each term, its posting list block consists of:
```
[uint32: num_postings]
For each posting:
  [uint32: doc_id]
  [uint16: term_frequency (tf)]
  [uint16: num_positions]
  [uint16 * num_positions: positions within chunk]
```

---

## 4. Code Identifier Tokenizer & Normalizer

Code contains unique naming conventions that general-purpose text tokenizers handle poorly. Our tokenizer applies:
1. **Identifier Splitting**:
   - `camelCase` and `PascalCase`: `parseAST` $\rightarrow$ `['parse', 'ast']`
   - `snake_case` and `SCREAMING_SNAKE`: `get_user_by_id` $\rightarrow$ `['get', 'user', 'by', 'id']`
   - `kebab-case`: `custom-header` $\rightarrow$ `['custom', 'header']`
2. **Compound Identifier Preservation**:
   - Both the compound identifier (`reposcanner`) and sub-tokens (`repo`, `scanner`) are indexed so exact symbol lookups maintain highest rank.
3. **Position Tracking**:
   - Zero-indexed token positions recorded for every occurrence within each chunk, enabling exact-phrase and symbol-proximity scoring.
4. **Normalizer**:
   - Case folding to lowercase, non-alphanumeric punctuation removal, retention of language-specific operators when indexing signatures.

---

## 5. BM25 Scoring over On-Disk Postings

We implement the standard Okapi BM25 ranking formula:

$$\text{IDF}(t) = \ln\left(1 + \frac{N - n(t) + 0.5}{n(t) + 0.5}\right)$$

$$\text{Score}(D, Q) = \sum_{t \in Q} \text{IDF}(t) \cdot \frac{f(t, D) \cdot (k_1 + 1)}{f(t, D) + k_1 \cdot \left(1 - b + b \cdot \frac{|D|}{\text{avgdl}}\right)}$$

- Default hyperparameters: $k_1 = 1.2$, $b = 0.75$.
- Postings are fetched on-demand from disk via file seek / memory map.
- Symbol boosts: Chunks that correspond to exact symbol definitions (`symbol_name == query_term`) receive a calibrated boost multiplier so symbol navigation remains instantaneous and precise.

---

## 6. Incremental Write & Process Restart Behavior

1. **Process Restart**:
   - `InvertedIndexReader.open(index_dir)` reads `manifest.json` and memory-maps `terms.dict` and `postings.bin`.
   - No parsing of code files is performed.
   - Search queries run immediately with sub-millisecond latency.
2. **Incremental Append**:
   - New or modified files are parsed into `CodeChunk`s.
   - New chunks are assigned incremental `doc_id`s ($N+1, N+2, \dots$).
   - Old chunks belonging to updated files are added to the `tombstones` set in `manifest.json`.
   - New postings are appended to `postings.bin`, and `terms.dict` is updated.
   - During search, any postings matching tombstoned `doc_id`s are filtered out.
   - Periodic or explicit compaction merges postings and clears tombstones.

---

## 7. Deliverables & Demo Plan

1. **CLI Script**: `python -m app.retrieval.cli index <path>` and `python -m app.retrieval.cli search <path> <query>`.
2. **Process Restart Demonstration**:
   - Run indexing $\rightarrow$ prints index size and document count.
   - Terminate Python process.
   - Run search query in a new Python process $\rightarrow$ prints retrieved hits, BM25 scores, file snippets, without re-indexing.
3. **Unit Tests**: `backend/tests/test_inverted_index.py` verifying tokenizer, binary serialization, disk persistence, restart, and BM25 recall.
