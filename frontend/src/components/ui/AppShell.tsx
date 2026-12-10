import React, { useState } from 'react';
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
  FolderGit2,
  Download,
  Sparkles,
  PanelLeftClose,
  PanelLeftOpen,
  Compass,
  Clock,
  Database,
  GitPullRequest,
  Radio,
  Eye,
} from 'lucide-react';
import type { NousTheme } from '../../hooks/useTheme';

export type WorkspaceId =
  | 'pulse'
  | 'graph'
  | 'context'
  | 'memory'
  | 'analysts'
  | 'agents';

export type DeepToolId =
  | 'drift'
  | 'ripple'
  | 'history'
  | 'data'
  | 'pr_docs';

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

const PRIMARY_NAV: Array<{
  id: WorkspaceId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pulse', label: 'Pulse', icon: Activity },
  { id: 'graph', label: 'Graph', icon: Network },
  { id: 'context', label: 'Context', icon: Layers },
  { id: 'memory', label: 'Memory', icon: Bookmark },
  { id: 'analysts', label: 'Analysts', icon: ShieldCheck },
  { id: 'agents', label: 'Agents (MCP)', icon: Plug },
];

const DEEP_TOOLS: Array<{
  id: DeepToolId;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'drift', label: 'Drift & Rules', icon: ShieldCheck },
  { id: 'ripple', label: 'Ripple & Impact', icon: Activity },
  { id: 'history', label: 'History & Forensics', icon: Clock },
  { id: 'data', label: 'Data & APIs', icon: Database },
  { id: 'pr_docs', label: 'PR & Docs', icon: GitPullRequest },
];

export const AppShell: React.FC<AppShellProps> = ({
  repoPath,
  activeWorkspace,
  onSelectWorkspace,
  onOpenDeepTool,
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
  const [collapsed, setCollapsed] = useState(false);

  const repoName = repoPath
    ? repoPath.split(/[/\\]/).filter(Boolean).pop() || 'Repository'
    : 'No Repository';

  return (
    <div
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
      className="h-screen w-screen flex flex-col overflow-hidden"
    >
      {/* Top Bar (48px) */}
      <header
        style={{
          backgroundColor: 'var(--bg-shell)',
          borderColor: 'var(--border-subtle)',
        }}
        className="h-12 border-b px-3 flex items-center justify-between gap-3 shrink-0"
      >
        {/* Left: Wordmark + Active Repo */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onSelectWorkspace('pulse')}
            className="flex items-center gap-2 px-1.5 py-1 rounded-md hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer shrink-0"
          >
            <span
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--text-inverse)',
              }}
              className="w-6 h-6 rounded flex items-center justify-center font-mono text-xs font-bold"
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
            title={repoPath || 'Switch Repository'}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-mono truncate max-w-[220px] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <FolderGit2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="truncate">{repoName}</span>
          </button>
        </div>

        {/* Center: Global Command Palette Trigger */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          style={{
            backgroundColor: 'var(--bg-inset)',
            borderColor: 'var(--border-default)',
            color: 'var(--text-secondary)',
          }}
          className="hidden md:flex items-center justify-between gap-4 w-full max-w-md px-3 py-1.5 rounded-md border text-xs hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Search code, run DSL, or ask Nous...</span>
          </span>
          <kbd
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
            className="px-1.5 py-0.5 rounded border text-[10px] font-mono shrink-0"
          >
            Ctrl K
          </kbd>
        </button>

        {/* Right: Live Watch + Architect AI + Theme + Export */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onToggleWatch && (
            <button
              type="button"
              onClick={onToggleWatch}
              title="Toggle Live Filesystem Watch"
              style={{
                backgroundColor: isWatching ? 'var(--accent-live-soft)' : 'transparent',
                borderColor: isWatching ? 'var(--accent-live)' : 'var(--border-subtle)',
                color: isWatching ? 'var(--accent-live)' : 'var(--text-secondary)',
              }}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[11px] font-mono transition-colors cursor-pointer hover:text-[var(--text-primary)]"
            >
              {isWatching ? <Radio className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              <span>{isWatching ? 'Live' : 'Watch'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenArchitectAI}
            title="Architect AI (Ctrl+J)"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              borderColor: 'color-mix(in srgb, var(--accent-primary) 35%, transparent)',
              color: 'var(--accent-primary)',
            }}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium transition-colors cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Architect AI</span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            title="Export Graph & Report"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            className="p-1.5 rounded-md border hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
            aria-label={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            className="p-1.5 rounded-md border hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Body: Left Sidebar + Main Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <aside
          style={{
            backgroundColor: 'var(--bg-shell)',
            borderColor: 'var(--border-subtle)',
          }}
          className={`${
            collapsed ? 'w-14' : 'w-52'
          } border-r flex flex-col justify-between py-3 shrink-0 transition-[width] duration-150`}
        >
          <div className="flex-1 min-h-0 overflow-y-auto px-2 space-y-5">
            {/* Primary 6 Workspaces */}
            <nav aria-label="Primary Workspaces" className="space-y-0.5">
              {!collapsed && (
                <div
                  style={{ color: 'var(--text-muted)' }}
                  className="px-2.5 pb-1.5 text-[10px] font-mono uppercase tracking-wider"
                >
                  Workbench
                </div>
              )}
              {PRIMARY_NAV.map((item) => {
                const Icon = item.icon;
                const active = activeWorkspace === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectWorkspace(item.id)}
                    title={collapsed ? item.label : undefined}
                    style={{
                      backgroundColor: active ? 'var(--accent-primary-soft)' : 'transparent',
                      color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                    className={`w-full flex items-center ${
                      collapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'
                    } py-2 rounded-md text-[13px] font-medium transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </button>
                );
              })}
            </nav>

            {/* Deep Tools */}
            <div
              style={{ borderColor: 'var(--border-subtle)' }}
              className="pt-4 border-t space-y-0.5"
            >
              {!collapsed && (
                <div
                  style={{ color: 'var(--text-muted)' }}
                  className="px-2.5 pb-1.5 text-[10px] font-mono uppercase tracking-wider flex items-center gap-1.5"
                >
                  <Compass className="w-3 h-3" />
                  Deep Tools
                </div>
              )}
              {DEEP_TOOLS.map((tool) => {
                const Icon = tool.icon;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => onOpenDeepTool(tool.id)}
                    title={collapsed ? tool.label : undefined}
                    style={{ color: 'var(--text-secondary)' }}
                    className={`w-full flex items-center ${
                      collapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5'
                    } py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    {!collapsed && <span className="truncate">{tool.label}</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Collapse Rail Button */}
          <div
            style={{ borderColor: 'var(--border-subtle)' }}
            className="px-2 pt-2 border-t"
          >
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              title={collapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
              style={{ color: 'var(--text-muted)' }}
              className={`w-full flex items-center ${
                collapsed ? 'justify-center' : 'gap-2 px-2.5'
              } py-1.5 rounded-md text-xs hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer`}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <>
                  <PanelLeftClose className="w-4 h-4" />
                  <span>Collapse</span>
                </>
              )}
            </button>
          </div>
        </aside>

        {/* Active Workspace Canvas */}
        <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
          {children}
        </main>
      </div>
    </div>
  );
};
