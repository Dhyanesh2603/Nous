import { useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowDownUp, ArrowLeftRight, Search } from 'lucide-react';
import type { GraphNode, GraphSummary, ViewMode } from '../../types';
import { TOOLS_BY_ID } from '../../toolsCatalog';

interface FilterBarProps {
  summary?: GraphSummary;
  layoutDirection: 'TB' | 'LR';
  onToggleLayoutDirection: () => void;
  isBlastRadiusActive: boolean;
  onResetBlastRadius: () => void;
  currentViewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  files: GraphNode[];
  onFocusFile: (path: string) => void;
}

export function FilterBar({
  summary, layoutDirection, onToggleLayoutDirection, isBlastRadiusActive, onResetBlastRadius,
  currentViewMode, onViewModeChange, files, onFocusFile,
}: FilterBarProps) {
  const [query, setQuery] = useState('');
  const paths = useMemo(() => [...new Set(files.flatMap(({ data }) =>
    data.files ?? (data.relativePath ? [data.relativePath] : []),
  ))].sort(), [files]);
  const normalizedQuery = query.trim().toLowerCase();
  const matches = useMemo(() => normalizedQuery
    ? paths.filter((path) => path.toLowerCase().includes(normalizedQuery)).slice(0, 20)
    : [], [paths, normalizedQuery]);

  function goToFile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const match = matches.find((path) => path.toLowerCase() === normalizedQuery) ??
      (matches.length === 1 ? matches[0] : undefined);
    if (!match) return;
    setQuery('');
    onFocusFile(match);
  }

  return (
    <div className="z-10 flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-shell)] px-2 py-2 sm:px-3">
      <select id="graph-lens" aria-label="Graph lens" value={currentViewMode}
        onChange={(event) => { setQuery(''); onViewModeChange(event.target.value as ViewMode); }}
        className="nous-input min-w-0 max-w-full"
      >
        <option value="module">{TOOLS_BY_ID.graph_module.name}</option>
        <option value="file">{TOOLS_BY_ID.graph_file.name}</option>
        <option value="frontend">{TOOLS_BY_ID.graph_frontend.name}</option>
        <option value="backend">{TOOLS_BY_ID.graph_backend.name}</option>
        <option value="symbol">{TOOLS_BY_ID.graph_symbol.name}</option>
        <option value="combined">Files and symbols</option>
      </select>
      <form onSubmit={goToFile} className="flex min-w-0 flex-1 items-center gap-1 sm:max-w-sm">
        <input type="search" aria-label="Find a file in the graph" placeholder="Find a file"
          list="graph-file-options" value={query} onChange={(event) => setQuery(event.target.value)}
          className="nous-input min-w-0 flex-1"
        />
        <datalist id="graph-file-options">
          {matches.map((path) => <option key={path} value={path} />)}
        </datalist>
        <button type="submit" aria-label="Open matching file" disabled={matches.length !== 1 && !matches.some((path) => path.toLowerCase() === normalizedQuery)}
          className="nous-button px-2">
          <Search className="size-4" />
        </button>
      </form>
      <button type="button" className="nous-button px-2" aria-label="Toggle layout direction"
        title={layoutDirection === 'TB' ? 'Current layout: vertical' : 'Current layout: horizontal'}
        onClick={onToggleLayoutDirection}
      >
        {layoutDirection === 'TB' ? <ArrowDownUp className="size-4" /> : <ArrowLeftRight className="size-4" />}
      </button>
      {summary && (
        <span className="ml-auto hidden text-xs text-[var(--text-secondary)] xl:inline">
          {summary.total_files} files · {summary.total_dependencies} dependencies · {summary.circular_cycles_count} cycles
        </span>
      )}
      {isBlastRadiusActive && <button type="button" onClick={onResetBlastRadius} className="nous-button">Clear blast radius</button>}
    </div>
  );
}
