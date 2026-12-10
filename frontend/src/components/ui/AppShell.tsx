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
  | 'pr_docs'
  | 'security';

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
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'pulse', label: 'Overview', icon: Activity },
  { id: 'graph', label: 'Graph', icon: Network },
  { id: 'context', label: 'Context', icon: Layers },
  { id: 'memory', label: 'Memory', icon: Bookmark },
  { id: 'analysts', label: 'Analysts', icon: ShieldCheck },
  { id: 'agents', label: 'MCP', icon: Plug },
];

const DEEP_TOOL_MENU: Array<{
  id: DeepToolId;
  label: string;
  desc: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'ripple', label: 'Ripple Simulator', desc: 'Predict cascading breakage across callers', icon: Activity },
  { id: 'drift', label: 'Architecture Drift', desc: '4-tier Clean Arch & coupling checks', icon: ShieldCheck },
  { id: 'security', label: 'Security SAST', desc: 'Scan secrets, injections & taint sinks', icon: ShieldAlert },
  { id: 'data', label: 'Database & ERD', desc: 'Inspect tables, relations & schemas', icon: Database },
  { id: 'history', label: 'Time Machine', desc: 'Travel through git commit topology', icon: Clock },
  { id: 'pr_docs', label: 'PR Impact Review', desc: 'Blast radius & automated PR summary', icon: GitPullRequest },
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
      {/* Slim Translucent Top Telemetry Ribbon (52px) */}
      <header
        style={{
          backgroundColor: 'var(--bg-shell)',
          borderColor: 'var(--border-subtle)',
        }}
        className="h-[52px] border-b px-4 flex items-center justify-between gap-3 shrink-0 z-30"
      >
        {/* Left: Brand + Active Repo Pill */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onSelectWorkspace('pulse')}
            className="flex items-center gap-2 rounded-md px-1.5 py-1 hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer shrink-0"
          >
            <span
              style={{
                background: 'linear-gradient(135deg, #38bdf8 0%, #2563eb 100%)',
                color: '#020617',
              }}
              className="w-6 h-6 rounded-md flex items-center justify-center font-mono text-xs font-extrabold"
            >
              N
            </span>
            <span className="text-sm font-semibold tracking-tight">Nous</span>
          </button>

          <button
            type="button"
            onClick={onOpenSwitchRepo}
            title={`Switch repository (${repoPath || 'none'})`}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-mono truncate max-w-[230px] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <FolderGit2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="truncate">{repoName}</span>
            <ChevronDown className="w-3 h-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
          </button>
        </div>

        {/* Center: Inviting Global Search & Ask Bar */}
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
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-muted)',
            }}
            className="px-2 py-0.5 rounded-full border text-[10px] font-mono shrink-0"
          >
            Ctrl K
          </kbd>
        </button>

        {/* Right: Tools Popover + Live Watch + Architect AI + Export + Theme */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Tools Popover (Replaces bloated sidebar deep-tools list) */}
          <div className="relative" ref={toolsMenuRef}>
            <button
              type="button"
              onClick={() => setToolsOpen((v) => !v)}
              style={{
                backgroundColor: toolsOpen ? 'var(--accent-primary-soft)' : 'var(--bg-surface)',
                borderColor: toolsOpen ? 'var(--accent-primary)' : 'var(--border-subtle)',
                color: toolsOpen ? 'var(--accent-primary)' : 'var(--text-primary)',
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium hover:border-[var(--border-strong)] transition-colors cursor-pointer"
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
                  boxShadow: '0 20px 50px rgba(0, 0, 0, 0.45)',
                }}
                className="absolute right-0 mt-2 w-80 rounded-xl border p-2 z-50 space-y-1"
              >
                <div
                  style={{ color: 'var(--text-muted)' }}
                  className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider"
                >
                  Deep Intelligence Tools
                </div>
                {DEEP_TOOL_MENU.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setToolsOpen(false);
                        onOpenDeepTool(item.id);
                      }}
                      className="w-full flex items-start gap-3 p-2.5 rounded-lg text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                    >
                      <div
                        style={{
                          backgroundColor: 'var(--accent-primary-soft)',
                          color: 'var(--accent-primary)',
                        }}
                        className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">{item.label}</div>
                        <div
                          style={{ color: 'var(--text-secondary)' }}
                          className="text-[11px] leading-snug"
                        >
                          {item.desc}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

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
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-mono transition-colors cursor-pointer hover:text-[var(--text-primary)]"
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
              borderColor: 'color-mix(in srgb, var(--accent-primary) 40%, transparent)',
              color: 'var(--accent-primary)',
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold transition-colors cursor-pointer"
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

      {/* Full-Width Spatial Workspace Canvas (Zero Left Sidebar Bloat!) */}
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
            boxShadow: '0 14px 40px rgba(0, 0, 0, 0.42)',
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
                onClick={() => onSelectWorkspace(item.id)}
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'transparent',
                  color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  borderColor: active
                    ? 'color-mix(in srgb, var(--accent-primary) 42%, transparent)'
                    : 'transparent',
                }}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full border text-xs font-medium whitespace-nowrap transition-all cursor-pointer hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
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
