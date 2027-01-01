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
  FolderGit2,
  Download,
  Sparkles,
  Clock,
  Database,
  GitPullRequest,
  Radio,
  Eye,
  Grid,
  ChevronDown,
  ShieldAlert,
  Compass,
  ArrowRight,
  ArrowLeft,
  Trash2,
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
  canGoBack?: boolean;
  onGoBack?: () => void;
  isWatching?: boolean;
  onToggleWatch?: () => void;
  theme: NousTheme;
  onToggleTheme: () => void;
  children: React.ReactNode;
}

const DOCK_ITEMS: Array<{
  id: WorkspaceId;
  label: string;
  shortcut: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pulse', label: 'Overview', shortcut: 'Alt+1', icon: Activity },
  { id: 'graph', label: 'Graph', shortcut: 'Alt+2', icon: Network },
  { id: 'context', label: 'Context', shortcut: 'Alt+3', icon: Layers },
  { id: 'memory', label: 'Memory', shortcut: 'Alt+4', icon: Bookmark },
  { id: 'analysts', label: 'Analysts', shortcut: 'Alt+5', icon: ShieldCheck },
  { id: 'agents', label: 'MCP', shortcut: 'Alt+6', icon: Plug },
  { id: 'tools', label: 'All Tools', shortcut: 'Alt+7', icon: Grid },
];

const QUICK_POPOVER_TOOLS: Array<{
  id: DeepToolId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}> = [
  { id: 'ripple', label: 'Ripple Simulator', desc: 'Cascading failure & contract radar', icon: Activity },
  { id: 'drift', label: 'Clean Arch & Drift', desc: '4-tier boundaries & git coupling', icon: ShieldCheck },
  { id: 'archaeology', label: 'Code Archaeology', desc: 'Origin commits & #HACK/#TODO flags', icon: Compass },
  { id: 'security', label: 'Security SAST', desc: 'Secrets, injections & taint sinks', icon: ShieldAlert },
  { id: 'data', label: 'Database & ERD', desc: 'Tables, foreign keys & schemas', icon: Database },
  { id: 'dead_code', label: 'Dead Code & Clones', desc: 'Unreferenced symbols & cleanup', icon: Trash2 },
  { id: 'history', label: 'Time Machine', desc: 'Step backward through git topology', icon: Clock },
  { id: 'pr_docs', label: 'PR Impact Review', desc: 'Blast radius & PR review Markdown', icon: GitPullRequest },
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
  canGoBack = false,
  onGoBack,
  isWatching = false,
  onToggleWatch,
  theme,
  onToggleTheme,
  children,
}) => {
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement>(null);

  const repoName = repoPath
    ? repoPath.split(/[/\\]/).filter(Boolean).pop() || 'Repository'
    : 'No Repository';

  useEffect(() => {
    if (!toolsOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolsOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [toolsOpen]);

  return (
    <div
      style={{
        backgroundColor: 'var(--bg-canvas)',
        color: 'var(--text-primary)',
      }}
      className="h-screen w-screen flex flex-col overflow-hidden relative"
    >
      {/* Slim High-Contrast Top Telemetry Ribbon (52px) */}
      <header
        style={{
          backgroundColor: 'var(--bg-shell)',
          borderColor: 'var(--border-subtle)',
        }}
        className="h-[52px] border-b px-4 flex items-center justify-between gap-3 shrink-0 z-30"
      >
        {/* Left: Brand + Back + Active Repo Pill */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => onSelectWorkspace('pulse')}
            className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer shrink-0"
          >
            <span
              style={{
                background: 'var(--cta-bg)',
                color: 'var(--cta-text)',
              }}
              className="w-6 h-6 rounded-md flex items-center justify-center font-mono text-xs font-extrabold"
            >
              N
            </span>
            <span className="text-sm font-bold tracking-tight">Nous</span>
          </button>

          {onGoBack && (
            <button
              type="button"
              onClick={onGoBack}
              disabled={!canGoBack}
              title="Back to previous workspace (Alt+Left)"
              aria-label="Back to previous workspace"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: canGoBack ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
              className="p-1.5 rounded-md border transition-colors hover:border-[var(--border-strong)] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSwitchRepo}
            title={`Switch repository (${repoPath || 'none'})`}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-mono font-medium truncate max-w-[230px] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <FolderGit2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="truncate">{repoName}</span>
            <ChevronDown className="w-3 h-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        {/* Center: Global Search & Ask Bar */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          style={{
            backgroundColor: 'var(--bg-inset)',
            borderColor: 'var(--border-default)',
            color: 'var(--text-secondary)',
          }}
          className="hidden md:flex items-center justify-between gap-4 w-full max-w-lg px-3.5 py-1.5 rounded-full border text-xs hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="truncate">Search code, run DSL, or ask Nous anything...</span>
          </span>
          <kbd
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
            className="px-2 py-0.5 rounded-full border text-[10px] font-mono shrink-0"
          >
            Ctrl K
          </kbd>
        </button>

        {/* Right: Tools Mega-Menu + Live Watch + Architect AI + Export + Theme */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative" ref={toolsMenuRef}>
            <button
              type="button"
              onClick={() => setToolsOpen((v) => !v)}
              aria-expanded={toolsOpen}
              aria-haspopup="menu"
              style={{
                background: toolsOpen ? 'var(--cta-bg)' : 'var(--bg-surface)',
                borderColor: toolsOpen ? 'var(--accent-primary)' : 'var(--border-default)',
                color: toolsOpen ? 'var(--cta-text)' : 'var(--text-primary)',
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <Grid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tools</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {toolsOpen && (
              <div
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-default)',
                  boxShadow: '0 24px 56px rgba(0, 0, 0, 0.6)',
                }}
                className="absolute right-0 mt-2 w-[480px] max-w-[92vw] rounded-xl border p-3 z-50 space-y-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  <span
                    style={{ color: 'var(--accent-primary)' }}
                    className="text-[11px] font-mono font-semibold uppercase tracking-wider"
                  >
                    Quick Intelligence Tools
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setToolsOpen(false);
                      onSelectWorkspace('tools');
                    }}
                    style={{ color: 'var(--text-primary)' }}
                    className="inline-flex items-center gap-1 text-xs font-semibold hover:text-[var(--accent-primary)] cursor-pointer"
                  >
                    Browse all 38 tools <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {QUICK_POPOVER_TOOLS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setToolsOpen(false);
                          onOpenDeepTool(item.id);
                        }}
                        style={{
                          backgroundColor: 'var(--bg-inset)',
                          borderColor: 'var(--border-subtle)',
                        }}
                        className="flex items-start gap-2.5 p-2.5 rounded-lg border text-left hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                      >
                        <Icon
                          className="w-4 h-4 shrink-0 mt-0.5"
                          style={{ color: 'var(--accent-primary)' }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold">{item.label}</div>
                          <div
                            style={{ color: 'var(--text-secondary)' }}
                            className="text-[11px] leading-snug line-clamp-1"
                          >
                            {item.desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {onToggleWatch && (
            <button
              type="button"
              onClick={onToggleWatch}
              title="Toggle Live Filesystem Watch"
              style={{
                backgroundColor: isWatching ? 'var(--accent-live-soft)' : 'var(--bg-surface)',
                borderColor: isWatching ? 'var(--accent-live)' : 'var(--border-subtle)',
                color: isWatching ? 'var(--accent-live)' : 'var(--text-secondary)',
              }}
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-mono font-medium transition-colors cursor-pointer hover:text-[var(--text-primary)]"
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
              background: 'var(--cta-bg)',
              color: 'var(--cta-text)',
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-opacity hover:opacity-95 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Architect AI</span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            title="Export Graph & Report"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            className="p-1.5 rounded-md border hover:border-[var(--border-strong)] transition-colors cursor-pointer"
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
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            className="p-1.5 rounded-md border hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Full-Width Workspace Slot */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
        {children}
      </main>

      {/* Floating Bottom Spatial Pill Dock */}
      <nav
        aria-label="Workspace Dock"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 pointer-events-none max-w-[95vw]"
      >
        <div
          style={{
            backgroundColor: 'var(--bg-dock)',
            borderColor: 'var(--border-default)',
            backdropFilter: 'blur(16px)',
            boxShadow: '0 14px 42px rgba(0, 0, 0, 0.55)',
          }}
          className="pointer-events-auto flex items-center gap-1 p-1.5 rounded-full border overflow-x-auto"
        >
          {DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeWorkspace === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? 'page' : undefined}
                title={`${item.label} (${item.shortcut})`}
                onClick={() => onSelectWorkspace(item.id)}
                style={{
                  background: active ? 'var(--cta-bg)' : 'transparent',
                  color: active ? 'var(--cta-text)' : 'var(--text-secondary)',
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
