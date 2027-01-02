import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Network,
  Layers,
  ShieldCheck,
  ShieldAlert,
  Database,
  Clock,
  GitPullRequest,
  Activity,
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
import type { DeepToolId, WorkspaceId } from '../ui/AppShell';

interface PulseHomeProps {
  currentRepoPath?: string;
  summary?: GraphSummary;
  onSelectWorkspace: (ws: WorkspaceId) => void;
  onOpenDeepTool: (tool: DeepToolId) => void;
  onFocusFileInGraph: (relativePath: string) => void;
  onOpenSearch: () => void;
}

const TOOL_SHELF: Array<{
  id: DeepToolId;
  title: string;
  hint: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}> = [
  { id: 'ripple', title: 'Ripple Simulator', hint: 'Failure cascade radar', icon: Activity },
  { id: 'drift', title: 'Architecture Drift', hint: 'Clean Arch boundaries', icon: ShieldCheck },
  { id: 'security', title: 'Security SAST', hint: 'Secrets & taint sinks', icon: ShieldAlert },
  { id: 'data', title: 'Database ERD', hint: 'Schema & relations', icon: Database },
  { id: 'history', title: 'Time Machine', hint: 'Git evolution replay', icon: Clock },
  { id: 'pr_docs', title: 'PR Impact Review', hint: 'Blast radius diff', icon: GitPullRequest },
];

export const PulseHome: React.FC<PulseHomeProps> = ({
  currentRepoPath,
  summary,
  onSelectWorkspace,
  onOpenDeepTool,
  onFocusFileInGraph,
  onOpenSearch,
}) => {
  const [frameworks, setFrameworks] = useState<FrameworkOverviewReport | null>(null);
  const [gitChurn, setGitChurn] = useState<GitChurnReport | null>(null);
  const [indexStatus, setIndexStatus] = useState<RetrievalIndexStatus | null>(null);
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [analysts, setAnalysts] = useState<AnalystsHubReport | null>(null);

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

  const verdictColor =
    analysts?.ship_verdict === 'PASS'
      ? 'var(--status-pass)'
      : analysts?.ship_verdict === 'BLOCK'
      ? 'var(--status-block)'
      : analysts?.ship_verdict === 'WARN'
      ? 'var(--status-warn)'
      : 'var(--text-muted)';

  const topHotspots = [...(gitChurn?.files || [])]
    .sort((a, b) => (b.total_commits || 0) - (a.total_commits || 0))
    .slice(0, 5);
  const maxChurn = Math.max(1, ...topHotspots.map((h) => h.total_commits || 1));
  const topFindings = (analysts?.top_blockers || []).slice(0, 5);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-[1160px] mx-auto px-6 sm:px-10 py-8 sm:py-10 space-y-10">
        {/* Top Editorial Repository Header (No card box) */}
        <header
          style={{ borderColor: 'var(--border-subtle)' }}
          className="pb-7 border-b flex flex-col lg:flex-row lg:items-end justify-between gap-6"
        >
          <div className="min-w-0 space-y-2">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-[-0.025em] leading-tight truncate">
              {repoName}
            </h1>
            <p style={{ color: 'var(--text-muted)' }} className="text-xs font-mono truncate max-w-xl">
              {currentRepoPath || 'No repository loaded'}
            </p>
            {frameworks?.detected_frameworks && frameworks.detected_frameworks.length > 0 && (
              <p style={{ color: 'var(--text-secondary)' }} className="text-[13px]">
                {frameworks.detected_frameworks.slice(0, 5).join(' · ')}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSelectWorkspace('analysts')}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              className="flex items-center gap-3 px-3.5 py-2 rounded-lg border hover:border-[var(--border-default)] transition-colors cursor-pointer"
            >
              <span
                style={{ color: verdictColor }}
                className="text-xl font-mono font-bold leading-none tabular-nums"
              >
                {analysts ? analysts.overall_grade : '—'}
              </span>
              <div className="text-left leading-tight">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <span
                    style={{ backgroundColor: verdictColor }}
                    className="w-1.5 h-1.5 rounded-full"
                  />
                  <span>{analysts ? analysts.ship_verdict : 'Auditing'}</span>
                </div>
                <div style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono tabular-nums mt-0.5">
                  {analysts ? `${analysts.overall_score}/100` : '5 analysts'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onSelectWorkspace('context')}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg border text-[13px] font-medium hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
              Compile context
            </button>

            <button
              type="button"
              onClick={() => onSelectWorkspace('graph')}
              style={{
                backgroundColor: 'var(--cta-bg)',
                color: 'var(--cta-text)',
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-[13px] font-semibold hover:brightness-105 transition-colors cursor-pointer"
            >
              <Network className="w-3.5 h-3.5" />
              Open graph
            </button>
          </div>
        </header>

        {/* 4-Column Hairline Metrics Ledger */}
        <section
          style={{ borderColor: 'var(--border-subtle)' }}
          className="grid grid-cols-2 sm:grid-cols-4 gap-6 pb-8 border-b"
        >
          <div>
            <div style={{ color: 'var(--text-muted)' }} className="text-xs font-medium">
              Files
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums mt-1">
              {summary?.total_files ?? '—'}
            </div>
          </div>

          <div>
            <div style={{ color: 'var(--text-muted)' }} className="text-xs font-medium">
              Symbols
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums mt-1">
              {summary?.total_symbols ?? '—'}
            </div>
          </div>

          <div>
            <div style={{ color: 'var(--text-muted)' }} className="text-xs font-medium">
              Dependencies
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums mt-1">
              {summary?.total_dependencies ?? '—'}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSearch}
            className="text-left group cursor-pointer"
          >
            <div style={{ color: 'var(--text-muted)' }} className="text-xs font-medium group-hover:text-[var(--text-primary)] transition-colors">
              Indexed chunks
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums mt-1">
              {indexStatus ? indexStatus.live_doc_count : '—'}
            </div>
          </button>
        </section>

        {/* Clean 2-Column Editorial Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left 7 Cols: Priority Findings + Quick Tools */}
          <div className="lg:col-span-7 space-y-10">
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold tracking-tight">Priority findings</h2>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('analysts')}
                  style={{ color: 'var(--accent-primary)' }}
                  className="text-[13px] font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  Full audit <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {topFindings.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)' }} className="text-[13px] py-2">
                  {analysts
                    ? 'No critical or high blockers detected across the 5 specialists.'
                    : 'Running Architecture, Security, Performance, Refactoring, and Testing analysts...'}
                </p>
              ) : (
                <div style={{ borderColor: 'var(--border-subtle)' }} className="divide-y border-t border-b">
                  {topFindings.map((f) => {
                    const dotColor =
                      f.severity === 'critical'
                        ? 'var(--status-block)'
                        : f.severity === 'high'
                        ? 'var(--status-warn)'
                        : 'var(--status-info)';
                    return (
                      <div
                        key={`${f.analyst}-${f.id}`}
                        style={{ borderColor: 'var(--border-subtle)' }}
                        className="py-3.5 flex items-start justify-between gap-4"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              style={{ backgroundColor: dotColor }}
                              className="w-2 h-2 rounded-full shrink-0"
                            />
                            <span className="text-[13px] font-medium truncate">{f.title}</span>
                            <span style={{ color: 'var(--text-muted)' }} className="text-xs font-mono shrink-0">
                              {f.severity}
                            </span>
                          </div>
                          <p style={{ color: 'var(--text-secondary)' }} className="text-[13px] line-clamp-1 pl-4">
                            {f.description}
                          </p>
                        </div>
                        {f.relative_path && (
                          <button
                            type="button"
                            onClick={() => onFocusFileInGraph(f.relative_path!)}
                            style={{
                              color: 'var(--text-secondary)',
                              borderColor: 'var(--border-subtle)',
                            }}
                            className="px-2 py-1 rounded border text-xs font-mono hover:text-[var(--text-primary)] hover:border-[var(--border-default)] shrink-0 transition-colors cursor-pointer"
                          >
                            {f.relative_path}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Quick Tools Hairline Directory */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold tracking-tight">Quick tools</h2>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('tools')}
                  style={{ color: 'var(--accent-primary)' }}
                  className="text-[13px] font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  All 38 tools <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="grid grid-cols-1 sm:grid-cols-2 border-t"
              >
                {TOOL_SHELF.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onOpenDeepTool(tool.id)}
                      style={{ borderColor: 'var(--border-subtle)' }}
                      className="py-3.5 px-2 border-b text-left hover:bg-[var(--bg-surface)] transition-colors cursor-pointer flex items-center gap-3 group"
                    >
                      <Icon
                        className="w-4 h-4 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--accent-primary)] transition-colors"
                      />
                      <div className="min-w-0">
                        <div className="text-[13px] font-medium">{tool.title}</div>
                        <div style={{ color: 'var(--text-muted)' }} className="text-xs">
                          {tool.hint}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right 5 Cols: Churn Hotspots + Repository Memory */}
          <div
            style={{ borderColor: 'var(--border-subtle)' }}
            className="lg:col-span-5 lg:pl-8 lg:border-l space-y-10"
          >
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold tracking-tight">Most active files</h2>
                <span style={{ color: 'var(--text-muted)' }} className="text-xs font-mono">
                  Git churn
                </span>
              </div>

              {topHotspots.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)' }} className="text-[13px]">
                  No git churn history detected for this repository.
                </p>
              ) : (
                <div className="space-y-3.5">
                  {topHotspots.map((h) => {
                    const pct = Math.max(8, Math.round(((h.total_commits || 1) / maxChurn) * 100));
                    return (
                      <button
                        key={h.file_path}
                        type="button"
                        onClick={() => onFocusFileInGraph(h.relative_path || h.file_path)}
                        className="w-full text-left space-y-1.5 group cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-mono">
                          <span className="truncate group-hover:text-[var(--accent-primary)] transition-colors">
                            {h.relative_path || h.file_path}
                          </span>
                          <span style={{ color: 'var(--text-muted)' }} className="shrink-0 tabular-nums">
                            {h.total_commits}
                          </span>
                        </div>
                        <div
                          style={{ backgroundColor: 'var(--border-subtle)' }}
                          className="h-[3px] rounded-full overflow-hidden"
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

            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold tracking-tight">Repository memory</h2>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('memory')}
                  style={{ color: 'var(--accent-primary)' }}
                  className="text-[13px] font-medium hover:underline cursor-pointer"
                >
                  Open vault →
                </button>
              </div>

              {memories.length === 0 ? (
                <p style={{ color: 'var(--text-secondary)' }} className="text-[13px]">
                  No memories recorded yet. Open Vault to auto-mine repository decisions.
                </p>
              ) : (
                <div style={{ borderColor: 'var(--border-subtle)' }} className="divide-y border-t border-b">
                  {memories.slice(0, 3).map((m) => (
                    <div
                      key={m.id}
                      style={{ borderColor: 'var(--border-subtle)' }}
                      className="py-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-medium truncate">{m.title}</span>
                        <span style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono shrink-0">
                          {m.memory_type}
                        </span>
                      </div>
                      <p style={{ color: 'var(--text-secondary)' }} className="text-[13px] line-clamp-1">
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
