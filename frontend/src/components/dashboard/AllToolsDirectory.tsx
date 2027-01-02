import { useState } from 'react';
import { Search } from 'lucide-react';
import { TOOL_CATEGORIES, TOOLS_CATALOG, matchesTool } from '../../toolsCatalog';
import type { CategoryKey } from '../../toolsCatalog';
import type { DeepToolId } from '../ui/AppShell';
import { PageHeader } from '../ui/PageHeader';

export function AllToolsDirectory({ onOpenTool }: { onOpenTool: (tool: DeepToolId) => void }) {
  const [category, setCategory] = useState<CategoryKey>('all');
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const groups = TOOL_CATEGORIES.filter((group) => group.id !== 'all' && (category === 'all' || group.id === category))
    .map((group) => ({
      ...group,
      tools: TOOLS_CATALOG.filter((tool) => tool.category === group.id && matchesTool(tool, query)),
    }))
    .filter((group) => group.tools.length > 0);

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <PageHeader title="All Tools" />
      <div className="min-h-0 overflow-y-auto">
        <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
          <div className="flex flex-wrap gap-2">
            <label className="relative min-w-48 flex-1 sm:max-w-sm">
              <Search aria-hidden="true" className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="search"
                aria-label="Filter tools"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Filter tools"
                className="nous-input w-full pl-9"
              />
            </label>
            <select
              aria-label="Tool category"
              value={category}
              onChange={(event) => setCategory(event.target.value as CategoryKey)}
              className="nous-input max-w-full"
            >
              {TOOL_CATEGORIES.map((group) => <option key={group.id} value={group.id}>{group.label}</option>)}
            </select>
          </div>
          {groups.length === 0 && (
            <p role="status" className="text-sm text-[var(--text-secondary)]">No tools match this filter.</p>
          )}
          {groups.map((group) => (
            <section key={group.id} className="space-y-2">
              <h2 className="text-sm font-semibold">{group.label}</h2>
              <ul className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:grid-cols-2 lg:divide-y-0">
                {group.tools.map((tool) => (
                  <li key={tool.id}>
                    <button
                      type="button"
                      onClick={() => onOpenTool(tool.id)}
                      className="flex size-full items-start gap-3 px-4 py-3 text-left hover:bg-[var(--bg-surface-hover)] focus-visible:outline-offset-[-2px]"
                    >
                      <tool.icon className="mt-0.5 size-4 shrink-0 text-[var(--accent-primary)]" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{tool.name}</span>
                        <span className="block text-xs text-[var(--text-secondary)]">{tool.desc}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
