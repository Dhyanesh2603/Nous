import { useState } from 'react';
import { Search } from 'lucide-react';
import { TOOL_CATEGORIES, TOOLS_CATALOG, matchesTool } from '../../toolsCatalog';
import type { CategoryKey } from '../../toolsCatalog';
import type { DeepToolId } from '../ui/AppShell';
import { FadeContent } from '../ui/ShadcnPrimitives';

const CATEGORY_COLORS: Record<CategoryKey, { color: string; soft: string }> = {
  all: { color: 'var(--domain-blue)', soft: 'var(--domain-blue-soft)' },
  graph: { color: 'var(--domain-blue)', soft: 'var(--domain-blue-soft)' },
  ai: { color: 'var(--domain-violet)', soft: 'var(--domain-violet-soft)' },
  drift: { color: 'var(--domain-sky)', soft: 'var(--domain-sky-soft)' },
  history: { color: 'var(--domain-amber)', soft: 'var(--domain-amber-soft)' },
  quality: { color: 'var(--domain-emerald)', soft: 'var(--domain-emerald-soft)' },
  security_data: { color: 'var(--domain-rose)', soft: 'var(--domain-rose-soft)' },
  pr_docs: { color: 'var(--domain-blue)', soft: 'var(--domain-blue-soft)' },
};

export function AllToolsDirectory({ onOpenTool }: { onOpenTool: (tool: DeepToolId) => void }) {
  const [category, setCategory] = useState<CategoryKey>('all');
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();

  const visibleTools = TOOLS_CATALOG.filter(
    (tool) => (category === 'all' || tool.category === category) && matchesTool(tool, query)
  );

  // Alternating asymmetrical 7/5 and 5/7 bento rows (Strictly NO 3 cards in a row)
  const getSpanClass = (idx: number) => {
    const pairIndex = Math.floor(idx / 2);
    const isLeft = idx % 2 === 0;
    if (pairIndex % 2 === 0) {
      return isLeft ? 'lg:col-span-7' : 'lg:col-span-5';
    }
    return isLeft ? 'lg:col-span-5' : 'lg:col-span-7';
  };

  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[1260px] space-y-6 px-5 py-7 sm:px-8">
        <FadeContent delayMs={0}>
          <header className="grid grid-cols-1 items-end gap-4 lg:grid-cols-12">
            <div className="space-y-1 lg:col-span-7">
              <h1 className="text-2xl font-semibold tracking-[-0.025em]">All Tools</h1>
              <p className="text-sm text-[var(--text-secondary)]">
                {TOOLS_CATALOG.length} analyzers, graph lenses, simulators, and audit tools.
              </p>
            </div>
            <div className="flex lg:col-span-5 lg:justify-end">
              <label className="relative w-full max-w-md">
                <Search
                  aria-hidden="true"
                  className="absolute left-3 top-1/2 size-4 -translate-y-1/2"
                  style={{ color: 'var(--domain-blue)' }}
                />
                <input
                  type="search"
                  aria-label="Filter tools"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Filter tools..."
                  className="nous-input w-full pl-9"
                />
              </label>
            </div>
          </header>
        </FadeContent>

        {/* Domain-Colored Underline Category Tabs */}
        <div
          role="tablist"
          aria-label="Tool category"
          style={{ borderColor: 'var(--border-subtle)' }}
          className="no-scrollbar flex items-center gap-5 overflow-x-auto border-b"
        >
          {TOOL_CATEGORIES.map((group) => {
            const active = category === group.id;
            const palette = CATEGORY_COLORS[group.id];
            return (
              <button
                key={group.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(group.id)}
                style={{
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  borderBottomColor: active ? palette.color : 'transparent',
                }}
                className="cursor-pointer whitespace-nowrap border-b-2 pb-2.5 text-sm font-medium transition-colors hover:text-[var(--text-primary)]"
              >
                {group.label}
              </button>
            );
          })}
        </div>

        {visibleTools.length === 0 ? (
          <p role="status" className="text-sm text-[var(--text-secondary)]">
            No tools match this filter.
          </p>
        ) : (
          <FadeContent delayMs={50}>
            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
              {visibleTools.map((tool, idx) => {
                const Icon = tool.icon;
                const palette = CATEGORY_COLORS[tool.category];
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => onOpenTool(tool.id)}
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-default)',
                    }}
                    className={`${getSpanClass(idx)} flex cursor-pointer items-start gap-3.5 rounded-xl border p-4 text-left transition-[background-color,border-color,transform] duration-150 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] active:scale-[0.99]`}
                  >
                    <span
                      style={{ backgroundColor: palette.soft, color: palette.color }}
                      className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-md"
                    >
                      <Icon className="size-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{tool.name}</span>
                        <span
                          style={{ backgroundColor: palette.soft, color: palette.color }}
                          className="shrink-0 rounded px-2 py-0.5 font-mono text-xs"
                        >
                          {TOOL_CATEGORIES.find((c) => c.id === tool.category)?.label || tool.category}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-sm leading-snug text-[var(--text-secondary)]">
                        {tool.desc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </FadeContent>
        )}
      </div>
    </div>
  );
}
