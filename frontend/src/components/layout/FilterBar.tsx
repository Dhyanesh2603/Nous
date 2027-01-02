import React from 'react';
import {
  ArrowDownUp,
  ArrowLeftRight,
  Zap,
  Download,
} from 'lucide-react';
import type { GraphSummary, ViewMode } from '../../types';

interface FilterBarProps {
  summary?: GraphSummary;
  layoutDirection: 'TB' | 'LR';
  onToggleLayoutDirection: () => void;
  isBlastRadiusActive: boolean;
  onResetBlastRadius: () => void;
  currentViewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  onOpenExport?: () => void;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  summary,
  layoutDirection,
  onToggleLayoutDirection,
  isBlastRadiusActive,
  onResetBlastRadius,
  onOpenExport,
}) => {
  return (
    <div className="absolute top-4 left-4 z-20 flex items-center gap-2 select-none font-mono text-xs">
      {/* Layout Direction Toggle */}
      <button
        type="button"
        onClick={onToggleLayoutDirection}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-default)',
          color: 'var(--text-primary)',
        }}
        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border hover:border-[var(--border-strong)] transition-colors cursor-pointer"
        title={`Switch to ${layoutDirection === 'TB' ? 'Horizontal (LR)' : 'Vertical (TB)'} Layout`}
      >
        {layoutDirection === 'TB' ? (
          <>
            <ArrowDownUp className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>Vertical</span>
          </>
        ) : (
          <>
            <ArrowLeftRight className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>Horizontal</span>
          </>
        )}
      </button>

      {/* Export Diagram Button */}
      {onOpenExport && (
        <button
          type="button"
          onClick={onOpenExport}
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
            color: 'var(--text-primary)',
          }}
          className="flex items-center gap-1.5 px-3 py-2 rounded-lg border hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          title="Export Architecture as PNG, SVG, or Mermaid.js"
        >
          <Download className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
          <span>Export</span>
        </button>
      )}

      {/* Summary Stats Pill */}
      {summary && (
        <div
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
            color: 'var(--text-secondary)',
          }}
          className="hidden sm:flex items-center gap-3 px-3 py-2 rounded-lg border"
        >
          <span className="tabular-nums">
            <strong style={{ color: 'var(--text-primary)' }}>{summary.total_files}</strong> files
          </span>
          <span>•</span>
          <span className="tabular-nums">
            <strong style={{ color: 'var(--text-primary)' }}>{summary.total_symbols}</strong> symbols
          </span>
          <span>•</span>
          <span className="tabular-nums">
            <strong style={{ color: 'var(--text-primary)' }}>{summary.total_dependencies}</strong> dependencies
          </span>
          {summary.circular_cycles_count > 0 && (
            <>
              <span>•</span>
              <span style={{ color: 'var(--status-warn)' }} className="font-bold">
                {summary.circular_cycles_count} cycles
              </span>
            </>
          )}
        </div>
      )}

      {/* Blast Radius Reset Indicator */}
      {isBlastRadiusActive && (
        <div
          style={{
            backgroundColor: 'var(--status-block-bg)',
            borderColor: 'var(--status-block)',
            color: 'var(--status-block)',
          }}
          className="flex items-center gap-2 px-3 py-2 rounded-lg border"
        >
          <Zap className="w-3.5 h-3.5" />
          <span className="font-semibold">Blast Radius Active</span>
          <button
            type="button"
            onClick={onResetBlastRadius}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--status-block)',
              color: 'var(--text-primary)',
            }}
            className="ml-2 px-2 py-0.5 rounded text-[10px] border cursor-pointer"
          >
            Reset
          </button>
        </div>
      )}
    </div>
  );
};
