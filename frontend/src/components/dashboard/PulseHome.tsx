import React, { useEffect, useState } from 'react';
import {
  FileCode,
  ShieldCheck,
  Bookmark,
  Cpu,
  ArrowRight,
  Flame,
  Network,
  Layers,
  Sparkles,
  AlertTriangle,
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
import { MetricCard } from '../ui/MetricCard';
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
      : 'default';

  const topHotspots = (gitChurn?.files || []).slice(0, 5);
  const maxChurn = Math.max(1, ...topHotspots.map((h) => h.total_commits || 1));
  const topFindings = (analysts?.top_blockers || []).slice(0, 5);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-[1360px] mx-auto p-6 space-y-6">
        {/* 1. Compact Header Row */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-semibold tracking-tight">{repoName}</h1>
              {frameworks?.detected_frameworks?.slice(0, 4).map((fw) => (
                <StatusBadge key={fw} tone="neutral">
                  {fw}
                </StatusBadge>
              ))}
            </div>
            <p
              style={{ color: 'var(--text-muted)' }}
              className="text-xs font-mono truncate max-w-2xl"
            >
              {currentRepoPath || 'No repository path'}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectWorkspace('graph')}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border text-xs font-medium hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <Network className="w-3.5 h-3.5" />
              Open Graph
            </button>
            <button
              type="button"
              onClick={() => onSelectWorkspace('context')}
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--text-inverse)',
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md text-xs font-semibold cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              Compile Context
            </button>
          </div>
        </div>

        {/* 2. 4-Column KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            label="Files & Symbols"
            value={summary ? `${summary.total_files} / ${summary.total_symbols}` : '—'}
            hint={summary ? `${summary.total_dependencies} deps · ${summary.total_modules} modules` : 'Loading graph...'}
            icon={<FileCode className="w-4 h-4" />}
            onClick={() => onSelectWorkspace('graph')}
          />
          <MetricCard
            label="Ship Verdict"
            value={analysts ? `${analysts.ship_verdict} · ${analysts.overall_grade}` : 'Scanning...'}
            hint={
              analysts
                ? `${analysts.overall_score}/100 · ${analysts.critical_count} critical, ${analysts.high_count} high`
                : 'Running 5 autonomous analysts'
            }
            icon={<ShieldCheck className="w-4 h-4" />}
            accent={verdictTone}
            onClick={() => onSelectWorkspace('analysts')}
          />
          <MetricCard
            label="Repository Memories"
            value={memories.length}
            hint="Persistent ADRs, bug history & architecture notes"
            icon={<Bookmark className="w-4 h-4" />}
            onClick={() => onSelectWorkspace('memory')}
          />
          <MetricCard
            label="Retrieval Index"
            value={indexStatus ? `${indexStatus.live_doc_count} chunks` : '—'}
            hint={
              indexStatus?.has_semantic_index
                ? `HNSW ready (${indexStatus.semantic_vectors} vectors)`
                : 'BM25 mmap active · Build HNSW in Ctrl+K'
            }
            icon={<Cpu className="w-4 h-4" />}
            accent={indexStatus?.has_semantic_index ? 'live' : 'default'}
            onClick={onOpenSearch}
          />
        </div>

        {/* 3. 2-Column Actionable Bento (65% / 35%) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column (8 cols) */}
          <div className="lg:col-span-8 space-y-5">
            {/* Priority Findings */}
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
                  Open Analysts Hub <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              {topFindings.length === 0 ? (
                <div
                  style={{ color: 'var(--text-secondary)' }}
                  className="p-6 text-xs text-center"
                >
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

            {/* Quick Context Compiler Widget */}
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
                  Token-budgeted AI agent pack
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

          {/* Right Column (4 cols) */}
          <div className="lg:col-span-4 space-y-5">
            {/* Hotspot Files (Git Churn) */}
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
                <div className="p-3 space-y-2.5">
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
                            {h.total_commits} commits
                          </span>
                        </div>
                        <div
                          style={{ backgroundColor: 'var(--bg-inset)' }}
                          className="h-1.5 rounded-full overflow-hidden"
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
                  No memories stored yet. Open the Memory Vault to auto-mine architectural decisions.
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
