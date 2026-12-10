import React from 'react';

export interface SubTabItem {
  id: string;
  label: string;
  count?: number;
}

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  subTabs?: SubTabItem[];
  activeSubTab?: string;
  onSelectSubTab?: (id: string) => void;
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  eyebrow,
  actions,
  subTabs,
  activeSubTab,
  onSelectSubTab,
}) => {
  return (
    <div
      style={{
        backgroundColor: 'var(--bg-shell)',
        borderColor: 'var(--border-subtle)',
      }}
      className="border-b px-6 pt-5 pb-0 shrink-0"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 pb-4">
        <div className="min-w-0">
          {eyebrow && (
            <div
              style={{ color: 'var(--accent-primary)' }}
              className="text-[11px] font-mono font-medium uppercase tracking-wider mb-1"
            >
              {eyebrow}
            </div>
          )}
          <h1
            style={{ color: 'var(--text-primary)' }}
            className="text-xl font-semibold tracking-tight truncate"
          >
            {title}
          </h1>
          {subtitle && (
            <p
              style={{ color: 'var(--text-secondary)' }}
              className="text-[13px] mt-0.5 truncate"
            >
              {subtitle}
            </p>
          )}
        </div>
        {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
      </div>

      {subTabs && subTabs.length > 0 && onSelectSubTab && (
        <div className="flex items-center gap-1 overflow-x-auto -mb-px">
          {subTabs.map((tab) => {
            const active = tab.id === activeSubTab;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSelectSubTab(tab.id)}
                style={{
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  borderBottomColor: active ? 'var(--accent-primary)' : 'transparent',
                }}
                className="px-3 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap cursor-pointer hover:text-[var(--text-primary)]"
              >
                {tab.label}
                {typeof tab.count === 'number' && (
                  <span
                    style={{
                      backgroundColor: 'var(--bg-inset)',
                      color: 'var(--text-muted)',
                    }}
                    className="ml-1.5 px-1.5 py-0.5 rounded text-[10px] font-mono"
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
