import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Flame,
  Network,
  Layers,
  Sparkles,
  AlertTriangle,
  Bookmark,
  Cpu,
} from 'lucide-react';
import type {
  AnalystsHubReport,
  FrameworkOverviewReport,
  GitChurnReport,
  GraphSummary,
  MemoryRecord,
  RetrievalIndexStatus,
} from '../../types';
import {
  fetchFrameworkOverview,
  fetchGitChurnReport,
  fetchMemories,
  getRetrievalIndexStatus,
  runAutonomousAnalysts,
} from '../../services/api';
import { StatusBadge } from '../ui/StatusBadge';
import type { WorkspaceId } from '../ui/AppShell';

interface PulseHomeProps {
  currentRepoPath?: string;
  summary?: GraphSummary;
  onSelectWorkspace: (ws: WorkspaceId) => void;
  onFocusFileInGraph: (relativePath: string) => void;
  onOpenSearch: () => void;
}

export const PulseHome: React.FC<PulseHomeProps> = ({
  currentRepoPath,
  summary,
  onSelectWorkspace,
  onFocusFileInGraph,
  onOpenSearch,
}) => {
  const [frameworks, setFrameworks] = useState<FrameworkOverviewReport | null>(null);
  const [gitChurn, setGitChurn] = useState<GitChurnReport | null>(null);
  const [indexStatus, setIndexStatus] = useState<RetrievalIndexStatus | null>(null);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [analysts, setAnalysts] = useState<AnalystsHubReport | null>(null);
  const [quickTask, setQuickTask] = useState('');

  const repoName = currentRepoPath
    ? currentRepoPath.split(/[/\\]/).filter(Boolean).pop() || 'Repository'
    : 'Repository';

  useEffect(() => {
    let cancelled = false;
    setFrameworks(null);
    setGitChurn(null);
    setIndexStatus(null);
    setMemories([]);
    setAnalysts(null);

    fetchFrameworkOverview()
      .then((res) => !cancelled && setFrameworks(res))
      .catch(() => {});
    fetchGitChurnReport()
      .then((res) => !cancelled && setGitChurn(res))
      .catch(() => {});
    getRetrievalIndexStatus()
      .then((res) => !cancelled && setIndexStatus(res))
      .catch(() => {});
    fetchMemories()
      .then((res) => !cancelled && setMemories(res.memories || []))
      .catch(() => {});
    runAutonomousAnalysts({ record_to_memory: false })
      .then((res) => !cancelled && setAnalysts(res))
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [currentRepoPath]);

  const verdictTone =
    analysts?.ship_verdict === 'PASS'
      ? 'pass'
      : analysts?.ship_verdict === 'BLOCK'
      ? 'block'
      : analysts?.ship_verdict === 'WARN'
      ? 'warn'
      : 'neutral';

  const topHotspots = (gitChurn?.files || []).slice(0, 5);
  const maxChurn = Math.max(1, ...topHotspots.map((h) => h.total_commits || 1));
  const topFindings = (analysts?.top_blockers || []).slice(0, 5);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-[1380px] mx-auto p-6 space-y-6">
        {/* 1. Asymmetrical Top Hero (7 cols dominant Ship Verdict + 5 cols stacked Telemetry Rail) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 7 cols: Dominant Repository & Verdict Anchor */}
          <section
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
            }}
            className="lg:col-span-7 rounded-lg border p-5 flex flex-col justify-between gap-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-1.5">
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-semibold tracking-tight">{repoName}</h1>
                  {frameworks?.detected_frameworks?.slice(0, 3).map((fw) => (
                    <StatusBadge key={fw} tone="neutral">
                      {fw}
                    </StatusBadge>
                  ))}
                </div>
                <p
                  style={{ color: 'var(--text-muted)' }}
                  className="text-xs font-mono truncate max-w-xl"
                >
                  {currentRepoPath || 'No repository path'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('graph')}
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                >
                  <Network className="w-3.5 h-3.5" />
                  Graph
                </button>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('context')}
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--text-inverse)',
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  Compile Context
                </button>
              </div>
            </div>

            {/* Oversized Grade + Verdict Strip */}
            <div
              style={{ borderColor: 'var(--border-subtle)' }}
              className="pt-4 border-t flex flex-wrap items-end justify-between gap-4"
            >
              <div className="flex items-baseline gap-4">
                <div
                  style={{
                    color:
                      verdictTone === 'pass'
                        ? 'var(--status-pass)'
                        : verdictTone === 'block'
                        ? 'var(--status-block)'
                        : verdictTone === 'warn'
                        ? 'var(--status-warn)'
                        : 'var(--text-muted)',
                  }}
                  className="text-4xl font-mono font-bold leading-none tabular-nums"
                >
                  {analysts ? analysts.overall_grade : '—'}
                </div>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <StatusBadge tone={verdictTone}>
                      {analysts ? `SHIP: ${analysts.ship_verdict}` : 'SCANNING'}
                    </StatusBadge>
                    {analysts && (
                      <span className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
                        {analysts.overall_score}/100
                      </span>
                    )}
                  </div>
                  <p style={{ color: 'var(--text-muted)' }} className="text-xs">
                    {analysts
                      ? `${analysts.critical_count} critical · ${analysts.high_count} high · ${analysts.total_findings} total findings`
                      : 'Running 5 autonomous analysts...'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSelectWorkspace('analysts')}
                style={{ color: 'var(--accent-primary)' }}
                className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
              >
                Inspect 5 Analysts <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </section>

          {/* Right 5 cols: Stacked 2-Tier Telemetry Rail */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Tier 1: Topology Ledger */}
            <button
              type="button"
              onClick={() => onSelectWorkspace('graph')}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              className="flex-1 p-4 rounded-lg border text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer flex items-center justify-between gap-4"
            >
              <div>
                <div
                  style={{ color: 'var(--text-muted)' }}
                  className="text-[10px] font-mono uppercase tracking-wider"
                >
                  Topology Ledger
                </div>
                <div className="mt-1.5 flex items-baseline gap-4 font-mono tabular-nums">
                  <span>
                    <strong className="text-xl">{summary?.total_files ?? '—'}</strong>{' '}
                    <span style={{ color: 'var(--text-muted)' }} className="text-xs">files</span>
                  </span>
                  <span>
                    <strong className="text-xl">{summary?.total_symbols ?? '—'}</strong>{' '}
                    <span style={{ color: 'var(--text-muted)' }} className="text-xs">symbols</span>
                  </span>
                  <span>
                    <strong className="text-xl">{summary?.total_dependencies ?? '—'}</strong>{' '}
                    <span style={{ color: 'var(--text-muted)' }} className="text-xs">edges</span>
                  </span>
                </div>
              </div>
              <Network className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
            </button>

            {/* Tier 2: Uneven 7 / 5 Split (Retrieval Index + Memories) */}
            <div className="grid grid-cols-12 gap-4">
              <button
                type="button"
                onClick={onOpenSearch}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
                className="col-span-7 p-4 rounded-lg border text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span
                    style={{ color: 'var(--text-muted)' }}
                    className="text-[10px] font-mono uppercase tracking-wider"
                  >
                    Retrieval Index
                  </span>
                  <Cpu
                    className="w-3.5 h-3.5"
                    style={{
                      color: indexStatus?.has_semantic_index
                        ? 'var(--accent-live)'
                        : 'var(--text-muted)',
                    }}
                  />
                </div>
                <div className="mt-1.5 text-lg font-mono font-semibold tabular-nums">
                  {indexStatus ? `${indexStatus.live_doc_count}` : '—'}{' '}
                  <span style={{ color: 'var(--text-muted)' }} className="text-xs font-normal">
                    chunks
                  </span>
                </div>
                <div style={{ color: 'var(--text-secondary)' }} className="text-[11px] truncate mt-0.5">
                  {indexStatus?.has_semantic_index
                    ? `HNSW active (${indexStatus.semantic_vectors} vec)`
                    : 'BM25 mmap · Build HNSW'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => onSelectWorkspace('memory')}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
                className="col-span-5 p-4 rounded-lg border text-left hover:border-[var(--border-strong)] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span
                    style={{ color: 'var(--text-muted)' }}
                    className="text-[10px] font-mono uppercase tracking-wider"
                  >
                    Memory
                  </span>
                  <Bookmark className="w-3.5 h-3.5" style={{ color: 'var(--accent-live)' }} />
                </div>
                <div className="mt-1.5 text-lg font-mono font-semibold tabular-nums">
                  {memories.length}
                </div>
                <div style={{ color: 'var(--text-secondary)' }} className="text-[11px] truncate mt-0.5">
                  Vault records
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* 2. Asymmetrical Body (8 cols Findings + Quick Compiler / 4 cols Hotspots + Memories) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 space-y-5">
            {/* Priority Findings Ledger */}
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              className="rounded-lg border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-4 py-3 border-b flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  <h2 className="text-[13px] font-semibold">Priority Findings</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('analysts')}
                  style={{ color: 'var(--accent-primary)' }}
                  className="text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:underline"
                >
                  All Findings <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              {topFindings.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-6 text-xs">
                  {analysts
                    ? 'No critical or high blockers detected across the 5 specialists.'
                    : 'Evaluating architecture, security, performance, refactoring, and testing...'}
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {topFindings.map((f) => (
                    <div
                      key={`${f.analyst}-${f.id}`}
                      style={{ borderColor: 'var(--border-subtle)' }}
                      className="px-4 py-3 flex items-start justify-between gap-3 hover:bg-[var(--bg-surface-hover)] transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusBadge
                            tone={
                              f.severity === 'critical'
                                ? 'block'
                                : f.severity === 'high'
                                ? 'warn'
                                : 'info'
                            }
                          >
                            {f.severity}
                          </StatusBadge>
                          <StatusBadge tone="neutral">{f.analyst}</StatusBadge>
                          <span className="text-xs font-medium truncate">{f.title}</span>
                        </div>
                        <p
                          style={{ color: 'var(--text-secondary)' }}
                          className="text-xs line-clamp-1"
                        >
                          {f.description}
                        </p>
                      </div>
                      {f.relative_path && (
                        <button
                          type="button"
                          onClick={() => onFocusFileInGraph(f.relative_path!)}
                          style={{
                            backgroundColor: 'var(--bg-inset)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                          className="px-2 py-1 rounded border text-[11px] font-mono hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] shrink-0 cursor-pointer"
                        >
                          {f.relative_path}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Quick Context Compiler */}
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              className="rounded-lg border p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  <h2 className="text-[13px] font-semibold">Quick Context Compiler</h2>
                </div>
                <span style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono">
                  Token-budgeted agent pack
                </span>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onSelectWorkspace('context');
                }}
                className="flex flex-col sm:flex-row gap-2"
              >
                <input
                  type="text"
                  value={quickTask}
                  onChange={(e) => setQuickTask(e.target.value)}
                  placeholder="Describe a task (e.g. Add OAuth authentication without breaking JWT sessions)..."
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                  className="flex-1 px-3 py-2 rounded-md border text-xs focus:outline-none focus:border-[var(--accent-primary)]"
                />
                <button
                  type="submit"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--text-inverse)',
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold cursor-pointer shrink-0"
                >
                  Open Compiler <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </form>
            </section>
          </div>

          <div className="lg:col-span-4 space-y-5">
            {/* Churn Hotspots */}
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              className="rounded-lg border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-4 py-3 border-b flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4" style={{ color: 'var(--status-warn)' }} />
                  <h2 className="text-[13px] font-semibold">Churn Hotspots</h2>
                </div>
                <span style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono">
                  Git velocity
                </span>
              </div>
              {topHotspots.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-4 text-xs">
                  No git churn history available for this repository.
                </div>
              ) : (
                <div className="p-3.5 space-y-3">
                  {topHotspots.map((h) => {
                    const pct = Math.max(8, Math.round(((h.total_commits || 1) / maxChurn) * 100));
                    return (
                      <button
                        key={h.file_path}
                        type="button"
                        onClick={() => onFocusFileInGraph(h.relative_path || h.file_path)}
                        className="w-full text-left space-y-1 group cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-mono">
                          <span className="truncate group-hover:text-[var(--accent-primary)] transition-colors">
                            {h.relative_path || h.file_path}
                          </span>
                          <span style={{ color: 'var(--text-muted)' }} className="shrink-0">
                            {h.total_commits}
                          </span>
                        </div>
                        <div
                          style={{ backgroundColor: 'var(--bg-inset)' }}
                          className="h-1 rounded-full overflow-hidden"
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              backgroundColor: 'var(--accent-primary)',
                            }}
                            className="h-full rounded-full"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Recent Memories */}
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              className="rounded-lg border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-4 py-3 border-b flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Bookmark className="w-4 h-4" style={{ color: 'var(--accent-live)' }} />
                  <h2 className="text-[13px] font-semibold">Recent Memories</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('memory')}
                  style={{ color: 'var(--accent-primary)' }}
                  className="text-xs font-medium cursor-pointer hover:underline"
                >
                  Open Vault
                </button>
              </div>
              {memories.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-4 text-xs">
                  No memories stored yet. Open the Memory Vault to auto-mine decisions.
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {memories.slice(0, 4).map((m) => (
                    <div
                      key={m.id}
                      style={{ borderColor: 'var(--border-subtle)' }}
                      className="px-4 py-2.5 space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <StatusBadge tone="neutral">{m.memory_type}</StatusBadge>
                        <span className="text-xs font-medium truncate">{m.title}</span>
                      </div>
                      <p
                        style={{ color: 'var(--text-secondary)' }}
                        className="text-[11px] line-clamp-1"
                      >
                        {m.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
