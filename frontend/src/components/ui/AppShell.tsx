import { useEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import {
  Activity, Bookmark, ChevronDown, Download, Ellipsis, Eye, FolderGit2,
  Grid, Layers, Moon, Network, Plug, Radio, Search, ShieldCheck, Sparkles, Sun,
} from 'lucide-react';
import type { NousTheme } from '../../hooks/useTheme';
import { TOOLS_BY_ID } from '../../toolsCatalog';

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

const WORKSPACES: Array<{
  id: WorkspaceId;
  label: string;
  icon: ComponentType<{ className?: string }>;
}> = [
  { id: 'pulse', label: 'Overview', icon: Activity },
  { id: 'graph', label: 'Graph', icon: Network },
  { id: 'context', label: 'Context', icon: Layers },
  { id: 'memory', label: 'Memory', icon: Bookmark },
  { id: 'analysts', label: 'Analysts', icon: ShieldCheck },
  { id: 'agents', label: 'MCP', icon: Plug },
  { id: 'tools', label: 'All Tools', icon: Grid },
];

const QUICK_TOOLS: DeepToolId[] = ['ripple', 'drift', 'archaeology', 'pr_docs'];

const iconButton = 'min-h-9 min-w-9 shrink-0 items-center justify-center gap-2 rounded-md border border-[var(--border-subtle)] px-2 text-xs font-semibold hover:bg-[var(--bg-surface-hover)]';
const menuPanel = 'absolute z-40 max-h-[55dvh] overflow-y-auto rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] p-2 shadow-xl';
const menuButton = 'flex min-h-10 w-full items-center gap-2 rounded-md px-3 text-left text-sm hover:bg-[var(--bg-surface-hover)]';

export const AppShell = ({
  repoPath, activeWorkspace, onSelectWorkspace, onOpenDeepTool, onOpenCommandPalette,
  onOpenSwitchRepo, onOpenExport, onOpenArchitectAI, isWatching, onToggleWatch,
  theme, onToggleTheme, children,
}: AppShellProps) => {
  const [openMenu, setOpenMenu] = useState<'tools' | 'more' | null>(null);
  const toolsMenu = useRef<HTMLDivElement>(null);
  const moreMenu = useRef<HTMLDivElement>(null);
  const toolsButton = useRef<HTMLButtonElement>(null);
  const moreButton = useRef<HTMLButtonElement>(null);
  const repoName = repoPath?.split(/[/\\\\]/).filter(Boolean).pop() || 'Repository';

  useEffect(() => {
    if (!openMenu) return;
    const menu = openMenu === 'tools' ? toolsMenu : moreMenu;
    const trigger = openMenu === 'tools' ? toolsButton : moreButton;
    const outside = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) setOpenMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpenMenu(null);
      trigger.current?.focus();
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [openMenu]);

  const selectWorkspace = (id: WorkspaceId) => {
    setOpenMenu(null);
    onSelectWorkspace(id);
  };

  const renderDestination = (item: typeof WORKSPACES[number], inMenu = false) => {
    const { id, label, icon: Icon } = item;
    const active = activeWorkspace === id;
    return (
      <button
        key={id}
        type="button"
        aria-current={active ? 'page' : undefined}
        onClick={() => selectWorkspace(id)}
        className={(inMenu ? menuButton : 'flex min-h-11 lg:min-h-10 items-center justify-center gap-1 rounded-md px-1 text-xs font-semibold lg:justify-start lg:gap-2 lg:px-3 lg:text-sm') +
          (active ? ' bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]' : ' text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]')}
      >
        <Icon className="size-4 shrink-0" /> {label}
      </button>
    );
  };

  const watchButton = (className: string) => onToggleWatch && (
    <button
      type="button"
      aria-pressed={!!isWatching}
      onClick={onToggleWatch}
      className={className}
    >
      {isWatching ? <Radio className="size-4" /> : <Eye className="size-4" />}
      {isWatching ? 'Watching' : 'Watch files'}
    </button>
  );

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="relative z-30 flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-shell)] px-2 sm:gap-3 sm:px-4">
        <div className="flex min-w-0 items-center gap-1.5 sm:gap-3">
          <button
            type="button"
            aria-label="Nous home"
            onClick={() => selectWorkspace('pulse')}
            className="flex shrink-0 items-center gap-2 rounded-md p-1 text-sm font-bold"
          >
            <span className="flex size-6 items-center justify-center rounded-md bg-[var(--cta-bg)] text-xs text-[var(--cta-text)]">N</span>
            <span className="hidden sm:inline">Nous</span>
          </button>
          <button
            type="button"
            aria-label={'Switch repository, current repository ' + repoName}
            title={repoPath}
            onClick={onOpenSwitchRepo}
            className="flex min-h-9 min-w-9 max-w-56 items-center gap-1.5 rounded-md border border-[var(--border-subtle)] px-2 text-xs hover:bg-[var(--bg-surface-hover)]"
          >
            <FolderGit2 className="size-4 shrink-0 text-[var(--accent-primary)]" />
            <span className="min-w-0 truncate">{repoName}</span>
            <ChevronDown className="hidden size-3 shrink-0 sm:block" />
          </button>
        </div>

        <button
          type="button"
          aria-label="Search code and tools"
          aria-keyshortcuts="Control+K Meta+K"
          onClick={onOpenCommandPalette}
          className={iconButton + ' inline-flex md:min-w-0 md:w-full md:max-w-md md:justify-start md:px-3'}
        >
          <Search className="size-4 shrink-0 text-[var(--accent-primary)]" />
          <span className="hidden truncate md:inline">Search code and tools</span>
          <kbd className="ml-auto hidden shrink-0 text-[10px] text-[var(--text-muted)] md:block">Ctrl K</kbd>
        </button>

        <div className="flex shrink-0 items-center gap-1.5">
          <div ref={toolsMenu}>
            <button
              ref={toolsButton}
              type="button"
              aria-label="Tools"
              aria-expanded={openMenu === 'tools'}
              aria-controls={openMenu === 'tools' ? 'header-tools' : undefined}
              onClick={() => setOpenMenu(openMenu === 'tools' ? null : 'tools')}
              className={iconButton + ' inline-flex'}
            >
              <Grid className="size-4" /> <span className="hidden sm:inline">Tools</span>
            </button>
            {openMenu === 'tools' && (
              <div id="header-tools" className={menuPanel + ' inset-x-2 top-full mt-1 sm:left-auto sm:right-4 sm:w-72'}>
                {QUICK_TOOLS.map((id) => {
                  const tool = TOOLS_BY_ID[id];
                  const Icon = tool.icon;
                  return (
                    <button key={id} type="button" className={menuButton} onClick={() => {
                      setOpenMenu(null);
                      toolsButton.current?.focus();
                      onOpenDeepTool(id);
                    }}>
                      <Icon className="size-4 shrink-0 text-[var(--accent-primary)]" /> {tool.name}
                    </button>
                  );
                })}
                <button type="button" className={menuButton} onClick={() => selectWorkspace('tools')}>
                  <Grid className="size-4 shrink-0" /> All Tools
                </button>
              </div>
            )}
          </div>

          {watchButton(iconButton + ' hidden lg:inline-flex')}
          <button type="button" aria-label="Architect AI" aria-keyshortcuts="Control+J Meta+J" onClick={onOpenArchitectAI} className={iconButton + ' inline-flex'}>
            <Sparkles className="size-4 text-[var(--accent-primary)]" /> <span className="hidden lg:inline">Architect AI</span>
          </button>
          <button type="button" aria-label="Export graph and report" onClick={onOpenExport} className={iconButton + ' hidden lg:inline-flex'}>
            <Download className="size-4" />
          </button>
          <button
            type="button"
            aria-label={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
            onClick={onToggleTheme}
            className={iconButton + ' inline-flex'}
          >
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col lg:flex-row">
        <nav aria-label="Workspaces" className="hidden w-37 shrink-0 flex-col gap-1 border-r border-[var(--border-subtle)] bg-[var(--bg-shell)] p-2 lg:flex">
          {WORKSPACES.map((item) => renderDestination(item))}
        </nav>
        <main className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {children}
        </main>
        <nav aria-label="Workspaces" className="relative z-30 grid shrink-0 grid-cols-4 gap-1 border-t border-[var(--border-subtle)] bg-[var(--bg-shell)] px-2 pt-1 pb-[max(0.25rem,env(safe-area-inset-bottom))] lg:hidden">
          {WORKSPACES.slice(0, 3).map((item) => renderDestination(item))}
          <div ref={moreMenu}>
            <button
              ref={moreButton}
              type="button"
              aria-expanded={openMenu === 'more'}
              aria-controls={openMenu === 'more' ? 'more-workspaces' : undefined}
              onClick={() => setOpenMenu(openMenu === 'more' ? null : 'more')}
              className={'flex min-h-11 w-full items-center justify-center gap-1 rounded-md text-xs font-semibold ' +
                (WORKSPACES.slice(3).some((item) => item.id === activeWorkspace) ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]' : 'text-[var(--text-secondary)]')}
            >
              <Ellipsis className="size-4 shrink-0" /> More
            </button>
            {openMenu === 'more' && (
              <div id="more-workspaces" className={menuPanel + ' inset-x-2 bottom-full mb-1'}>
                {WORKSPACES.slice(3).map((item) => renderDestination(item, true))}
                {watchButton(menuButton)}
                <button type="button" className={menuButton} onClick={() => {
                  setOpenMenu(null);
                  moreButton.current?.focus();
                  onOpenExport();
                }}>
                  <Download className="size-4" /> Export graph and report
                </button>
              </div>
            )}
          </div>
        </nav>
      </div>
    </div>
  );
};
