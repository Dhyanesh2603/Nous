# Nous

Local-first static codebase analysis and software architecture intelligence platform. Nous ingests polyglot repositories, builds unified ASTs and dependency/call graphs, and exposes interactive topology views, static diagnostics, blast-radius simulation, and Graph-RAG architectural querying.

## Architecture

```mermaid
graph TD
    subgraph Ingestion ["1. Ingestion"]
        A1[Local Directory]
        A2[Remote Git Repo]
        A3[ZIP Archive]
        A4[Single Source File]
    end

    subgraph Parsing ["2. Polyglot AST Extraction"]
        B1[Tree-sitter Parser Engine]
        B2[Python ast / libcst]
        B3[SQL DDL & Prisma Grammar]
    end

    subgraph Modeling ["3. GraphStore & Fact Engine"]
        C1[Dependency Graph]
        C2[Cross-File Symbol Call Graph]
        C3[Louvain Community Modularity]
        C4[RipEx Relational Fact Store]
    end

    subgraph Diagnostics ["4. Analysis Subsystems"]
        D1[Architect AI & Graph-RAG]
        D2[Ripple Effect Simulator]
        D3[SAST & Data Flow Taint]
        D4[Database ERD Reconstructor]
        D5[Architecture Drift & Rules]
        D6[Clones, Dead Code & Tech Debt]
    end

    subgraph Presentation ["5. Web UI"]
        E1[React Flow Canvas]
        E2[Command Palette Ctrl+K]
        E3[Audit Report & PDF Export]
        E4[Mermaid & PlantUML Export]
    end

    Ingestion --> Parsing
    Parsing --> Modeling
    Modeling --> Diagnostics
    Diagnostics --> Presentation
```

Core static analysis runs locally using Tree-sitter, language-native AST parsers, and NetworkX (Tarjan's SCC, Louvain modularity, Dagre layout) without sending source code to external services. External LLM providers in Architect AI are optional and fall back to a local heuristic explainer when no API key is configured.

## Capabilities

### Architecture Graph & Visual Lenses
- **React Flow + Dagre Canvas**: Interactive dependency and call graph with minimap, zoom (`20%`–`200%`), and sector presets (Ingress, Core Services, Persistence).
- **Lenses**: All Files, Frontend, Backend, Module Clusters (Louvain modularity), and Symbol Call Graph.
- **Node Inspector**: File LOC, language, cyclomatic complexity, fan-in/fan-out, symbol catalog, syntax-highlighted source preview, and transitive blast-radius lookup.
- **Command Palette (`Ctrl+K` / `Cmd+K`)**: Keyboard launcher (`>` for tools/modals) and hybrid AST symbol search (BM25 + Reciprocal Rank Fusion).
- **Export**: PNG (`1x`, `2x`, `3x`), SVG, Mermaid, PlantUML, and JSON topology.

### Impact & Cascade Simulation
- **Ripple Effect Simulator (`/api/ripple/simulate`)**: Models Breaking, Behavioral, and Additive changes with depth-bounded BFS and exponential distance decay ($\text{Impact}(v) = \text{Weight}(\text{type}) \times 0.85^{\text{dist}(u,v)}$), contract risk flags, and prioritized test recommendations.
- **Transitive Impact (`/api/impact`)**: Forward and backward reachability across the call graph.
- **PR Impact Analyzer (`/api/pr-analyzer`)**: Parses Git diffs to compute modified symbol blast radius and untested paths.

### Security, Quality & Evolution
- **SAST Scanner (`/api/security/scan`)**: Detects hardcoded secrets (entropy + regex), unparameterized SQL queries, and unsafe dynamic execution (`eval`, `exec`, `os.system`, `subprocess(shell=True)`) with CWE tags.
- **Data Flow Taint (`/api/data-flow`)**: Traces unvalidated inputs to sensitive sinks.
- **Database ERD (`/api/database/schema`)**: Parses SQL DDL and Prisma schemas to reconstruct tables, keys, constraints, and cardinalities.
- **Technical Debt (`/api/tech-debt`)**: Scores cyclomatic complexity, churn, circular dependencies, clones, file size, dead code, documentation gaps, and maintainability index.
- **Code Clones & Dead Code (`/api/analysis/clones`, `/api/dead-code`)**: Normalized AST subtree hashing for Type-1/Type-2 clones and zero-in-degree symbol detection.
- **Refactoring & Test Advisors (`/api/refactoring/advice`, `/api/test-advisor`)**: Detects structural smells and generates `pytest`/`jest`/`vitest` test stubs for uncovered high-complexity functions.
- **Drift, Rules & Time Machine (`/api/drift`, `/api/architecture/rules`, `/api/timemachine`)**: Baseline drift checks, layer boundary linting, Git commit history replay, API route-to-DB tracing (`/api/api-mapper`), and Markdown/PDF audit reports (`/api/executive-report`).

### Architect AI (`/api/architect-ai/query`)
- Grounds Q&A in the extracted AST sub-graph (dependencies, caller/callee bindings, imports, cycles) and generates Mermaid sequence diagrams.
- Supports Gemini (`gemini-2.5-flash`), Anthropic (`claude-3-5-sonnet`), OpenAI (`gpt-4o`), Groq (`llama-3.3-70b`), local Ollama (`deepseek-r1`, `llama3`), and a built-in offline heuristic fallback.

## Supported Languages

| Language | Parser | Extracted Symbols & Relationships |
| :--- | :--- | :--- |
| Python | `ast`, `libcst` | Classes, functions, coroutines, decorators, imports, calls, route decorators |
| TypeScript / TSX | Tree-sitter | Interfaces, types, classes, functions, JSX components, imports/exports, calls |
| JavaScript / JSX | Tree-sitter | ES modules, CommonJS `require`, classes, functions, calls, components |
| Go | Tree-sitter | Packages, structs, interfaces, functions, methods, imports, goroutines |
| Rust | Tree-sitter | Structs, traits, impl blocks, functions, `use` declarations, macros |
| Java & Kotlin | Tree-sitter | Classes, interfaces, methods, annotations, imports, inheritance |
| C / C++ | Tree-sitter | `#include`, structs, classes, functions, namespaces |
| Svelte & Vue | Custom | Single-file components, script blocks, component dependencies |
| SQL / Prisma | Custom | `CREATE TABLE`, columns, primary/foreign keys, Prisma relations |

## Repository Structure

```text
nous/
├── backend/
│   ├── app/
│   │   ├── ai/                 # Graph-RAG context builder & multi-provider LLM client
│   │   ├── analysis/           # 37 static analysis and diagnostic engines
│   │   ├── graph/              # GraphStore, DependencyGraph, CallGraph
│   │   ├── parsers/            # Tree-sitter and language-native AST extractors
│   │   ├── routers/            # 36 FastAPI routers (70+ endpoints)
│   │   ├── config.py           # Settings and API key configuration
│   │   ├── git_cloner.py       # Remote Git cloning and branch resolution
│   │   ├── scanner.py          # Repository scanner and AST orchestration
│   │   ├── state.py            # Active repository state store
│   │   └── main.py             # FastAPI entry point and SPA static serving
│   ├── tests/                  # 52 unit and integration tests
│   └── pyproject.toml
├── frontend/
│   ├── src/
│   │   ├── components/         # React Flow canvas, modals, command palette, reports
│   │   ├── services/           # Typed API clients
│   │   ├── types/              # TypeScript interfaces
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── package.json
│   └── vite.config.ts
├── Dockerfile
├── docker-compose.yml
└── DOCUMENTATION.md
```

## Setup & Usage

### Prerequisites
- Python 3.11+
- Node.js 18+
- Git

### Local Development

Backend:
```bash
cd backend
python -m venv .venv

# Linux / macOS
source .venv/bin/activate
# Windows (PowerShell)
.\.venv\Scripts\Activate.ps1

pip install -e .

# Optional: configure an LLM provider for Architect AI
# export GEMINI_API_KEY="..."
# export OPENAI_API_KEY="..."
# export ANTHROPIC_API_KEY="..."
# export GROQ_API_KEY="..."

python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
API docs are served at `http://127.0.0.1:8000/docs`.

Frontend (in a separate terminal):
```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```
Open `http://localhost:5173`.

### Single-Port Production Build

```bash
cd frontend && npm run build
cd ../backend && python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### Docker Compose

```bash
docker compose up -d --build
# Stop
docker compose down
```

## Verification

```bash
# Backend tests (52 tests)
cd backend && pytest tests/ -v

# Frontend type-check and build
cd frontend && npm run build
```

## License

MIT. See [LICENSE](LICENSE).
