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
import { ShadcnButton } from './ShadcnPrimitives';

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
  color: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}> = [
  { id: 'pulse', label: 'Overview', color: 'var(--domain-blue)', icon: Activity },
  { id: 'graph', label: 'Graph', color: 'var(--domain-blue)', icon: Network },
  { id: 'context', label: 'Context', color: 'var(--domain-amber)', icon: Layers },
  { id: 'memory', label: 'Memory', color: 'var(--domain-emerald)', icon: Bookmark },
  { id: 'analysts', label: 'Analysts', color: 'var(--domain-violet)', icon: ShieldCheck },
  { id: 'agents', label: 'MCP', color: 'var(--domain-sky)', icon: Plug },
  { id: 'tools', label: 'Tools', count: '38', color: 'var(--domain-rose)', icon: Grid },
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
      {/* Clean Top Navbar + Domain-Colored Inline Tabs */}
      <header
        style={{
          backgroundColor: 'var(--bg-shell)',
          borderColor: 'var(--border-subtle)',
        }}
        className="border-b shrink-0 z-30"
      >
        {/* Row 1: Brand / Repo Breadcrumb + shadcn Action Buttons */}
        <div className="h-[54px] px-4 sm:px-6 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onSelectWorkspace('pulse')}
              className="flex items-center gap-2 rounded-md py-1 pr-0.5 hover:opacity-90 transition-opacity cursor-pointer shrink-0"
            >
              <span
                style={{ backgroundColor: 'var(--domain-blue)', color: '#ffffff' }}
                className="w-6 h-6 rounded-md flex items-center justify-center font-mono text-xs font-bold"
              >
                N
              </span>
              <span className="hidden sm:inline text-sm font-semibold tracking-tight">Nous</span>
            </button>

            <span style={{ color: 'var(--border-strong)' }} className="text-sm select-none shrink-0">
              /
            </span>

            <button
              type="button"
              onClick={onOpenSwitchRepo}
              title={`Switch repository (${repoPath || 'none'})`}
              style={{ color: 'var(--text-primary)' }}
              className="flex items-center gap-1 px-1.5 py-1 rounded-md text-sm font-medium hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer min-w-0 max-w-[160px] sm:max-w-[280px]"
            >
              <span className="truncate font-mono text-xs">{repoName}</span>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ShadcnButton variant="outline" size="sm" onClick={onOpenCommandPalette}>
              <Search className="w-3.5 h-3.5" style={{ color: 'var(--domain-blue)' }} />
              <span className="hidden md:inline">Search or DSL</span>
              <kbd
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
                className="hidden md:inline px-1.5 py-0.5 rounded border text-xs font-mono"
              >
                ⌘K
              </kbd>
            </ShadcnButton>

            {onToggleWatch && (
              <ShadcnButton
                variant={isWatching ? 'tinted' : 'outline'}
                size="sm"
                tintColor="var(--domain-emerald)"
                tintBg="var(--domain-emerald-soft)"
                onClick={onToggleWatch}
                title="Toggle Live Filesystem Watch"
                className="hidden lg:inline-flex"
              >
                {isWatching ? <Radio className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{isWatching ? 'Live' : 'Watch'}</span>
              </ShadcnButton>
            )}

            <ShadcnButton
              variant="tinted"
              size="sm"
              tintColor="var(--domain-violet)"
              tintBg="var(--domain-violet-soft)"
              onClick={onOpenArchitectAI}
              title="Architect AI (Ctrl+J)"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Architect AI</span>
            </ShadcnButton>

            <ShadcnButton
              variant="outline"
              size="icon"
              onClick={onOpenExport}
              title="Export Graph & Report"
              aria-label="Export Graph and Report"
              className="h-8 w-8"
            >
              <Download className="w-3.5 h-3.5" />
            </ShadcnButton>

            <ShadcnButton
              variant="outline"
              size="icon"
              onClick={onToggleTheme}
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
              aria-label={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
              className="h-8 w-8"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5" style={{ color: 'var(--domain-amber)' }} />
              ) : (
                <Moon className="w-3.5 h-3.5" style={{ color: 'var(--domain-violet)' }} />
              )}
            </ShadcnButton>
          </div>
        </div>

        {/* Row 2: Domain-Colored Inline Workspace Tabs */}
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
                  borderBottomColor: active ? tab.color : 'transparent',
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 border-b-2 text-sm font-medium whitespace-nowrap hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Icon
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: active ? tab.color : 'var(--text-muted)' }}
                />
                <span>{tab.label}</span>
                {tab.count && (
                  <span
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-muted)',
                    }}
                    className="ml-0.5 px-1.5 py-0.5 rounded text-xs font-mono tabular-nums"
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
