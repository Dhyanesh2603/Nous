import React from 'react';
import {
  Activity,
  Network,
  Layers,
  Bookmark,
  ShieldCheck,
  Plug,
  Search,
  Sun,
  Moon,
  Download,
  Sparkles,
  Radio,
  Eye,
  Grid,
  ChevronDown,
} from 'lucide-react';
import type { NousTheme } from '../../hooks/useTheme';

export type WorkspaceId =
  | 'pulse'
  | 'graph'
  | 'context'
  | 'memory'
  | 'analysts'
  | 'agents'
  | 'tools';

export type DeepToolId =
  | 'graph_file'
  | 'graph_frontend'
  | 'graph_backend'
  | 'graph_module'
  | 'graph_symbol'
  | 'architect_ai'
  | 'ripple'
  | 'impact'
  | 'sequence'
  | 'drift'
  | 'arch_style'
  | 'rules'
  | 'compare'
  | 'archaeology'
  | 'analytics'
  | 'history'
  | 'playback'
  | 'timeline'
  | 'executive_report'
  | 'tech_debt'
  | 'dead_code'
  | 'clones'
  | 'refactoring'
  | 'test_advisor'
  | 'module_health'
  | 'security'
  | 'data_flow'
  | 'data'
  | 'api_flow'
  | 'api_mapper'
  | 'dependencies'
  | 'knowledge_graph'
  | 'framework'
  | 'pr_docs'
  | 'code_review'
  | 'migration'
  | 'docs'
  | 'platform_docs';

interface AppShellProps {
  repoPath?: string;
  activeWorkspace: WorkspaceId;
  onSelectWorkspace: (ws: WorkspaceId) => void;
  onOpenDeepTool: (tool: DeepToolId) => void;
  onOpenCommandPalette: () => void;
  onOpenSwitchRepo: () => void;
  onOpenExport: () => void;
  onOpenArchitectAI: () => void;
  isWatching?: boolean;
  onToggleWatch?: () => void;
  theme: NousTheme;
  onToggleTheme: () => void;
  children: React.ReactNode;
}

const WORKSPACE_TABS: Array<{
  id: WorkspaceId;
  label: string;
  count?: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pulse', label: 'Overview', icon: Activity },
  { id: 'graph', label: 'Graph', icon: Network },
  { id: 'context', label: 'Context', icon: Layers },
  { id: 'memory', label: 'Memory', icon: Bookmark },
  { id: 'analysts', label: 'Analysts', icon: ShieldCheck },
  { id: 'agents', label: 'MCP', icon: Plug },
  { id: 'tools', label: 'Tools', count: '38', icon: Grid },
];

export const AppShell: React.FC<AppShellProps> = ({
  repoPath,
  activeWorkspace,
  onSelectWorkspace,
  onOpenCommandPalette,
  onOpenSwitchRepo,
  onOpenExport,
  onOpenArchitectAI,
  isWatching = false,
  onToggleWatch,
  theme,
  onToggleTheme,
  children,
}) => {
  const repoName = repoPath
    ? repoPath.split(/[/\\]/).filter(Boolean).pop() || 'Repository'
    : 'No Repository';

  return (
    <div
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
      className="h-[100dvh] w-screen flex flex-col overflow-hidden"
    >
      {/* Vercel / GitHub-style Dual-Row Header (No sidebar, no floating dock) */}
      <header
        style={{
          backgroundColor: 'var(--bg-shell)',
          borderColor: 'var(--border-subtle)',
        }}
        className="border-b shrink-0 z-30"
      >
        {/* Row 1: Brand / Repo Breadcrumb + Compact Utilities */}
        <div className="h-[52px] px-4 sm:px-6 flex items-center justify-between gap-3">
          {/* Left: Brand / Repo Breadcrumb */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => onSelectWorkspace('pulse')}
              className="flex items-center gap-2 rounded-md py-1 pr-1 hover:opacity-85 transition-opacity cursor-pointer shrink-0"
            >
              <span
                style={{
                  backgroundColor: 'var(--text-primary)',
                  color: 'var(--text-inverse)',
                }}
                className="w-6 h-6 rounded-md flex items-center justify-center font-mono text-xs font-bold"
              >
                N
              </span>
              <span className="text-sm font-semibold tracking-tight">Nous</span>
            </button>

            <span style={{ color: 'var(--border-strong)' }} className="text-sm select-none">
              /
            </span>

            <button
              type="button"
              onClick={onOpenSwitchRepo}
              title={`Switch repository (${repoPath || 'none'})`}
              style={{ color: 'var(--text-primary)' }}
              className="flex items-center gap-1.5 px-2 py-1 rounded-md text-sm font-medium hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer min-w-0 max-w-[200px] sm:max-w-[280px]"
            >
              <span className="truncate font-mono text-[13px]">{repoName}</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            </button>
          </div>

          {/* Right: Search Trigger + Live Watch + Architect AI + Export + Theme */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenCommandPalette}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-secondary)',
              }}
              className="flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-md border text-xs hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden md:inline">Search or DSL...</span>
              <kbd
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
                className="hidden md:inline px-1.5 py-0.5 rounded border text-[10px] font-mono"
              >
                ⌘K
              </kbd>
            </button>

            {onToggleWatch && (
              <button
                type="button"
                onClick={onToggleWatch}
                title="Toggle Live Filesystem Watch"
                style={{
                  backgroundColor: isWatching ? 'var(--status-pass-bg)' : 'var(--bg-surface)',
                  borderColor: isWatching ? 'var(--status-pass)' : 'var(--border-default)',
                  color: isWatching ? 'var(--status-pass)' : 'var(--text-secondary)',
                }}
                className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {isWatching ? <Radio className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{isWatching ? 'Live' : 'Watch'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenArchitectAI}
              title="Architect AI (Ctrl+J)"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md border text-xs font-medium hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span className="hidden sm:inline">Architect AI</span>
            </button>

            <button
              type="button"
              onClick={onOpenExport}
              title="Export Graph & Report"
              aria-label="Export Graph and Report"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-secondary)',
              }}
              className="p-1.5 rounded-md border hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
              aria-label={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-secondary)',
              }}
              className="p-1.5 rounded-md border hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Row 2: Inline Workspace Tabs */}
        <nav
          aria-label="Workspace navigation"
          className="px-4 sm:px-6 flex items-center gap-1 overflow-x-auto no-scrollbar"
        >
          {WORKSPACE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeWorkspace === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectWorkspace(tab.id)}
                style={{
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  borderBottomColor: active ? 'var(--accent-primary)' : 'transparent',
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 border-b-2 text-[13px] font-medium whitespace-nowrap hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
                {tab.count && (
                  <span
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-muted)',
                    }}
                    className="ml-0.5 px-1.5 py-0.5 rounded text-[11px] font-mono tabular-nums"
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </header>

      {/* Full-Width Unobstructed Workspace Canvas */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
        {children}
      </main>
    </div>
  );
};
