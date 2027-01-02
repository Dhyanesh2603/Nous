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
  Radio,
  Eye,
  Grid,
  ChevronDown,
  Menu,
  X,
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

const NAV_ITEMS: Array<{
  id: WorkspaceId;
  label: string;
  badge?: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}> = [
  { id: 'pulse', label: 'Overview', icon: Activity },
  { id: 'graph', label: 'Architecture Graph', icon: Network },
  { id: 'context', label: 'Context Compiler', icon: Layers },
  { id: 'memory', label: 'Memory Vault', icon: Bookmark },
  { id: 'analysts', label: 'Analysts', icon: ShieldCheck },
  { id: 'agents', label: 'MCP Server', icon: Plug },
  { id: 'tools', label: 'All Tools', badge: '38', icon: Grid },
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
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const repoName = repoPath
    ? repoPath.split(/[/\\]/).filter(Boolean).pop() || 'Repository'
    : 'No Repository';

  const handleSelectNav = (ws: WorkspaceId) => {
    onSelectWorkspace(ws);
    setMobileNavOpen(false);
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Top Brand + Repo Switcher */}
      <div className="p-3.5 space-y-3">
        <div className="flex items-center justify-between px-1">
          <button
            type="button"
            onClick={() => handleSelectNav('pulse')}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <span
              style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--cta-text)' }}
              className="w-6 h-6 rounded-md flex items-center justify-center font-mono text-xs font-bold shrink-0"
            >
              N
            </span>
            <span className="text-[15px] font-semibold tracking-tight">Nous</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation"
            style={{ color: 'var(--text-muted)' }}
            className="lg:hidden p-1.5 rounded-md hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            onOpenSwitchRepo();
          }}
          title={`Switch repository (${repoPath || 'none'})`}
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border text-xs font-mono hover:border-[var(--border-default)] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 min-w-0">
            <FolderGit2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <span className="truncate">{repoName}</span>
          </span>
          <ChevronDown className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
        </button>

        {/* Command Search Trigger */}
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            onOpenCommandPalette();
          }}
          style={{
            backgroundColor: 'var(--bg-inset)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border text-xs hover:text-[var(--text-primary)] hover:border-[var(--border-default)] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Search or DSL...</span>
          </span>
          <kbd
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            className="px-1.5 py-0.5 rounded border text-[10px] font-mono shrink-0"
          >
            ⌘K
          </kbd>
        </button>
      </div>

      {/* Primary Workspace Navigation */}
      <nav aria-label="Primary workspace" className="flex-1 overflow-y-auto px-2.5 py-2 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeWorkspace === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectNav(item.id)}
              style={{
                backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
              }}
              className="w-full relative flex items-center justify-between gap-2.5 px-3 py-2 rounded-md text-[13px] font-medium hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer text-left"
            >
              {active && (
                <span
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                  className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r-full"
                />
              )}
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className="w-4 h-4 shrink-0"
                  style={{ color: active ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge && (
                <span style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono tabular-nums">
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom Studio Utilities */}
      <div
        style={{ borderColor: 'var(--border-subtle)' }}
        className="p-3 border-t space-y-1.5"
      >
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            onOpenArchitectAI();
          }}
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
            color: 'var(--text-primary)',
          }}
          className="w-full flex items-center justify-between px-3 py-2 rounded-md border text-[13px] font-medium hover:border-[var(--border-strong)] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>Architect AI</span>
          </span>
          <span style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono">
            Ctrl J
          </span>
        </button>

        {onToggleWatch && (
          <button
            type="button"
            onClick={onToggleWatch}
            style={{
              color: isWatching ? 'var(--status-pass)' : 'var(--text-secondary)',
            }}
            className="w-full flex items-center justify-between px-3 py-1.5 rounded-md text-xs font-medium hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {isWatching ? <Radio className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              <span>{isWatching ? 'Live watch active' : 'Watch filesystem'}</span>
            </span>
            <span
              style={{
                backgroundColor: isWatching ? 'var(--status-pass)' : 'var(--border-default)',
              }}
              className="w-2 h-2 rounded-full"
            />
          </button>
        )}

        <div className="grid grid-cols-2 gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => {
              setMobileNavOpen(false);
              onOpenExport();
            }}
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border text-xs font-medium hover:text-[var(--text-primary)] hover:border-[var(--border-default)] transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md border text-xs font-medium hover:text-[var(--text-primary)] hover:border-[var(--border-default)] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
      className="h-[100dvh] w-screen flex flex-col lg:flex-row overflow-hidden"
    >
      {/* Mobile Top Bar (< lg) */}
      <header
        style={{
          backgroundColor: 'var(--bg-shell)',
          borderColor: 'var(--border-subtle)',
        }}
        className="lg:hidden h-[52px] border-b px-3.5 flex items-center justify-between gap-2 shrink-0 z-30"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open navigation"
            style={{ color: 'var(--text-primary)' }}
            className="p-2 -ml-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span
            style={{ backgroundColor: 'var(--accent-primary)', color: 'var(--cta-text)' }}
            className="w-6 h-6 rounded-md flex items-center justify-center font-mono text-xs font-bold shrink-0"
          >
            N
          </span>
          <span className="text-sm font-semibold truncate">{repoName}</span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenCommandPalette}
            aria-label="Search codebase"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            className="p-2 rounded-md border hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
            className="p-2 rounded-md border hover:text-[var(--text-primary)] cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            style={{
              backgroundColor: 'var(--bg-shell)',
              borderColor: 'var(--border-default)',
            }}
            className="w-[264px] max-w-[82vw] h-full border-r shadow-2xl"
          >
            {renderSidebarContent()}
          </div>
          <div
            onClick={() => setMobileNavOpen(false)}
            style={{ backgroundColor: 'var(--backdrop-color)' }}
            className="flex-1"
          />
        </div>
      )}

      {/* Desktop Left Architectural Rail */}
      <aside
        style={{
          backgroundColor: 'var(--bg-shell)',
          borderColor: 'var(--border-subtle)',
        }}
        className="hidden lg:flex w-[232px] shrink-0 border-r flex-col"
      >
        {renderSidebarContent()}
      </aside>

      {/* Full-Height Unobstructed Main Workspace */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
        {children}
      </main>
    </div>
  );
};
