import type { ComponentType } from 'react';
import {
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
import type { DeepToolId } from './components/ui/AppShell';

export type CategoryKey =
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
  aliases: string;
  icon: ComponentType<{ className?: string; style?: React.CSSProperties }>;
}

export const TOOL_CATEGORIES: Array<{ id: CategoryKey; label: string }> = [
  { id: 'all', label: 'All categories' },
  { id: 'graph', label: 'Graph Lenses' },
  { id: 'ai', label: 'AI & Simulation' },
  { id: 'drift', label: 'Drift & Rules' },
  { id: 'history', label: 'Archaeology & History' },
  { id: 'quality', label: 'Quality & Debt' },
  { id: 'security_data', label: 'Security & Data' },
  { id: 'pr_docs', label: 'PR & Docs' },
];

export const TOOLS_CATALOG: ToolCardItem[] = [
  // Graph Lenses
  { id: 'graph_file', category: 'graph', name: 'File Dependencies', desc: 'Full repository dependency graph with blast radius & cycles.', aliases: 'canvas overall file graph', icon: FileCode },
  { id: 'graph_frontend', category: 'graph', name: 'Frontend Lens', desc: 'Isolates React/UI components, views, hooks, and layouts.', aliases: 'Lens', icon: Layers },
  { id: 'graph_backend', category: 'graph', name: 'Backend Lens', desc: 'Isolates API routes, controllers, services, and repositories.', aliases: 'Lens', icon: Boxes },
  { id: 'graph_module', category: 'graph', name: 'Module Clusters', desc: 'Coarse-grained module topology with coupling & instability.', aliases: 'Modules', icon: Package },
  { id: 'graph_symbol', category: 'graph', name: 'Symbol Call Graph', desc: 'Fine-grained functions, classes, and call invocation chains.', aliases: 'Calls', icon: Network },

  // AI & Simulation
  { id: 'architect_ai', category: 'ai', name: 'Architect AI', desc: 'Graph-RAG architectural assistant with offline fallback.', aliases: 'Ctrl+J', icon: Sparkles },
  { id: 'ripple', category: 'ai', name: 'Ripple Simulator', desc: 'Multi-level failure cascade radar and contract breakages.', aliases: 'cascade ripple effect', icon: Activity },
  { id: 'impact', category: 'ai', name: 'Change Impact & Blast Radius', desc: 'Predict downstream impact before changing files or symbols.', aliases: 'Impact', icon: Zap },
  { id: 'sequence', category: 'ai', name: 'Dynamic Sequence Diagrams', desc: 'Step-by-step UML sequence diagrams for call chains.', aliases: 'UML', icon: GitBranch },

  // Drift & Rules
  { id: 'drift', category: 'drift', name: 'Architecture Drift', desc: '4-tier Clean Architecture blueprint and git coupling drift.', aliases: 'clean architecture drift timeline', icon: ShieldCheck },
  { id: 'arch_style', category: 'drift', name: 'Architecture Style Classifier', desc: 'Detects layered, hexagonal, modular monolith, or microservice styles.', aliases: 'Style', icon: Building2 },
  { id: 'rules', category: 'drift', name: 'Architecture Invariant Rules', desc: 'Define and verify custom boundary & import rules.', aliases: 'Linter', icon: ShieldAlert },
  { id: 'compare', category: 'drift', name: 'Branch Diff Compare', desc: 'Structural side-by-side comparison across git branches/commits.', aliases: 'Diff', icon: GitCompare },

  // Archaeology & History
  { id: 'archaeology', category: 'history', name: 'Code Archaeology & Debt Flags', desc: '"Why does this code exist?" origin commits and #HACK/#TODO flags.', aliases: 'Forensics', icon: Compass },
  { id: 'analytics', category: 'history', name: 'Git Churn & Hotspots', desc: 'High-velocity files correlated with architectural complexity.', aliases: 'Churn', icon: Flame },
  { id: 'history', category: 'history', name: 'Repository Time Machine', desc: 'Step backward through Git commits to inspect historical graphs.', aliases: 'Time Travel', icon: History },
  { id: 'playback', category: 'history', name: 'Execution Path Playback', desc: 'Interactive step-by-step playback of function call trees.', aliases: 'Playback', icon: Play },
  { id: 'timeline', category: 'history', name: 'Commit Timeline Replay', desc: 'Chronological replay of repository milestones and file growth.', aliases: 'Timeline', icon: Clock },

  // Quality & Debt
  { id: 'executive_report', category: 'quality', name: 'Executive Audit Report', desc: 'Comprehensive A–F scorecard across maintainability & modularity.', aliases: 'Scorecard', icon: FileCheck2 },
  { id: 'tech_debt', category: 'quality', name: '8D Tech Debt Matrix', desc: 'Breaks down technical debt across complexity, coupling & churn.', aliases: 'Debt', icon: Scale },
  { id: 'dead_code', category: 'quality', name: 'Dead Code Sweeper', desc: 'Finds unreferenced functions, orphaned classes & dead exports.', aliases: 'Cleanup', icon: Trash2 },
  { id: 'clones', category: 'quality', name: 'AST Code Clone Detector', desc: 'Finds exact and near-miss duplicated logic across files.', aliases: 'Clones', icon: Files },
  { id: 'refactoring', category: 'quality', name: 'AI Refactoring Advisor', desc: 'Detects God classes, feature envy & extraction opportunities.', aliases: 'Refactor', icon: Wrench },
  { id: 'test_advisor', category: 'quality', name: 'Intelligent Test Advisor', desc: 'Highlights high-risk untested symbols and test scenarios.', aliases: 'Tests', icon: TestTube2 },
  { id: 'module_health', category: 'quality', name: 'Module Cohesion & Health', desc: 'Stability, abstractness, and distance from main sequence.', aliases: 'Health', icon: HeartPulse },

  // Security & Data
  { id: 'security', category: 'security_data', name: 'SAST Security Scanner', desc: 'Detects hardcoded secrets, injections & OWASP vulnerabilities.', aliases: 'SAST', icon: ShieldAlert },
  { id: 'data_flow', category: 'security_data', name: 'Data Flow & Taint Analyzer', desc: 'Traces untrusted input through calls down to sensitive sinks.', aliases: 'Taint', icon: Zap },
  { id: 'data', category: 'security_data', name: 'Database Schema & ERD', desc: 'Interactive entity-relationship diagrams, keys & SQL/Prisma.', aliases: 'ERD', icon: Database },
  { id: 'api_flow', category: 'security_data', name: 'API Flow Pipeline', desc: 'End-to-end trace from HTTP endpoints to services & DB.', aliases: 'Routes', icon: Workflow },
  { id: 'api_mapper', category: 'security_data', name: 'API Contract Mapper', desc: 'Maps REST routes, HTTP methods & external API clients.', aliases: 'Contracts', icon: Globe },
  { id: 'dependencies', category: 'security_data', name: 'Cross-Module Dependencies', desc: 'Coupling matrices, import hierarchies & third-party packages.', aliases: 'Deps', icon: Files },
  { id: 'knowledge_graph', category: 'security_data', name: 'Unified Knowledge Graph', desc: 'Unifies ASTs, Git authors, docs & tables into one graph.', aliases: 'Graph', icon: Network },
  { id: 'framework', category: 'security_data', name: 'Framework & Runtime Overview', desc: 'Detected ecosystem frameworks, runtimes & build tooling.', aliases: 'Stack', icon: Package },

  // PR & Docs
  { id: 'pr_docs', category: 'pr_docs', name: 'PR Review Composer', desc: 'Blast radius, caller regressions & ready-to-paste PR Markdown.', aliases: 'PR impact pull request', icon: GitPullRequest },
  { id: 'code_review', category: 'pr_docs', name: 'Automated Code Review', desc: 'Checks antipatterns, security standards & modularity rules.', aliases: 'Review', icon: FileCheck2 },
  { id: 'migration', category: 'pr_docs', name: 'Migration Planner', desc: 'Step-by-step roadmaps for framework & architecture upgrades.', aliases: 'Migrate', icon: TrendingUp },
  { id: 'docs', category: 'pr_docs', name: 'Auto-Generated Docs', desc: 'Generate architecture docs, API specs & onboarding guides.', aliases: 'Docs', icon: BookOpen },
  { id: 'platform_docs', category: 'pr_docs', name: 'Platform Manual', desc: 'Complete user guide and architecture manual for Nous.', aliases: 'Manual', icon: BookOpen },
];

export const TOOLS_BY_ID = Object.fromEntries(
  TOOLS_CATALOG.map((tool) => [tool.id, tool]),
) as Record<DeepToolId, ToolCardItem>;

export function matchesTool(tool: ToolCardItem, query: string) {
  return [tool.name, tool.desc, tool.aliases].some((text) => text.toLowerCase().includes(query));
}
