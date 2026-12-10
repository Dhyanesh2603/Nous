# Nous — Complete UI Design & Refactoring Context (`ui-context.md`)

> **Purpose:** This document gives a UI/UX designer or AI design partner (Claude) complete, ground-truth context about **Nous** — its product vision, user flows, current frontend stack, all 40+ features & modals, backend API contracts, and current UX pain points — so you can design a cohesive, flagship **major UI refactoring**.

---

## 1. Product Vision & Identity

**Nous** is a **Software Intelligence Platform** — *"the operating system for AI software engineering"* — that builds a living digital twin of any codebase for both **human engineers** and **AI coding agents** (Claude Code, Cursor, VS Code / Copilot, Gemini CLI).

- **Core Philosophy:** *"AI agents should not read codebases. They should understand them."*
- **What makes Nous unique:**
  1. **Zero-dependency custom retrieval engine** built from scratch in Python: persistent `mmap` BM25 inverted index + incremental file/git indexer + custom HNSW ANN vector index + 3-signal Hybrid Fusion (Lexical + Graph Proximity + Semantic) + Structured Code Query DSL (`func: lang: calls: called_by: path:`) + Multi-step Agentic Q&A.
  2. **Nous Ultimate Intelligence Layer (Flagship 4 Studios):**
     - **Context Compiler Studio:** Compiles minimal, architecture-grounded, token-budgeted context packs for AI coding agents (e.g., 80k raw repo tokens → 6k optimized tokens, showing exact compression ratio & section budgets).
     - **Repository Memory Vault:** Persistent long-term memory (`architecture`, `decision`, `bug`, `development`) + auto-mining from git/codebase so AI agents never forget why decisions were made.
     - **Autonomous Software Analysts Hub:** Coordinated 5-specialist review (Architecture, Security, Performance, Refactoring, Testing) producing an `A–F` grade, `PASS / WARN / BLOCK` ship verdict, and 1-click memory persistence.
     - **MCP AI Agent Integration Studio:** Pure-Python JSON-RPC 2.0 MCP server (`stdio` + HTTP) with copyable configs for Claude Code, Cursor, VS Code/Copilot, and Gemini CLI + a live interactive 7-tool MCP Playground.
  3. **Interactive Visual Software Universe:** React Flow + Dagre dependency/call/module/frontend/backend graphs with Blast Radius simulation, Ripple Effect cascade animator, Clean Architecture 4-tier drift verification, Code Archaeology, SAST security, Data Flow taint analysis, ERD viewer, and Time Machine.

---

## 2. Frontend Tech Stack & Constraints

- **Framework:** React `19.2.8`, TypeScript `~6.0.2`, Vite `8.2.0`
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite` `4.3.3`)
- **Graph Visualization:** `@xyflow/react` `12.11.3` + `dagre` `0.8.5` + `html-to-image` `1.11.13`
- **Icons & Code Highlighting:** `lucide-react` `1.31.0`, `prismjs` `1.30.0`
- **HTTP Client:** `axios` `1.19.0` (proxied to FastAPI backend at `/api/*`)
- **Typography & Theme (current):**
  - Dark-first (`color-scheme: dark`), surface `#030712` / `#0f172a`, cyan accent `#22d3ee`, Inter (UI) + JetBrains Mono (code/metrics/telemetry).
  - Native HTML `<dialog>` (`UltimateModal.tsx`) used for the 4 flagship Nous Ultimate studios.
- **Hard Technical Constraints:**
  - **Do NOT touch the backend parsing/retrieval engines** — the UI talks exclusively to the existing FastAPI `/api/*` endpoints (`frontend/src/services/api.ts` and `frontend/src/types/index.ts`).
  - **First-screen requirement:** Opening `localhost` MUST show the **3-mode Ingestion Landing Portal** first (Clone GitHub Repo / Local Directory Path / Upload File or ZIP) — NEVER jump straight into a default/empty graph.
  - **Scrollability:** Landing page and all workspace/modal panels must scroll smoothly without clipping on desktop (1280×720+) and laptop viewports.
  - **Keyboard-first:** `Ctrl+K` / `Cmd+K` (Command Palette / Search & Agentic Q&A), `Ctrl+J` (Architect AI), `Escape` (close active drawer/modal).

---

## 3. Current User Journey & Information Architecture

```
[1. LandingIngestPortal]  ──(Ingest GitHub / Local / Upload)──►  [2. Workspace Shell]
                                                                    ├── Header (Repo badge, View switcher, Quick studio triggers, Ctrl+K)
                                                                    ├── Main Surface (switched by viewMode):
                                                                    │     ├── 'overview'  → RepositoryDashboard (Hero + Metrics + 6 Segments + 40+ Tool Cards)
                                                                    │     └── 'file' | 'frontend' | 'backend' | 'module' | 'symbol'
                                                                    │                     → FilterBar + ArchitectureCanvas (React Flow + MinimapRadar) + NodeInspector (CodePreview)
                                                                    └── 38+ Modals / Drawers (currently triggered via boolean states in App.tsx)
```

---

## 4. Complete Feature Inventory (What the UI Must Organize)

### A. Entry & Ingestion
1. **Landing Ingest Portal** (`LandingIngestPortal.tsx`) & **Switch Repo Modal** (`IngestModal.tsx`):
   - Mode 1: **GitHub Repository URL** (clone & index)
   - Mode 2: **Local Folder / Single File Path**
   - Mode 3: **Upload Source File or `.zip` Archive**
   - Live Watch Mode toggle (real-time filesystem re-indexing).

### B. Flagship Tier — Nous Ultimate (Primary Intelligence Layer)
1. **Universal Command Palette: Search, DSL & Agentic Q&A** (`SearchModal.tsx`, `Ctrl+K`):
   - **Hybrid Search** (`rrf` / `linear` / `lexical` / `semantic`) with score breakdown (`BM25 + Graph + Semantic`).
   - **Structured Code Query DSL** (`func: lang: calls: called_by: path:` composable with `AND`).
   - **Agentic Q&A** (multi-step retrieve → reason → cite loop with visible retrieval trace & clickable file/symbol citations that navigate directly into the graph).
   - **Index Status & Controls** (Build Semantic HNSW Index, Incremental Re-index).
2. **Context Compiler Studio** (`ContextCompilerModal.tsx`):
   - Task input + 6 task profiles (`feature`, `bugfix`, `refactor`, `migration`, `debug`, `security`), token budget slider (`1k–24k`), fusion ranker selector, optional focus files.
   - Telemetry banner (Raw repo tokens vs. Compiled tokens, % saved, compression ratio `Nx`), structured section breakdown with token progress bars, raw Markdown preview, 1-click Copy Agent Pack.
3. **Repository Memory Vault** (`MemoryVaultModal.tsx`):
   - 4 memory types (`architecture`, `decision`, `bug`, `development`), category filter pills with counts, semantic/keyword search, Auto-Mine Repo button, Create/Edit/Delete memory records with rationale, alternatives, tradeoffs, linked files/symbols, and tags.
4. **Autonomous Software Analysts Hub** (`AnalystsHubModal.tsx`):
   - Optional file scope + "Persist blockers to Memory" toggle.
   - Ship Verdict banner (`PASS` / `WARN` / `BLOCK`, Grade `A–F`, score `/100`), 5 interactive specialist scorecard cards (`Architecture`, `Security`, `Performance`, `Refactoring`, `Testing`), filterable findings stream with severity badges & 1-click "Remember" save to Memory.
5. **MCP AI Agent Integration Studio** (`MCPConnectModal.tsx`):
   - Tab 1: Ready-to-copy configs & CLI commands for **Claude Code**, **Cursor**, **VS Code / Copilot**, and **Gemini CLI**, plus exposed 7-tool catalog.
   - Tab 2: Live interactive **MCP Tool Playground** (`nous.search`, `nous.explain`, `nous.context`, `nous.impact`, `nous.history`, `nous.remember`, `nous.review`).

### C. Core Visual Workspace — Interactive Graph Canvas
- **ArchitectureCanvas** (`ArchitectureCanvas.tsx`, `CustomNodes.tsx`, `CustomEdges.tsx`, `MinimapRadarControl.tsx`, `FilterBar.tsx`):
  - 5 Canvas Lenses: `Overall File Graph`, `Frontend Lens`, `Backend Lens`, `Module Clusters`, `Symbol Call Graph`.
  - **NodeInspector** (`NodeInspector.tsx` + `CodePreview.tsx`): Slide-over inspector showing file/symbol metadata, incoming/outgoing dependencies, complexity, blast radius trigger, archaeology shortcut, and syntax-highlighted code preview.

### D. Secondary Intelligence Tools (Currently 30+ Separate Modals)
Grouped by domain in `RepositoryDashboard.tsx`:
- **AI & Simulation:** Architect AI (`ArchitectAIModal`, `Ctrl+J`), Interactive Ripple Effect Simulator (`RippleSimulatorModal` + `ImpactRadarCanvas` + `ImpactMathCard`), Change Impact & Blast Radius (`ImpactSimulatorModal`), Dynamic Sequence Diagrams (`SequenceModal`).
- **Drift & Boundaries:** Clean Architecture 4-Tier Blueprint & Drift Timeline (`ArchitectureDriftModal`, `ExpectedVsActualDiagram`, `CommitDriftEvolutionGraph`, `ArchitectureVerificationDialog`), Architecture Style Classifier (`ArchitectureStyleModal`), Invariant Rules (`RulesModal`), Branch Diff (`CompareModal`).
- **Archaeology & Forensics:** Code Archaeology & Legacy Debt Flags (`ArchaeologyModal`), Git Churn & Hotspots (`AnalyticsDrawer`), Repository Time Machine (`TimeMachineModal`), Execution Path Playback (`ExecutionPlaybackModal`), Commit Timeline (`TimelineModal`).
- **Quality & Tech Debt:** Executive Audit Report (`ExecutiveReportModal`), Health Score (`HealthScoreModal`), 8D Tech Debt Matrix (`TechDebtModal`), Dead Code Sweeper (`DeadCodeModal`), AST Code Clones (`ClonesModal`), Refactoring Advisor (`RefactoringModal`), Test Advisor (`TestAdvisorModal`), Module Cohesion & Health (`ModuleHealthModal`).
- **Security, Data & Contracts:** SAST Security Scanner (`SecurityModal`), Data Flow Taint Analyzer (`DataFlowModal`), Database Schema & ERD (`DatabaseModal`), API Flow Pipeline (`ApiFlowModal`), API Contract Mapper (`ApiMapperModal`), Cross-Module Dependencies (`DependencyModal`), Unified Knowledge Graph (`KnowledgeGraphModal`), Framework Overview (`FrameworkModal`), Migration Planner (`MigrationPlannerModal`).
- **PR & Docs & Export:** Automated PR Review Composer (`PRImpactModal`), Code Review (`CodeReviewModal`), Auto-Generated Docs (`DocumentationModal`), Platform Manual (`PlatformDocumentationModal`), Graph/Report Export (`ExportModal`).

---

## 5. Current UX Pain Points (Why We Are Refactoring)

1. **Modal Overload ("38 Boolean Modals in `App.tsx`"):**
   - Almost every feature is currently a standalone modal triggered from a crowded dashboard grid. Users lose spatial context, cannot compare views side-by-side, and have to remember which of 6 dashboard tabs hides a tool.
2. **Flat Visual Hierarchy:**
   - The 5 flagship **Nous Ultimate** capabilities (Command Palette/Q&A, Context Compiler, Memory Vault, Analysts Hub, MCP Connect) compete visually with 30+ legacy/utility tools instead of feeling like a unified, cohesive workbench.
3. **Disconnected Graph ↔ Intelligence Loop:**
   - Clicking findings in Analysts, Security, Ripple, or Memory should seamlessly highlight/focus nodes on the Architecture Canvas or open a split-pane Inspector, rather than forcing modal-close → hunt-on-canvas.
4. **Heavy Dashboard Wall of Cards:**
   - `RepositoryDashboard.tsx` is ~1,250 lines and acts as a giant launcher directory instead of an executive, live intelligence home screen with actionable signals (health grade, active blockers, recent memories, top hotspots, quick AI context compiler).
5. **Inconsistent Modal Chrome & Density:**
   - The 4 newest studios use `UltimateModal.tsx` (native `<dialog>`), while 30+ older modals use custom `fixed inset-0` divs with varying headers, paddings, scrollbars, and close behaviors.

---

## 6. Design Direction Requested from Claude

Please design a **cohesive, modern developer-tool UI architecture** (think Linear / Raycast / Vercel / Cursor / Retool-grade polish) for Nous's major UI refactor:

1. **Application Shell & Navigation Architecture:**
   - Replace the "Overview wall of cards + 38 modals" with a structured **IDE / Workbench layout** (e.g., collapsible left activity rail / sidebar grouped into 5–6 clear workspaces: *Home / Executive Pulse*, *Architecture Graph*, *Context & Memory*, *Analysts & Quality*, *Security & Drift*, *MCP & Agents*, plus a global `Ctrl+K` Command Palette).
   - Decide what should be **full-page workspace views**, what should be **split-pane / side-drawer panels** alongside the Graph Canvas, and what should remain **focused modals** (e.g., `Ctrl+K` Command Palette, Switch Repo, Export).
2. **Visual Design System:**
   - Refined dark-mode palette, surface elevation tiers, typography hierarchy, spacing tokens, subtle borders/dividers, status/severity color semantics, and micro-interactions (using Tailwind CSS v4 tokens in `index.css`).
3. **Redesigned Key Screens (Wireframes / Layout Specs):**
   - **Screen 1:** 3-Mode Ingestion Landing Portal (clean, inviting, zero-clutter first impression).
   - **Screen 2:** Executive Intelligence Home (live repository pulse: Health Grade, Ship Verdict, Token Compression preview, Top Hotspots, Recent Memories, Quick Actions — NOT a 40-card wall).
   - **Screen 3:** Interactive Architecture Canvas + Docked Right Inspector / Bottom Trace Drawer (Graph ↔ Findings ↔ Code Preview working together).
   - **Screen 4:** Unified Nous Ultimate Workbench (Context Compiler, Memory Vault, Analysts Hub, MCP Studio as first-class views).
   - **Screen 5:** Global `Ctrl+K` Command Palette (Hybrid Search + DSL + Agentic Q&A + Quick Tool Navigation in one unified surface).
4. **Component & Migration Plan:**
   - Shared UI primitives (`Shell`, `Sidebar`, `TopBar`, `PageHeader`, `MetricCard`, `SplitPane`, `UnifiedModal`, `StatusBadge`, `EmptyState`).
   - Phased rollout plan that keeps all existing backend API calls in `frontend/src/services/api.ts` working without breaking functionality.
