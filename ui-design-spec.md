# Nous — UI Design & Refactoring Specification (`ui-design-spec.md`)

> **Handoff Target:** Implementation instructions for Antigravity (frontend only).  
> **Scope:** UI architecture, visual design system, Dark (primary) + Light (secondary) themes, layout specs for every screen, component primitives, and migration rules.  
> **Non-Goal:** Do **not** modify any backend Python code, parsing engines, or `/api/*` contracts. Reuse `frontend/src/services/api.ts` and `frontend/src/types/index.ts` as-is.

---

## 1. Visual Identity & Anti-Slop Rules

### Aesthetic Direction: **"Architectural Studio"**
Nous is an engineering instrument — closer to an architectural drafting table + precision IDE than a marketing SaaS dashboard.

**Strict Anti-Slop Rules (Do NOT do these):**
1. **No AI-template clichés:** No neon cyan/purple radial blur blobs, no glowing gradient borders, no rainbow gradient text, no `backdrop-blur` glassmorphism soup.
2. **No 40-card launcher walls:** Never render a giant grid of 30+ tool cards. Every tool lives inside a clear workspace with a real job to do.
3. **No 38-modal spaghetti:** Replace modal popups with first-class **full-page workspaces**, **sub-tabs**, and **docked split-pane drawers**. Only 3 true modals remain in the entire app.
4. **No visual noise:** Maximum **1 primary accent** per view. Borders are crisp `1px solid` hairlines. Elevation comes from subtle surface stepping + hairline contrast, not heavy drop shadows.
5. **No clipped scrollbars or trapped layouts:** Every scroll region has explicit `min-h-0 overflow-y-auto`, and the Landing Portal scrolls cleanly at `1280×720` and smaller viewports.

---

## 2. Color System & Dual Theme Tokens (Dark Primary, Light Secondary)

Implement theme switching via `data-theme="dark"` (default) and `data-theme="light"` on `document.documentElement`, persisted in `localStorage` (`nous-theme`), with a single-click Sun/Moon toggle in the Top Bar.

Define all semantic CSS variables in `frontend/src/index.css` so **zero components hardcode `bg-slate-950` or `text-white`**.

### Palette Philosophy
- **Dark Theme (Primary):** Warm carbon-ink surfaces (easier on the eyes than harsh `#000000` or cold blue-slate) + crisp hairline borders + **Signal Amber (`#E5A00D`)** primary accent + **Teal (`#2E9E8F`)** for live/active intelligence indicators.
- **Light Theme (Secondary):** Warm architectural paper (`#F7F6F2`) + pure white elevated cards (`#FFFFFF`) + stone hairline borders + **Deep Ochre (`#B87400`)** primary accent + **Deep Teal (`#1A7A6D`)** live indicator.

```css
/* Dark Theme (Default / Primary) */
:root,
[data-theme="dark"] {
  color-scheme: dark;

  /* Surfaces (4-step elevation) */
  --bg-canvas:        #0C0D10;   /* App backdrop & graph canvas */
  --bg-shell:         #111318;   /* Sidebar & top bar */
  --bg-surface:       #161920;   /* Cards, panels, tables */
  --bg-surface-hover: #1D212B;   /* Hover rows, active tabs */
  --bg-inset:         #0E1015;   /* Code blocks, inputs, wells */

  /* Borders */
  --border-subtle:    #222631;
  --border-default:   #2D3240;
  --border-strong:    #3E4556;

  /* Text */
  --text-primary:     #ECEEF2;
  --text-secondary:   #9BA3B4;
  --text-muted:       #666F82;
  --text-inverse:     #0C0D10;

  /* Brand & Functional Accents */
  --accent-primary:       #E5A00D; /* Signature Amber — primary CTAs, active nav */
  --accent-primary-hover: #F0B429;
  --accent-primary-soft:  rgba(229, 160, 13, 0.12);
  --accent-live:          #2E9E8F; /* Live watch, connected MCP, healthy index */
  --accent-live-soft:     rgba(46, 158, 143, 0.14);

  /* Semantic Status (Muted, high contrast >= 4.5:1) */
  --status-pass:      #34C77B;
  --status-pass-bg:   rgba(52, 199, 123, 0.12);
  --status-warn:      #E5A00D;
  --status-warn-bg:   rgba(229, 160, 13, 0.12);
  --status-block:     #E55353;
  --status-block-bg:  rgba(229, 83, 83, 0.13);
  --status-info:      #5B9BF8;
  --status-info-bg:   rgba(91, 155, 248, 0.12);
}

/* Light Theme (Secondary) */
[data-theme="light"] {
  color-scheme: light;

  /* Surfaces */
  --bg-canvas:        #F7F6F2;   /* Warm paper backdrop */
  --bg-shell:         #EFECE6;   /* Sidebar & top bar */
  --bg-surface:       #FFFFFF;   /* Cards, panels, tables */
  --bg-surface-hover: #F4F2EC;   /* Hover rows, active tabs */
  --bg-inset:         #F2F0EA;   /* Code blocks, inputs, wells */

  /* Borders */
  --border-subtle:    #E5E2D9;
  --border-default:   #D5D1C5;
  --border-strong:    #B9B3A4;

  /* Text */
  --text-primary:     #17191E;
  --text-secondary:   #4F5665;
  --text-muted:       #7A8191;
  --text-inverse:     #FFFFFF;

  /* Brand & Functional Accents */
  --accent-primary:       #B87400;
  --accent-primary-hover: #9C6200;
  --accent-primary-soft:  rgba(184, 116, 0, 0.10);
  --accent-live:          #1A7A6D;
  --accent-live-soft:     rgba(26, 122, 109, 0.10);

  /* Semantic Status */
  --status-pass:      #15803D;
  --status-pass-bg:   rgba(21, 128, 61, 0.10);
  --status-warn:      #B45309;
  --status-warn-bg:   rgba(180, 83, 9, 0.10);
  --status-block:     #C81E1E;
  --status-block-bg:  rgba(200, 30, 30, 0.10);
  --status-info:      #1D4ED8;
  --status-info-bg:   rgba(29, 78, 216, 0.10);
}
```

---

## 3. Typography & Spacing Discipline

- **UI Font:** `'Plus Jakarta Sans', 'Inter', system-ui, sans-serif` (clean geometric humanist; headings at `letter-spacing: -0.02em`, weight `600–700`).
- **Mono Font:** `'JetBrains Mono', ui-monospace, monospace` — used **strictly** for file paths, symbol names, token counts, grades, DSL queries, JSON/code, and keyboard shortcuts (`Ctrl+K`).
- **Type Scale:**
  - Page Title: `20px / 28px` (`font-semibold`)
  - Section Title: `13px / 18px` (`font-semibold`, `text-primary`)
  - Eyebrow / Label: `11px / 14px` (`font-medium`, uppercase, `tracking-wider`, `text-muted`)
  - Body: `13px / 20px` (`text-secondary`)
  - Metric Figure: `24px / 28px` (`font-mono font-semibold tabular-nums`)
- **Spacing & Radius:**
  - Base grid: `4px`. Standard card padding: `16px` (`p-4`), panel gap: `16px` (`gap-4`), page padding: `24px` (`p-6`).
  - Border radius: `8px` (`rounded-lg`) for cards/panels, `6px` (`rounded-md`) for buttons/inputs, `4px` (`rounded`) for badges/kbd chips. Never mix `rounded-2xl` and `rounded-sm` arbitrarily.

---

## 4. Information Architecture & Application Shell

Replace the current "Overview Dashboard + 38 Modals" with a **6-Workspace Workbench Shell**:

```
┌─────────────────────────────────────────────────────────────────────────┐
│ TOP BAR (48px)                                                          │
│ [Nous] [repo-name ▾]  |  [ ⌘K Search, DSL, or Ask Nous... ]  |  ● Live │
│                                        [Switch Repo] [☀/☾] [Export]    │
├──────────┬──────────────────────────────────────────────────────────────┤
│ SIDEBAR  │ WORKSPACE CANVAS (fills remaining width/height, min-h-0)     │
│ (216px / │                                                              │
│ 56px     │  Active workspace renders here as a real full-page view      │
│ rail)    │  with optional sub-tabs and docked split-pane drawers.       │
│          │                                                              │
│ • Pulse  │                                                              │
│ • Graph  │                                                              │
│ • Context│                                                              │
│ • Memory │                                                              │
│ • Analysts                                                              │
│ • Agents │                                                              │
│ ──────── │                                                              │
│ Tools ▸  │                                                              │
│  Drift   │                                                              │
│  Ripple  │                                                              │
│  History │                                                              │
│  Data    │                                                              │
│  PR/Docs │                                                              │
└──────────┴──────────────────────────────────────────────────────────────┘
```

### Navigation Mapping (Zero Feature Loss, Zero Clutter)

| Primary Workspace (Sidebar) | What Lives Inside (Full-Page View + Sub-Tabs) |
| :--- | :--- |
| **1. Pulse** *(Default after ingest)* | Executive Home: Repo health grade, Ship Verdict summary, Token Compression quick-preview, Top Hotspots (git churn), Recent Memories, Active Blockers, and 1-click jumps. |
| **2. Graph** | Full-bleed React Flow **Architecture Canvas** with compact floating Lens Bar (`Overall`, `Frontend`, `Backend`, `Modules`, `Symbols`), inline Filter Strip, **Docked Right Inspector** (`NodeInspector` + `CodePreview`), and **Collapsible Bottom Drawer** (`Ripple Simulator`, `Impact / Blast Radius`, `Code Archaeology`, `Sequence Diagram`). |
| **3. Context** | Full-page **Context Compiler Studio** (2-column split: left config rail with task/profile/budget/focus files; right live token telemetry + Breakdown/Markdown tabs + Copy Agent Pack). |
| **4. Memory** | Full-page **Repository Memory Vault** (3-pane master-detail: left category filter + Auto-Mine; middle searchable memory list; right full detail & inline create/edit form). |
| **5. Analysts** | Full-page **Autonomous Analysts Hub** with clean top sub-tabs consolidating quality & security tools: `Overview (5 Analysts)` · `Security & Taint` · `Tech Debt & Clones` · `Dead Code & Tests` · `Executive Audit`. |
| **6. Agents (MCP)** | Full-page **MCP Integration Studio**: `Setup Configs` (Claude Code, Cursor, VS Code, Gemini CLI) + `Live 7-Tool Playground`. |
| **Secondary Group ("Deep Tools" in Sidebar)** | Clean sub-nav items that open as full-page views (not popups!): **Drift & Rules** (`Clean Arch Blueprint`, `Drift Timeline`, `Style`, `Rules`, `Branch Diff`), **History** (`Time Machine`, `Timeline Replay`, `Execution Playback`, `Git Churn`), **Data & APIs** (`Database ERD`, `API Flow`, `API Contracts`, `Dependencies`, `Knowledge Graph`, `Frameworks`), **PR & Docs** (`PR Review Composer`, `Code Review`, `Migration Planner`, `Auto Docs`, `Platform Manual`). |

### Only 3 True Modals Remain (All using unified `DialogShell` on native `<dialog>`)
1. **`Ctrl+K` Command Palette** (`Search`, `DSL`, `Agentic Q&A`, + instant `Jump to Tool / Workspace` commands).
2. **Switch Repository Modal** (reuses the 3-Mode Ingest component).
3. **Export Modal** (PNG, SVG, JSON, Markdown).
*(Architect AI `Ctrl+J` becomes a sleek **Docked Right Slide-Over Drawer** so users can chat while still looking at the Graph or Findings!)*

---

## 5. Screen-by-Screen Layout Specifications

### Screen 1: 3-Mode Ingestion Landing Portal (`LandingIngestPortal.tsx`)
- **Hard Rule:** Always shown first on `localhost` before entering a repo. Must scroll cleanly on any viewport height.
- **Layout:** Centered, calm editorial canvas (`max-w-[780px] mx-auto py-14 px-6`) on `--bg-canvas` with a subtle `24px` architectural dot-grid (`opacity: 0.35`, no glowing blobs).
- **Header:** Minimal Nous wordmark + 1-line value proposition (*"Living architecture intelligence for engineers and AI coding agents"*) + Theme Toggle (top-right).
- **Single Unified Ingest Card** (`--bg-surface`, `1px solid --border-default`, `rounded-lg`):
  - **Segmented 3-Mode Tab Bar** at the top of the card: `GitHub URL` | `Local Path` | `Upload File / ZIP`.
  - **Active Mode Body:** Clean single input + clear inline hint + primary Amber CTA button (`Analyze Repository`).
  - **Progress State:** Inline deterministic step indicator (`Cloning → Parsing ASTs → Building Inverted Index → Ready`) inside the card.
- **Footer Strip:** 3 concise capability callouts in a quiet 3-column row below the card (`Custom mmap + HNSW Retrieval` · `Token-Budgeted Context Compiler` · `Native MCP Server`).

### Screen 2: Pulse — Executive Intelligence Home (Replaces `RepositoryDashboard.tsx`)
- **Goal:** Answer *"What is the state of this codebase right now?"* in 5 seconds.
- **Layout (`max-w-[1360px] mx-auto p-6 space-y-6`):**
  1. **Compact Header Row:** Repo name, mono path, detected framework chips, `Live Watch` pill toggle, and 2 primary actions: `Open Graph` (secondary) + `Compile Context` (primary Amber).
  2. **4-Column KPI Strip** (`MetricCard` primitives, crisp `1px` border, `tabular-nums`):
     - `Files & Symbols` (count + language breakdown)
     - `Ship Verdict` (`PASS / WARN / BLOCK` + Grade `A–F` from Analysts)
     - `Repository Memories` (count + quick `Auto-Mine` link)
     - `Index Status` (`Live docs` + `Semantic HNSW Ready / Build`)
  3. **2-Column Actionable Bento (65% / 35%):**
     - **Left Column:**
       - **Priority Findings Card:** Top 5 blockers/high findings from Analysts with severity badge, clickable file path (jumps straight to **Graph** focused on that node!), and `View All →`.
       - **Quick Context Compiler Widget:** Compact inline task input + `Compile Pack →` that opens the **Context** workspace pre-filled and running.
     - **Right Column:**
       - **Hotspot Files (Git Churn):** Top 5 high-churn files with subtle horizontal bar indicator; clicking opens the file in **Graph** + Inspector.
       - **Recent Memories:** Latest 4 architectural/bug decisions with type badge and `Open Vault →`.

### Screen 3: Graph — Interactive Architecture Canvas + Docked Panels
- **Layout:** Full-height (`h-full flex overflow-hidden`) with zero page scroll.
- **Top Floating Canvas Toolbar (compact, single row):**
  - Left: 5-lens segmented control (`Files` | `Frontend` | `Backend` | `Modules` | `Symbols`).
  - Center: Inline filter input + language/cycle filter chips.
  - Right: Layout direction toggle, Fit View, Toggle Bottom Drawer (`Ripple` / `Archaeology` / `Sequence`).
- **Center:** `@xyflow/react` canvas on `--bg-canvas` with crisp, high-contrast node cards (`--bg-surface`, `1px` border, subtle left color bar by layer/language — works cleanly in both Dark and Light themes!).
- **Right Docked Inspector (`360px` width, collapsible):** Shows selected node metadata, callers/callees (clickable to jump!), `Simulate Ripple`, `Why This Exists (Archaeology)`, and PrismJS `CodePreview` on `--bg-inset`.
- **Bottom Collapsible Drawer (`260px` height, optional):** Hosts `RippleSimulator`, `ImpactSimulator`, or `Archaeology` right beneath the graph so users can see affected nodes highlight on the canvas in real time.

### Screen 4: Unified Nous Ultimate Workspaces
- **Context Compiler (`Context`):** Left `340px` sticky control panel (Task, 6 Profile pills, Token Budget slider `1k–24k`, Fusion selector, Focus Files, Primary CTA) + Right fluid results pane (4-metric compression strip, `Breakdown` vs `Markdown` tabs, `Copy Agent Pack` button).
- **Memory Vault (`Memory`):** 3-column master-detail (`200px` category rail with counts + Auto-Mine | `340px` searchable memory list | fluid right detail & inline editor — no nested popups!).
- **Analysts Hub (`Analysts`):** Top sub-tab bar (`5-Analyst Hub` | `Security & Taint` | `Tech Debt & Clones` | `Dead Code & Tests` | `Executive Audit`). Main view has scope bar + `Run Audit` CTA, compact Verdict banner, 5 clickable specialist scorecards, and a clean findings table where clicking any file path opens **Graph** focused on that file.
- **Agents / MCP (`Agents`):** Clean 2-tab workspace (`Connect Client` with 4 client cards + copyable CLI/JSON | `Live Tool Playground` with left tool list + right JSON editor & formatted response).

### Screen 5: Global `Ctrl+K` Command Palette (`SearchModal.tsx`)
- Native `<dialog>` centered near top (`mt-[10vh]`, `max-w-[760px]`, `rounded-lg`).
- Single prominent input at top with instant mode pills: `Hybrid Search` | `Code DSL` | `Ask Agent (Q&A)` | `Jump to View`.
- Clean keyboard navigation (`↑`/`↓`, `Enter`, `Esc`) that never hijacks focused buttons.
- Clicking any search result or Agentic Q&A citation closes the palette, switches to **Graph**, selects the matching node, and opens the **Docked Right Inspector**.

---

## 6. Shared UI Primitives to Build First

Create `frontend/src/components/ui/` with these small, theme-token-driven primitives:
1. `AppShell.tsx` — TopBar (`48px`) + Collapsible Sidebar (`216px` / `56px`) + Main Workspace slot + Right Architect AI Drawer slot.
2. `PageHeader.tsx` — Standardized workspace header (title, subtitle, optional sub-tabs, right action slot).
3. `MetricCard.tsx` — Compact KPI card (`label`, `value` in `font-mono tabular-nums`, `delta/hint`, optional click action).
4. `StatusBadge.tsx` — Consistent semantic pill (`pass`, `warn`, `block`, `info`, `neutral`) using CSS variables.
5. `DialogShell.tsx` — Replaces `UltimateModal.tsx` and all legacy `fixed inset-0` wrappers using native `<dialog>` with theme tokens and proper `Escape`/backdrop handling.
6. `EmptyState.tsx` & `ErrorBanner.tsx` — Clean, non-sloppy empty/error states with retry CTA.
7. `useTheme.ts` — Hook managing `dark` (default) / `light` on `<html data-theme>` + `localStorage`.

---

## 7. Phased Implementation Plan for Antigravity

1. **Phase A — Theme Tokens & Primitives:** Update `frontend/src/index.css` with Dark/Light CSS variables + typography; build `useTheme.ts` and `components/ui/*` primitives.
2. **Phase B — App Shell & Landing Portal:** Refactor `LandingIngestPortal.tsx` (clean 3-mode card, scrollable) and build `AppShell.tsx` (TopBar + collapsible 6-workspace Sidebar + Architect AI right drawer), removing the 38 boolean modal states from `App.tsx` in favor of a single `activeWorkspace` + `activeSubTab` + `activeModal` (`'search' | 'ingest' | 'export' | null`) state model.
3. **Phase C — Core Workspaces:** Build **Pulse** (replacing the 1,250-line `RepositoryDashboard.tsx`), upgrade **Graph** with docked Right Inspector + Bottom Drawer, and promote **Context**, **Memory**, **Analysts**, and **Agents (MCP)** from modals into full-page workspaces.
4. **Phase D — Secondary Tools & Polish:** Mount remaining secondary tools cleanly inside `Analysts`, `Drift & Rules`, `History`, `Data & APIs`, and `PR & Docs` sub-tabs; verify both **Dark Theme** and **Light Theme** across all screens; run `tsc -b && vite build`.
