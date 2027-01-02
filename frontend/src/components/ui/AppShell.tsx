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
  isWatching?: boolean;
  onToggleWatch?: () => void;
  theme: NousTheme;
  onToggleTheme: () => void;
  children: React.ReactNode;
}

const DOCK_ITEMS: Array<{
  id: WorkspaceId;
  label: string;
  color: string;
  soft: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}> = [
  { id: 'pulse', label: 'Overview', color: 'var(--sig-graph)', soft: 'var(--sig-graph-soft)', icon: Activity },
  { id: 'graph', label: 'Graph', color: 'var(--sig-graph)', soft: 'var(--sig-graph-soft)', icon: Network },
  { id: 'context', label: 'Context', color: 'var(--sig-context)', soft: 'var(--sig-context-soft)', icon: Layers },
  { id: 'memory', label: 'Memory', color: 'var(--sig-memory)', soft: 'var(--sig-memory-soft)', icon: Bookmark },
  { id: 'analysts', label: 'Analysts', color: 'var(--sig-ai)', soft: 'var(--sig-ai-soft)', icon: ShieldCheck },
  { id: 'agents', label: 'MCP', color: 'var(--sig-data)', soft: 'var(--sig-data-soft)', icon: Plug },
  { id: 'tools', label: 'All Tools', color: 'var(--sig-security)', soft: 'var(--sig-security-soft)', icon: Grid },
];

const QUICK_POPOVER_TOOLS: Array<{
  id: DeepToolId;
  label: string;
  desc: string;
  color: string;
  soft: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}> = [
  { id: 'ripple', label: 'Ripple Simulator', desc: 'Cascading failure & contract radar', color: 'var(--sig-security)', soft: 'var(--sig-security-soft)', icon: Activity },
  { id: 'drift', label: 'Clean Arch & Drift', desc: '4-tier boundaries & git coupling', color: 'var(--sig-graph)', soft: 'var(--sig-graph-soft)', icon: ShieldCheck },
  { id: 'archaeology', label: 'Code Archaeology', desc: 'Origin commits & #HACK/#TODO flags', color: 'var(--sig-context)', soft: 'var(--sig-context-soft)', icon: Compass },
  { id: 'security', label: 'Security SAST', desc: 'Secrets, injections & taint sinks', color: 'var(--sig-security)', soft: 'var(--sig-security-soft)', icon: ShieldAlert },
  { id: 'data', label: 'Database & ERD', desc: 'Tables, foreign keys & schemas', color: 'var(--sig-data)', soft: 'var(--sig-data-soft)', icon: Database },
  { id: 'dead_code', label: 'Dead Code & Clones', desc: 'Unreferenced symbols & cleanup', color: 'var(--sig-memory)', soft: 'var(--sig-memory-soft)', icon: Trash2 },
  { id: 'history', label: 'Time Machine', desc: 'Step backward through git topology', color: 'var(--sig-ai)', soft: 'var(--sig-ai-soft)', icon: Clock },
  { id: 'pr_docs', label: 'PR Impact Review', desc: 'Blast radius & PR review Markdown', color: 'var(--sig-context)', soft: 'var(--sig-context-soft)', icon: GitPullRequest },
];

const NousEmblem: React.FC = () => (
  <svg width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
    <rect
      x="1"
      y="1"
      width="30"
      height="30"
      rx="8"
      fill="var(--bg-surface)"
      stroke="var(--border-default)"
      strokeWidth="1.5"
    />
    <path
      d="M9.5 22V10L22.5 22V10"
      stroke="var(--text-primary)"
      strokeWidth="2.3"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="9.5" cy="10" r="2.75" fill="var(--sig-graph)" />
    <circle cx="22.5" cy="10" r="2.75" fill="var(--sig-ai)" />
    <circle cx="9.5" cy="22" r="2.75" fill="var(--sig-memory)" />
    <circle cx="22.5" cy="22" r="2.75" fill="var(--sig-context)" />
  </svg>
);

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
      className="h-[100dvh] w-screen flex flex-col overflow-hidden relative"
    >
      {/* Slim Top Command Ribbon (54px) */}
      <header
        style={{
          backgroundColor: 'var(--bg-shell)',
          borderColor: 'var(--border-subtle)',
        }}
        className="h-[54px] border-b px-4 flex items-center justify-between gap-3 shrink-0 z-30"
      >
        {/* Left: Brand + Active Repo Switcher */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onSelectWorkspace('pulse')}
            className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer shrink-0"
          >
            <NousEmblem />
            <span className="text-[15px] font-bold tracking-tight">Nous</span>
          </button>

          <button
            type="button"
            onClick={onOpenSwitchRepo}
            title={`Switch repository (${repoPath || 'none'})`}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-mono font-medium truncate max-w-[230px] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <FolderGit2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sig-memory)' }} />
            <span className="truncate">{repoName}</span>
            <ChevronDown className="w-3 h-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        {/* Center: Global Search & DSL Command Bar */}
        <button
          type="button"
          onClick={onOpenCommandPalette}
          style={{
            backgroundColor: 'var(--bg-inset)',
            borderColor: 'var(--border-default)',
            color: 'var(--text-secondary)',
          }}
          className="hidden md:flex items-center justify-between gap-4 w-full max-w-lg px-3.5 py-1.5 rounded-lg border text-[13px] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <span className="flex items-center gap-2 truncate">
            <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--sig-graph)' }} />
            <span className="truncate">Search code, run DSL, or ask Nous anything...</span>
          </span>
          <kbd
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
            className="px-2 py-0.5 rounded border text-[11px] font-mono shrink-0"
          >
            Ctrl K
          </kbd>
        </button>

        {/* Right: Tools Popover + Live Watch + Architect AI + Export + Theme */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative" ref={toolsMenuRef}>
            <button
              type="button"
              onClick={() => setToolsOpen((v) => !v)}
              style={{
                backgroundColor: toolsOpen ? 'var(--sig-graph-soft)' : 'var(--bg-surface)',
                borderColor: toolsOpen ? 'var(--sig-graph)' : 'var(--border-default)',
                color: toolsOpen ? 'var(--sig-graph)' : 'var(--text-primary)',
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-semibold hover:border-[var(--border-strong)] transition-colors cursor-pointer"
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
                  boxShadow: '0 24px 56px rgba(0, 0, 0, 0.5)',
                }}
                className="absolute right-0 mt-2 w-[490px] max-w-[92vw] rounded-xl border p-3 z-50 space-y-2.5"
              >
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-semibold">Quick intelligence tools</span>
                  <button
                    type="button"
                    onClick={() => {
                      setToolsOpen(false);
                      onSelectWorkspace('tools');
                    }}
                    style={{ color: 'var(--sig-graph)' }}
                    className="inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer"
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
                        className="flex items-start gap-2.5 p-2.5 rounded-lg border text-left hover:border-[var(--border-default)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                      >
                        <span
                          style={{
                            backgroundColor: item.soft,
                            color: item.color,
                          }}
                          className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                        >
                          <Icon className="w-3.5 h-3.5" />
                        </span>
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
                backgroundColor: isWatching ? 'var(--sig-memory-soft)' : 'var(--bg-surface)',
                borderColor: isWatching ? 'var(--sig-memory)' : 'var(--border-subtle)',
                color: isWatching ? 'var(--sig-memory)' : 'var(--text-secondary)',
              }}
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-mono font-medium transition-colors cursor-pointer hover:text-[var(--text-primary)]"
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
              backgroundColor: 'var(--sig-ai-soft)',
              borderColor: 'var(--sig-ai)',
              color: 'var(--sig-ai)',
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[13px] font-semibold transition-colors hover:brightness-110 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Architect AI</span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            title="Export Graph & Report"
            aria-label="Export Graph and Report"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            className="p-2 rounded-lg border hover:border-[var(--border-strong)] transition-colors cursor-pointer"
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
              color: theme === 'dark' ? 'var(--sig-context)' : 'var(--sig-ai)',
            }}
            className="p-2 rounded-lg border hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>
        </div>
      </header>

      {/* Full-Width Workspace Slot */}
      <main className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden relative">
        {children}
      </main>

      {/* Floating Bottom Spatial Pill Dock with Domain Signal Color-Coding */}
      <nav
        aria-label="Workspace Dock"
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 pointer-events-none max-w-[95vw]"
      >
        <div
          style={{
            backgroundColor: 'var(--bg-dock)',
            borderColor: 'var(--border-default)',
            backdropFilter: 'blur(14px)',
            boxShadow: '0 14px 42px rgba(0, 0, 0, 0.48)',
          }}
          className="pointer-events-auto flex items-center gap-1 p-1.5 rounded-full border overflow-x-auto no-scrollbar"
        >
          {DOCK_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeWorkspace === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectWorkspace(item.id)}
                style={{
                  backgroundColor: active ? item.soft : 'transparent',
                  borderColor: active ? item.color : 'transparent',
                  color: active ? item.color : 'var(--text-secondary)',
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-[13px] font-semibold whitespace-nowrap transition-colors cursor-pointer hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
              >
                <Icon
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: active ? item.color : undefined }}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};
