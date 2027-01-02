import React, { useEffect, useRef, useState } from 'react';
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
  Ellipsis,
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
  color: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}> = [
  { id: 'pulse', label: 'Overview', color: 'var(--domain-blue)', icon: Activity },
  { id: 'graph', label: 'Graph', color: 'var(--domain-blue)', icon: Network },
  { id: 'context', label: 'Context', color: 'var(--domain-amber)', icon: Layers },
  { id: 'memory', label: 'Memory', color: 'var(--domain-emerald)', icon: Bookmark },
  { id: 'analysts', label: 'Analysts', color: 'var(--domain-violet)', icon: ShieldCheck },
  { id: 'agents', label: 'MCP', color: 'var(--domain-sky)', icon: Plug },
  { id: 'tools', label: 'All Tools', color: 'var(--domain-rose)', icon: Grid },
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
  const [moreOpen, setMoreOpen] = useState(false);
  const moreMenu = useRef<HTMLDivElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!moreMenu.current?.contains(event.target as Node)) setMoreOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMoreOpen(false);
        moreButton.current?.focus();
      }
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [moreOpen]);

  const renderTab = (tab: (typeof WORKSPACE_TABS)[number], overflow = false) => {
    const Icon = tab.icon;
    const active = activeWorkspace === tab.id;
    return (
      <button
        key={tab.id}
        type="button"
        onClick={() => {
          setMoreOpen(false);
          if (overflow) moreButton.current?.focus();
          onSelectWorkspace(tab.id);
        }}
        aria-current={active ? 'page' : undefined}
        className={(overflow
          ? 'flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm hover:bg-[var(--bg-surface-hover)]'
          : 'inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap border-b-2 px-1 text-xs font-medium sm:px-3 sm:text-sm') +
          (active ? ' text-[var(--text-primary)]' : ' text-[var(--text-secondary)]')}
        style={overflow ? undefined : { borderBottomColor: active ? tab.color : 'transparent' }}
      >
        <Icon className="size-4 shrink-0" style={{ color: active ? tab.color : 'var(--text-muted)' }} />
        {tab.label}
      </button>
    );
  };

  const repoName = repoPath
    ? repoPath.split(/[/\\]/).filter(Boolean).pop() || 'Repository'
    : 'No Repository';

  return (
    <div
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
      className="h-[100dvh] w-full flex flex-col overflow-hidden"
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
        <div className="flex h-14 items-center justify-between gap-2 px-2 sm:gap-3 sm:px-6">
          {/* Left: Brand / Repo Breadcrumb */}
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              aria-label="Nous home"
              onClick={() => onSelectWorkspace('pulse')}
              className="flex items-center gap-2 rounded-md py-1 pr-1 hover:opacity-85 transition-opacity cursor-pointer shrink-0"
            >
              <span
                style={{
                  backgroundColor: 'var(--domain-blue)',
                  color: '#ffffff',
                }}
                className="w-6 h-6 rounded-md flex items-center justify-center font-mono text-xs font-bold"
              >
                N
              </span>
              <span className="hidden text-sm font-semibold tracking-tight sm:inline">Nous</span>
            </button>

            <span style={{ color: 'var(--border-strong)' }} className="text-sm select-none">
              /
            </span>

            <button
              type="button"
              aria-label={'Switch repository, current repository ' + repoName}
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
              aria-label="Search code and tools"
              aria-keyshortcuts="Control+K Meta+K"
              onClick={onOpenCommandPalette}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-secondary)',
              }}
              className="flex min-h-9 items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-md border text-xs hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline">Search code and tools</span>
              <kbd
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
                className="hidden lg:inline px-1.5 py-0.5 rounded border text-[10px] font-mono"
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
                aria-pressed={isWatching}
                className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {isWatching ? <Radio className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{isWatching ? 'Live' : 'Watch'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenArchitectAI}
              aria-label="Architect AI"
              aria-keyshortcuts="Control+J Meta+J"
              title="Architect AI (Ctrl+J)"
              style={{
                backgroundColor: 'var(--domain-violet-soft)',
                borderColor: 'var(--domain-violet)',
                color: 'var(--domain-violet)',
              }}
              className="inline-flex min-h-9 items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md border text-sm font-medium hover:brightness-110 active:scale-[0.98] transition-[filter,transform] cursor-pointer"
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
              className="grid size-9 place-items-center rounded-md border hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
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
              className="grid size-9 place-items-center rounded-md border hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        <nav aria-label="Workspace navigation" className="hidden items-center gap-1 px-6 md:flex">
          {WORKSPACE_TABS.map((tab) => renderTab(tab))}
        </nav>

        <nav aria-label="Workspace navigation" className="relative grid grid-cols-4 gap-1 px-2 md:hidden">
          {WORKSPACE_TABS.slice(0, 3).map((tab) => renderTab(tab))}
          <div ref={moreMenu} onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setMoreOpen(false);
          }}>
            <button
              ref={moreButton}
              type="button"
              aria-expanded={moreOpen}
              aria-controls={moreOpen ? 'more-workspaces' : undefined}
              onClick={() => setMoreOpen((previous) => !previous)}
              className="flex min-h-11 w-full items-center justify-center gap-1 border-b-2 px-1 text-xs font-medium"
              style={{ borderColor: WORKSPACE_TABS.slice(3).some((tab) => tab.id === activeWorkspace)
                ? 'var(--accent-primary)' : 'transparent' }}
            >
              <Ellipsis className="size-4" /> More
            </button>
            {moreOpen && (
              <div
                id="more-workspaces"
                className="absolute inset-x-2 top-full z-40 mt-1 max-h-[60dvh] overflow-y-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-1 shadow-lg"
              >
                {WORKSPACE_TABS.slice(3).map((tab) => renderTab(tab, true))}
                {onToggleWatch && (
                  <button
                    type="button"
                    aria-pressed={isWatching}
                    onClick={onToggleWatch}
                    className="flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm hover:bg-[var(--bg-surface-hover)]"
                  >
                    {isWatching ? <Radio className="size-4" /> : <Eye className="size-4" />} Watch files
                  </button>
                )}
              </div>
            )}
          </div>
        </nav>
      </header>

      {/* Full-Width Unobstructed Workspace Canvas */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
        {children}
      </main>
    </div>
  );
};
