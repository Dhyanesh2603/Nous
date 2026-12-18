# NOUS
### Local-First Software Architecture Intelligence Platform, Custom Code Retrieval Engine & MCP Server

[![Python](https://img.shields.io/badge/Python-3.13%2B-3776AB?style=flat-square&logo=python&logoColor=white)](https://python.org)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115%2B-009688?style=flat-square&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com)
[![TypeScript](https://img.shields.io/badge/TypeScript-6.x-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19.x-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8.x-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vitejs.dev)
[![Tree-sitter](https://img.shields.io/badge/Tree--sitter-Polyglot%20AST-28A745?style=flat-square)](https://tree-sitter.github.io)
[![MCP](https://img.shields.io/badge/MCP-JSON--RPC%202.0-2563EB?style=flat-square)](backend/app/mcp_server)
[![Tests](https://img.shields.io/badge/Tests-115%2B%20Passing%20(100%25)-brightgreen?style=flat-square)](backend/tests)
[![License](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](LICENSE)
[![Local-First](https://img.shields.io/badge/Privacy-100%25%20Local--First-blueviolet?style=flat-square)](#executive-summary--system-philosophy)

**Nous** is a local-first **Software Architecture Intelligence Platform & Custom Code Retrieval Engine** built for both engineers and AI coding agents. It ingests polyglot repositories, constructs AST-bounded graphs and relational facts, builds a custom on-disk `mmap` inverted index + custom HNSW ANN vector index, compiles token-budgeted AI context packages, stores persistent repository memory, runs 5 coordinated autonomous software analysts, and exposes 7 intelligence tools over pure-Python **MCP JSON-RPC 2.0** alongside an interactive **Obsidian Blue-White Spatial UI** (`38+` tools).

---

## Executive Summary & System Philosophy

As software systems scale, architectural drift, circular dependencies, unmapped blast radiuses, lost design context, and AI context-window bloat erode engineering velocity. Nous addresses this with a **100% local-first, deterministic intelligence architecture**:

* **Zero off-the-shelf search engines**: Custom binary `mmap` inverted index + Okapi BM25 built from scratch in Python (no Elasticsearch, Tantivy, Lucene, Whoosh, or SQLite FTS).
* **Zero off-the-shelf vector databases**: Custom Malkov & Yashunin HNSW graph index built from scratch with `numpy` (no Pinecone, Weaviate, Chroma, pgvector, or FAISS).
* **AST-boundary chunking**: Code is chunked along real AST symbol declarations (`functions`, `classes`, `methods`, `interfaces`), never arbitrary line-count windows.
* **AI Agent Infrastructure (MCP + Context Compiler)**: Compresses large repositories into strict token-budgeted intelligence packs grounded in graphs, risks, and persistent `.nous/memory/` decisions.

---

## High-Level System Architecture

```mermaid
graph TD
    subgraph Ingestion ["1. Multi-Source Ingestion & Parallel Frontends"]
        A1["GitHub / GitLab Clone (--depth 50, non-interactive)"]
        A2["Local Directory / Single File"]
        A3["ZIP Archive / File Upload + Live Watch"]
        B1["2-Stage Parallel Scanner (RipEx + Tree-sitter + MultiLang Fallback)"]
    end

    subgraph Modeling ["2. Graph & Relational Fact Store"]
        C1["File Dependency DAG & Symbol Call Graph (NetworkX)"]
        C2["Tarjan SCC Cycles & Louvain Modularity Clusters"]
        C3["RipEx Relational Fact & HTTP Route Store"]
    end

    subgraph Retrieval ["3. Custom Retrieval Engine (Phases 1-7)"]
        R1["Persistent mmap Inverted Index + Okapi BM25"]
        R2["Incremental Diff Pipeline (SHA256 / Git + Compact)"]
        R3["Custom HNSW ANN Index + FastEmbed ONNX / NIM / Hash"]
        R4["3-Signal Hybrid Fusion (BM25 + Graph BFS + HNSW)"]
        R5["7-Filter Code Query DSL & Multi-Step Agentic Q&A"]
    end

    subgraph Ultimate ["4. Nous Ultimate Intelligence Layer (Phases 8-12)"]
        U1["Persistent Repository Memory (.nous/memory/)"]
        U2["Token-Budgeted Context Compiler Studio"]
        U3["5 Autonomous Software Analysts Hub (Grade A-F)"]
        U4["Pure-Python MCP Server (stdio + HTTP · 7 Tools)"]
    end

    subgraph Presentation ["5. Diagnostics & Obsidian Blue-White Spatial UI"]
        P1["7-Workspace Floating Dock + Top Telemetry Ribbon"]
        P2["Theme-Aware React Flow Canvas (5 Visual Lenses)"]
        P3["38-Tool Intelligence Suite (Ripple, SAST, Taint, ERD, Drift, Time Machine)"]
        P4["Ctrl+K Omni-Search & Agentic Q&A Palette"]
    end

    A1 --> B1
    A2 --> B1
    A3 --> B1
    B1 --> C1
    B1 --> C2
    B1 --> C3
    C1 --> Retrieval
    C2 --> Retrieval
    C3 --> Retrieval
    Retrieval --> Ultimate
    Ultimate --> Presentation
```

---

## Implemented Subsystems & Features

### 1. Multi-Source Ingestion & Parallel Polyglot Frontends
* **3-Mode Landing Portal & Switch Repo Modal**: Non-interactive GitHub/GitLab cloning (`GIT_TERMINAL_PROMPT=0`, `--depth 50 --single-branch`, `/tree/<branch>` URL normalization, Windows read-only `.git` pack cleanup), Local directory or single-file ingestion, and ZIP/file uploads with resolved path-traversal protection.
* **2-Stage Parallel Scanner (`scanner.py`)**: Runs `ripex.exe` subprocesses across an 8-worker `ThreadPoolExecutor` (`3s` UTF-8 timeout), converts payloads on the calling thread, and automatically falls back to pure-Python `MultiLanguageASTParser` or Tree-sitter parsers across **10+ languages** (Python, TypeScript/TSX, JavaScript/JSX, Go, Rust, C/C++, C#, Java, SQL, Prisma, Vue/Svelte/HTML/CSS).
* **Live Watch Mode**: Polls local repositories for edits and triggers thread-safe `RLock` atomic re-indexing with proper Windows `mmap` handle cleanup.

### 2. Custom Code Intelligence & Retrieval Engine (Phases 1–7)
Built from scratch in `backend/app/retrieval/` with dedicated design docs (`docs/phase1_design.md` – `docs/phase7_design.md`), phase summaries, and standalone CLI (`python -m app.retrieval.cli`):
* **Phase 1 — Persistent On-Disk `mmap` Inverted Index**: Custom binary format (`manifest.json`, `doc_store.idx/bin`, `terms.dict/idx`, `postings.bin`), code-aware tokenization (`camelCase` / `snake_case` splitting), and Okapi BM25 ranking across process restarts.
* **Phase 2 — Incremental Indexing Pipeline**: `(mtime_ns, size, sha256)` file fingerprinting + `git diff` / `git status` fast-path (including git subdirectories via `--show-prefix`), document tombstoning, segment compaction, and Windows drive-letter normalization.
* **Phase 3 — Custom HNSW ANN Semantic Index**: Malkov & Yashunin Hierarchical Navigable Small World graph (`vectors.bin`, `hnsw.bin`, `vector_manifest.json`) supporting local ONNX `FastEmbedProvider` (`BAAI/bge-small-en-v1.5`), NVIDIA NIM/OpenAI-compatible embeddings, or deterministic hashing embeddings.
* **Phase 4 — 3-Signal Hybrid Fusion Ranker**: Combines **BM25 Lexical + Graph BFS Proximity + HNSW Semantic Cosine** with configurable **Reciprocal Rank Fusion (RRF)** (`k=60`) and min-max Linear fusion.
* **Phase 5 — Structured Code Query DSL**: Hand-written lexer, recursive-descent parser, and graph/index executor supporting 7 filter types (`func:`, `lang:`, `calls:`, `called_by:`, `path:`, `kind:`, `imports:`), `AND`, negation (`-`/`NOT`), free-text hybrid ranking, and caret syntax diagnostics.
* **Phase 6 — Multi-Step Agentic Q&A & Ripple Explainer**: `CodebaseQAAgent` executes an auditable Retrieve → Reason → Cite loop emitting retrieval traces and disk-verified `[file:start-end]` citations with LLM or deterministic fallback.
* **Phase 7 — FastAPI & UI Integration**: Unified `RetrievalService` wired into `/api/search/*` and the `Ctrl+K` Command Palette & Search Modal.

### 3. Nous Ultimate Intelligence Layer (Phases 8–12)
* **Phase 8 — Persistent Repository Memory System (`backend/app/memory/`)**:
  * Stores structured `architecture`, `decision` (ADR), `bug` history, and `development` records on disk under `.nous/memory/memories.json` via Windows-safe atomic `mkstemp` + `os.replace`.
  * Includes `DevelopmentMemoryMiner` to auto-mine git churn hotspots, cycles, and `#HACK`/`#FIXME`/`#DO_NOT_REMOVE` flags, plus null-safe partial updates and semantic/lexical lookup.
* **Phase 9 — Token-Budgeted Context Compiler (`backend/app/context_compiler/`)**:
  * Compiles task-tailored context packs across 6 profiles (`feature`, `bugfix`, `refactor`, `migration`, `debug`, `security`).
  * Greedy AST-boundary packing, signature compression, dependency slices, bound memories, risk guardrails, targeted tests, and strict token budget enforcement with live compression telemetry.
* **Phase 10 — Pure-Python MCP Intelligence Server (`backend/app/mcp_server/`)**:
  * Standards-compliant JSON-RPC 2.0 MCP server supporting **`stdio`** (`python -m app.mcp_server --repo <path>`) and **HTTP** (`/api/mcp/rpc`, `/api/mcp/tools`, `/api/mcp/config`).
  * Exposes **7 MCP tools** (`nous.search`, `nous.explain`, `nous.context`, `nous.impact`, `nous.history`, `nous.remember`, `nous.review`) and 3 MCP resources, with copyable client configs for **Claude Code**, **Cursor**, **VS Code / Copilot**, and **Gemini CLI**.
* **Phase 11 — Autonomous Software Analysts Hub (`backend/app/analysts/`)**:
  * Coordinates **5 specialist analysts** (**Architecture**, **Security**, **Performance**, **Refactoring**, **Testing**) in full-repo or file-scoped mode.
  * Synthesizes a composite `0–100` score, letter grade (`A–F`), `PASS / WARN / BLOCK` ship verdict, prioritized findings, and 1-click blocker persistence to Repository Memory.
* **Phase 12 — Integrated Studios**: Context Compiler, Memory Vault, Analysts Hub, and MCP Connect Playground embedded directly into the main workbench.

### 4. Interactive Architecture Canvas & 38+ Diagnostic Tools
* **Hardware-Accelerated React Flow + Dagre Canvas**: 5 visual lenses (**Overall Files**, **Frontend**, **Backend**, **Module Clusters**, **Symbol Call Graph**), interactive **Viewport Radar** minimap with Top/Mid/Base/All sector jumps, vertical/horizontal layout switcher, and **Node Inspector** with PrismJS code preview & click-to-jump navigation.
* **AI & Impact Simulation**: **Architect AI** (Graph-RAG multi-provider LLM + deterministic fallback, `Ctrl+J`), **Interactive Ripple Effect Simulator** (cascade depth & perturbation attenuation $\text{Impact}(v) = \text{Weight} \times 0.85^{\text{dist}(u,v)}$ + Ripple Radar), **Transitive Impact Simulator**, **Dynamic UML Sequence Diagrams**, and **PR Impact Review Composer**.
* **Security, Data & Contracts**: **SAST Vulnerability Scanner** (secrets, SQLi, unsafe execution), **Source-to-Sink Taint & Data Flow Analyzer**, **Database Schema & ERD Reconstructor** (SQL DDL + Prisma), **API Flow Pipeline** & **Contract Mapper**, and **Unified Knowledge Graph**.
* **Quality, Drift & Forensics**: **8-Dimension Tech Debt Engine**, **AST Code Clone Detector**, **Dead Code & Orphan Sweeper**, **Refactoring Advisor**, **Test Advisor & Stub Generator**, **Module Cohesion Health**, **Clean Architecture 4-Tier Blueprint & Drift Timeline**, **Invariant Rules Linter**, **Branch Diff Compare**, **Code Archaeology**, **Git Churn Hotspots**, **Repository Time Machine**, **Execution Playback**, **Executive Audit Report**, **Auto-Docs**, and **PNG/SVG/Mermaid/PlantUML/JSON Export**.

### 5. Obsidian Blue-White Spatial Dock UI
* **Flat High-Contrast Dual Themes (`useTheme.ts`, `index.css`)**: Zero CSS/Tailwind gradients — crisp flat **Dark Mode (primary)** (`#05070e` / `#080c16` / `#0e1424`, pure white `#ffffff` text, solid `#2563eb` cobalt CTAs) and **Light Mode (secondary)** (`#f1f5fb` / `#ffffff`, navy ink `#051129`, solid `#1d4ed8` royal blue CTAs).
* **Full-Width Spatial Shell (`AppShell.tsx`)**: Slim `52px` Top Telemetry Ribbon (Repo switcher pill, centered `Ctrl K` Command Bar, `Tools ▾` quick popover, Live Watch toggle, Architect AI, Export, Dark/Light switch) + Floating Bottom Spatial Pill Dock (`Overview`, `Graph`, `Context`, `Memory`, `Analysts`, `MCP`, `All Tools`).
* **Asymmetrical Workspaces**: `7/5` 3-mode Ingestion Landing Portal, `8/4 + 5/7` `PulseHome` overview with live grade/verdict & hotspots, full-page studios, and searchable 38-tool `AllToolsDirectory`.

---

## Project Directory Layout

```txt
Nous/
├── backend/
│   ├── app/
│   │   ├── ai/                 # Graph-RAG context synthesis & multi-provider LLM client
│   │   ├── analysis/           # 37 diagnostic & simulation engines (Ripple, SAST, Taint, ERD, Drift, Clones, Debt, etc.)
│   │   ├── analysts/           # Phase 11: Autonomous 5-specialist Analysts Hub
│   │   ├── context_compiler/   # Phase 9: Token-budgeted Context Compiler Engine
│   │   ├── facts/              # RipEx relational FactStore & HTTP route extractors
│   │   ├── graph/              # NetworkX GraphStore, DependencyGraph, CallGraph, Louvain & Sequences
│   │   ├── mcp_server/         # Phase 10: Pure-Python JSON-RPC 2.0 MCP server (stdio + HTTP, 7 tools)
│   │   ├── memory/             # Phase 8: Persistent Repository Memory Vault + auto-miner
│   │   ├── parsers/            # Parallel RipEx adapter + Tree-sitter + multi-language AST frontends
│   │   ├── retrieval/          # Phases 1-7: mmap inverted index, HNSW ANN, Fusion, DSL, Agentic Q&A, CLI
│   │   ├── routers/            # 40 modular FastAPI REST routers
│   │   ├── config.py           # Settings & environment config
│   │   ├── git_cloner.py       # Non-interactive shallow git cloner & Windows-safe cleanup
│   │   ├── scanner.py          # 2-stage parallel RepoScanner with fallback
│   │   ├── state.py            # Thread-safe (RLock) atomic AppState lifecycle
│   │   └── main.py             # FastAPI app, CORS, SPA static mount, lifespan cleanup
│   ├── tests/                  # 27 pytest test modules (115+ passing tests)
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── analysts/       # Autonomous Analysts Hub workspace
│   │   │   ├── canvas/         # React Flow canvas, Dagre layout, theme-aware nodes/radar
│   │   │   ├── common/         # Dialog/inline workspace adapters
│   │   │   ├── context/        # Context Compiler Studio workspace
│   │   │   ├── dashboard/      # PulseHome executive overview + AllToolsDirectory (38 tools)
│   │   │   ├── ingest/         # 3-mode LandingIngestPortal + Switch Repo modal
│   │   │   ├── inspector/      # NodeInspector & PrismJS CodePreview
│   │   │   ├── layout/         # Theme-aware canvas FilterBar
│   │   │   ├── mcp/            # MCP Agent Setup & Live 7-Tool Playground
│   │   │   ├── memory/         # Repository Memory Vault workspace
│   │   │   ├── search/         # Ctrl+K Hybrid Search, Code DSL & Agentic Q&A modal
│   │   │   ├── ui/             # AppShell (Floating Dock), DialogShell, PageHeader, MetricCard, StatusBadge
│   │   │   └── [subsystems]/   # 30+ diagnostic, ripple, drift, security, ERD & reporting views
│   │   ├── hooks/useTheme.ts   # Persistent Dark / Light theme hook
│   │   ├── services/api.ts     # Typed Axios API client
│   │   ├── types/index.ts      # Complete TypeScript models
│   │   ├── index.css           # Flat Obsidian Blue-White Dark & Light CSS tokens
│   │   └── App.tsx             # Top-level state, shortcuts (Ctrl+K, Ctrl+J, Esc) & workspace router
│   ├── package.json
│   └── vite.config.ts
├── docs/                       # Phase 1-7 design notes & MCP integration guide
├── Dockerfile & docker-compose.yml
└── README.md
```

---

## Installation & Quickstart

### Prerequisites
* **Python**: `3.11+` (`3.13` recommended)
* **Node.js**: `18.0+` (with `npm`)
* **Git**: Available in `$PATH`

### Local Development Setup

#### 1. Backend Service (Port `8000`)
**Windows (PowerShell):**
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -e .
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

**macOS / Linux:**
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
* REST API base: `http://127.0.0.1:8000`
* Swagger / OpenAPI docs: `http://127.0.0.1:8000/docs`

*(Optional) Set `GEMINI_API_KEY`, `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GROQ_API_KEY`, or `NVIDIA_API_KEY` for live LLM synthesis — Nous runs 100% locally with deterministic fallbacks if no key is provided.*

#### 2. Frontend Client (Port `5173`)
In a separate terminal:
```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```
Open **`http://127.0.0.1:5173/`** (or `http://localhost:5173/`) in your browser.

---

### Retrieval CLI & MCP Server Usage

#### Custom Retrieval & Context Compiler CLI
```powershell
cd backend
python -m app.retrieval.cli index tests\fixtures\python_project
python -m app.retrieval.cli embed-index tests\fixtures\python_project --provider hashing
python -m app.retrieval.cli hybrid-search tests\fixtures\python_project "check user session validity"
python -m app.retrieval.cli dsl-search tests\fixtures\python_project "calls:decode_token lang:py"
python -m app.retrieval.cli ask tests\fixtures\python_project "What would break if decode_token changes?" --no-llm
```

#### Native MCP `stdio` Server (for Claude Code, Cursor, VS Code, Gemini CLI)
```bash
python -m app.mcp_server --repo /path/to/your/repo
```
Ready-to-copy client JSON and CLI commands are also generated inside the **MCP** tab in the Nous UI.

---

### Production Single-Port & Docker Deployment

```bash
# Single-port production serving
cd frontend && npm run build
cd ../backend && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000

# Or via Docker Compose
docker compose up -d --build
```
Access the production app at `http://127.0.0.1:8000/`.

---

## Verification & Quality Assurance

```powershell
# Backend automated test suite (27 modules)
cd backend
.\.venv\Scripts\python.exe -m pytest tests/ -v

# Frontend TypeScript check & Vite bundle
cd frontend
npm run build
```

---

## License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for details.
