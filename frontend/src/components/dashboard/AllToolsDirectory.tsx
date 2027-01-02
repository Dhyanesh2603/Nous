import React, { useState } from 'react';
import {
  Search,
  FileCode,
  Layers,
  Boxes,
  Package,
  Network,
  Sparkles,
  Activity,
  Zap,
  GitBranch,
  ShieldCheck,
  TrendingUp,
  Building2,
  ShieldAlert,
  GitCompare,
  Compass,
  Flame,
  History,
  Play,
  Clock,
  FileCheck2,
  Scale,
  Trash2,
  Files,
  Wrench,
  TestTube2,
  HeartPulse,
  Database,
  Workflow,
  Globe,
  GitPullRequest,
  BookOpen,
} from 'lucide-react';
import type { DeepToolId } from '../ui/AppShell';

interface AllToolsDirectoryProps {
  onOpenTool: (tool: DeepToolId) => void;
}

type CategoryKey =
  | 'all'
  | 'graph'
  | 'ai'
  | 'drift'
  | 'history'
  | 'quality'
  | 'security_data'
  | 'pr_docs';

interface ToolCardItem {
  id: DeepToolId;
  category: Exclude<CategoryKey, 'all'>;
  name: string;
  desc: string;
  tag: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}

const CATEGORY_COLORS: Record<CategoryKey, { color: string; soft: string }> = {
  all: { color: 'var(--sig-graph)', soft: 'var(--sig-graph-soft)' },
  graph: { color: 'var(--sig-graph)', soft: 'var(--sig-graph-soft)' },
  ai: { color: 'var(--sig-ai)', soft: 'var(--sig-ai-soft)' },
  drift: { color: 'var(--sig-graph)', soft: 'var(--sig-graph-soft)' },
  history: { color: 'var(--sig-context)', soft: 'var(--sig-context-soft)' },
  quality: { color: 'var(--sig-memory)', soft: 'var(--sig-memory-soft)' },
  security_data: { color: 'var(--sig-security)', soft: 'var(--sig-security-soft)' },
  pr_docs: { color: 'var(--sig-data)', soft: 'var(--sig-data-soft)' },
};

const CATEGORIES: Array<{ id: CategoryKey; label: string }> = [
  { id: 'all', label: 'All Tools' },
  { id: 'graph', label: 'Graph Lenses' },
  { id: 'ai', label: 'AI & Simulation' },
  { id: 'drift', label: 'Drift & Rules' },
  { id: 'history', label: 'Archaeology & History' },
  { id: 'quality', label: 'Quality & Debt' },
  { id: 'security_data', label: 'Security & Data' },
  { id: 'pr_docs', label: 'PR & Docs' },
];

const TOOLS_CATALOG: ToolCardItem[] = [
  // Graph Lenses
  { id: 'graph_file', category: 'graph', name: 'Overall File Graph', desc: 'Full repository dependency graph with blast radius & cycles.', tag: 'Canvas', icon: FileCode },
  { id: 'graph_frontend', category: 'graph', name: 'Frontend Lens', desc: 'Isolates React/UI components, views, hooks, and layouts.', tag: 'Lens', icon: Layers },
  { id: 'graph_backend', category: 'graph', name: 'Backend Lens', desc: 'Isolates API routes, controllers, services, and repositories.', tag: 'Lens', icon: Boxes },
  { id: 'graph_module', category: 'graph', name: 'Module Clusters', desc: 'Coarse-grained module topology with coupling & instability.', tag: 'Modules', icon: Package },
  { id: 'graph_symbol', category: 'graph', name: 'Symbol Call Graph', desc: 'Fine-grained functions, classes, and call invocation chains.', tag: 'Calls', icon: Network },

  // AI & Simulation
  { id: 'architect_ai', category: 'ai', name: 'Architect AI', desc: 'Graph-RAG architectural assistant with offline fallback.', tag: 'Ctrl+J', icon: Sparkles },
  { id: 'ripple', category: 'ai', name: 'Ripple Effect Simulator', desc: 'Multi-level failure cascade radar and contract breakages.', tag: 'Cascade', icon: Activity },
  { id: 'impact', category: 'ai', name: 'Change Impact & Blast Radius', desc: 'Predict downstream impact before changing files or symbols.', tag: 'Impact', icon: Zap },
  { id: 'sequence', category: 'ai', name: 'Dynamic Sequence Diagrams', desc: 'Step-by-step UML sequence diagrams for call chains.', tag: 'UML', icon: GitBranch },

  // Drift & Rules
  { id: 'drift', category: 'drift', name: 'Clean Arch & Drift Timeline', desc: '4-tier Clean Architecture blueprint and git coupling drift.', tag: 'Clean Arch', icon: ShieldCheck },
  { id: 'arch_style', category: 'drift', name: 'Architecture Style Classifier', desc: 'Detects layered, hexagonal, modular monolith, or microservice styles.', tag: 'Style', icon: Building2 },
  { id: 'rules', category: 'drift', name: 'Architecture Invariant Rules', desc: 'Define and verify custom boundary & import rules.', tag: 'Linter', icon: ShieldAlert },
  { id: 'compare', category: 'drift', name: 'Branch Diff Compare', desc: 'Structural side-by-side comparison across git branches/commits.', tag: 'Diff', icon: GitCompare },

  // Archaeology & History
  { id: 'archaeology', category: 'history', name: 'Code Archaeology & Debt Flags', desc: '"Why does this code exist?" origin commits and #HACK/#TODO flags.', tag: 'Forensics', icon: Compass },
  { id: 'analytics', category: 'history', name: 'Git Churn & Hotspots', desc: 'High-velocity files correlated with architectural complexity.', tag: 'Churn', icon: Flame },
  { id: 'history', category: 'history', name: 'Repository Time Machine', desc: 'Step backward through Git commits to inspect historical graphs.', tag: 'Time Travel', icon: History },
  { id: 'playback', category: 'history', name: 'Execution Path Playback', desc: 'Interactive step-by-step playback of function call trees.', tag: 'Playback', icon: Play },
  { id: 'timeline', category: 'history', name: 'Commit Timeline Replay', desc: 'Chronological replay of repository milestones and file growth.', tag: 'Timeline', icon: Clock },

  // Quality & Debt
  { id: 'executive_report', category: 'quality', name: 'Executive Audit Report', desc: 'Comprehensive A-F scorecard across maintainability & modularity.', tag: 'Scorecard', icon: FileCheck2 },
  { id: 'tech_debt', category: 'quality', name: '8D Tech Debt Matrix', desc: 'Breaks down technical debt across complexity, coupling & churn.', tag: 'Debt', icon: Scale },
  { id: 'dead_code', category: 'quality', name: 'Dead Code Sweeper', desc: 'Finds unreferenced functions, orphaned classes & dead exports.', tag: 'Cleanup', icon: Trash2 },
  { id: 'clones', category: 'quality', name: 'AST Code Clone Detector', desc: 'Finds exact and near-miss duplicated logic across files.', tag: 'Clones', icon: Files },
  { id: 'refactoring', category: 'quality', name: 'AI Refactoring Advisor', desc: 'Detects God classes, feature envy & extraction opportunities.', tag: 'Refactor', icon: Wrench },
  { id: 'test_advisor', category: 'quality', name: 'Intelligent Test Advisor', desc: 'Highlights high-risk untested symbols and test scenarios.', tag: 'Tests', icon: TestTube2 },
  { id: 'module_health', category: 'quality', name: 'Module Cohesion & Health', desc: 'Stability, abstractness, and distance from main sequence.', tag: 'Health', icon: HeartPulse },

  // Security & Data
  { id: 'security', category: 'security_data', name: 'SAST Security Scanner', desc: 'Detects hardcoded secrets, injections & OWASP vulnerabilities.', tag: 'SAST', icon: ShieldAlert },
  { id: 'data_flow', category: 'security_data', name: 'Data Flow & Taint Analyzer', desc: 'Traces untrusted input through calls down to sensitive sinks.', tag: 'Taint', icon: Zap },
  { id: 'data', category: 'security_data', name: 'Database Schema & ERD', desc: 'Interactive entity-relationship diagrams, keys & SQL/Prisma.', tag: 'ERD', icon: Database },
  { id: 'api_flow', category: 'security_data', name: 'API Flow Pipeline', desc: 'End-to-end trace from HTTP endpoints to services & DB.', tag: 'Routes', icon: Workflow },
  { id: 'api_mapper', category: 'security_data', name: 'API Contract Mapper', desc: 'Maps REST routes, HTTP methods & external API clients.', tag: 'Contracts', icon: Globe },
  { id: 'dependencies', category: 'security_data', name: 'Cross-Module Dependencies', desc: 'Coupling matrices, import hierarchies & third-party packages.', tag: 'Deps', icon: Files },
  { id: 'knowledge_graph', category: 'security_data', name: 'Unified Knowledge Graph', desc: 'Unifies ASTs, Git authors, docs & tables into one graph.', tag: 'Graph', icon: Network },
  { id: 'framework', category: 'security_data', name: 'Framework & Runtime Overview', desc: 'Detected ecosystem frameworks, runtimes & build tooling.', tag: 'Stack', icon: Package },

  // PR & Docs
  { id: 'pr_docs', category: 'pr_docs', name: 'PR Review Composer', desc: 'Blast radius, caller regressions & ready-to-paste PR Markdown.', tag: 'PR', icon: GitPullRequest },
  { id: 'code_review', category: 'pr_docs', name: 'Automated Code Review', desc: 'Checks antipatterns, security standards & modularity rules.', tag: 'Review', icon: FileCheck2 },
  { id: 'migration', category: 'pr_docs', name: 'Migration Planner', desc: 'Step-by-step roadmaps for framework & architecture upgrades.', tag: 'Migrate', icon: TrendingUp },
  { id: 'docs', category: 'pr_docs', name: 'Auto-Generated Docs', desc: 'Generate architecture docs, API specs & onboarding guides.', tag: 'Docs', icon: BookOpen },
  { id: 'platform_docs', category: 'pr_docs', name: 'Platform Manual', desc: 'Complete user guide and architecture manual for Nous.', tag: 'Manual', icon: BookOpen },
];

export const AllToolsDirectory: React.FC<AllToolsDirectoryProps> = ({ onOpenTool }) => {
  const [activeCategory, setActiveCategory] = useState<CategoryKey>('all');
  const [search, setSearch] = useState('');

  const visibleTools = TOOLS_CATALOG.filter((t) => {
    const matchCat = activeCategory === 'all' || t.category === activeCategory;
    if (!matchCat) return false;
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      t.name.toLowerCase().includes(q) ||
      t.desc.toLowerCase().includes(q) ||
      t.tag.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex-1 min-w-0 min-h-0 overflow-y-auto nous-dot-grid">
      <div className="max-w-[1380px] mx-auto px-5 sm:px-6 pt-6 pb-28 space-y-6">
        {/* Clean Asymmetrical Header (No ALL CAPS eyebrow kicker) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-end">
          <div className="lg:col-span-6 space-y-1">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
              All Nous Tools &amp; Lenses
            </h1>
            <p style={{ color: 'var(--text-secondary)' }} className="text-[13px]">
              {TOOLS_CATALOG.length} specialized analyzers, graph lenses, simulators, and audit tools.
            </p>
          </div>

          <div className="lg:col-span-6 flex items-center lg:justify-end">
            <div className="relative w-full max-w-md">
              <Search
                className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--sig-graph)' }}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter tools (ripple, drift, security, clones, erd)..."
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
                className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border text-[13px] focus:border-[var(--border-strong)]"
              />
            </div>
          </div>
        </div>

        {/* Connected Category Tab Bar */}
        <div
          role="tablist"
          aria-label="Tool categories"
          style={{ borderColor: 'var(--border-subtle)' }}
          className="flex flex-wrap gap-2 pb-1 border-b"
        >
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            const palette = CATEGORY_COLORS[cat.id];
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveCategory(cat.id)}
                style={{
                  backgroundColor: active ? palette.soft : 'transparent',
                  borderColor: active ? palette.color : 'transparent',
                  color: active ? palette.color : 'var(--text-secondary)',
                }}
                className="px-3.5 py-2 rounded-lg border text-[13px] font-semibold transition-colors cursor-pointer hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
              >
                {cat.label}
              </button>
            );
          })}
        </div>

        {/* Multi-Chromatic Domain Directory Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {visibleTools.map((tool) => {
            const Icon = tool.icon;
            const palette = CATEGORY_COLORS[tool.category];
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => onOpenTool(tool.id)}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-default)',
                  borderLeftColor: palette.color,
                }}
                className="p-4 rounded-xl border border-l-3 text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer flex items-start gap-3.5"
              >
                <div
                  style={{
                    backgroundColor: palette.soft,
                    color: palette.color,
                  }}
                  className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold truncate">{tool.name}</span>
                    <span
                      style={{ color: palette.color }}
                      className="text-[11px] font-mono font-medium shrink-0"
                    >
                      {tool.tag}
                    </span>
                  </div>
                  <p
                    style={{ color: 'var(--text-secondary)' }}
                    className="text-[13px] leading-snug line-clamp-2"
                  >
                    {tool.desc}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
