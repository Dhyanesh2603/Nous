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
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 py-7 sm:py-8 space-y-8">
        {/* Top Project Strip */}
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-3 flex-wrap">
              <h1 className="text-2xl font-semibold tracking-[-0.025em] truncate">
                {repoName}
              </h1>
              {frameworks?.detected_frameworks && frameworks.detected_frameworks.length > 0 && (
                <span style={{ color: 'var(--text-muted)' }} className="text-[13px]">
                  {frameworks.detected_frameworks.slice(0, 4).join(' · ')}
                </span>
              )}
            </div>
            <p style={{ color: 'var(--text-muted)' }} className="text-xs font-mono truncate max-w-2xl">
              {currentRepoPath || 'No repository loaded'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onSelectWorkspace('analysts')}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
              }}
              className="flex items-center gap-2.5 px-3 py-1.5 rounded-md border hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <span
                style={{ color: verdictColor }}
                className="text-lg font-mono font-semibold leading-none tabular-nums"
              >
                {analysts ? analysts.overall_grade : '—'}
              </span>
              <span style={{ color: 'var(--border-default)' }}>|</span>
              <span className="flex items-center gap-1.5 text-xs font-medium">
                <span
                  style={{ backgroundColor: verdictColor }}
                  className="w-1.5 h-1.5 rounded-full"
                />
                <span>{analysts ? `${analysts.overall_score}/100` : 'Auditing'}</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => onSelectWorkspace('context')}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md border text-[13px] font-medium hover:bg-[var(--bg-surface-hover)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" style={{ color: 'var(--text-secondary)' }} />
              Compile Context
            </button>

            <button
              type="button"
              onClick={() => onSelectWorkspace('graph')}
              style={{
                backgroundColor: 'var(--cta-bg)',
                color: 'var(--cta-text)',
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-[13px] font-medium hover:brightness-110 transition-colors cursor-pointer"
            >
              <Network className="w-3.5 h-3.5" />
              Open Graph
            </button>
          </div>
        </header>

        {/* Clean 4-Column Metric Row */}
        <section
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
          }}
          className="grid grid-cols-2 lg:grid-cols-4 rounded-lg border divide-y lg:divide-y-0 lg:divide-x"
        >
          <div style={{ borderColor: 'var(--border-subtle)' }} className="p-4 sm:p-5">
            <div style={{ color: 'var(--text-secondary)' }} className="text-xs font-medium">
              Files
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums mt-1">
              {summary?.total_files ?? '—'}
            </div>
          </div>

          <div style={{ borderColor: 'var(--border-subtle)' }} className="p-4 sm:p-5">
            <div style={{ color: 'var(--text-secondary)' }} className="text-xs font-medium">
              Symbols
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums mt-1">
              {summary?.total_symbols ?? '—'}
            </div>
          </div>

          <div style={{ borderColor: 'var(--border-subtle)' }} className="p-4 sm:p-5">
            <div style={{ color: 'var(--text-secondary)' }} className="text-xs font-medium">
              Dependencies
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums mt-1">
              {summary?.total_dependencies ?? '—'}
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenSearch}
            style={{ borderColor: 'var(--border-subtle)' }}
            className="p-4 sm:p-5 text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
          >
            <div style={{ color: 'var(--text-secondary)' }} className="text-xs font-medium">
              Indexed Chunks
            </div>
            <div className="text-2xl font-semibold font-mono tabular-nums mt-1">
              {indexStatus ? indexStatus.live_doc_count : '—'}
            </div>
          </button>
        </section>

        {/* Main 7 / 5 Structured Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 7 Cols: Priority Findings + Quick Tools */}
          <div className="lg:col-span-7 space-y-6">
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
              }}
              className="rounded-lg border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-4 py-3 border-b flex items-center justify-between"
              >
                <h2 className="text-[13px] font-semibold">Priority findings</h2>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('analysts')}
                  style={{ color: 'var(--accent-primary)' }}
                  className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  Full audit <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              {topFindings.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-5 text-[13px]">
                  {analysts
                    ? 'No critical or high blockers detected across the 5 analysts.'
                    : 'Running Architecture, Security, Performance, Refactoring, and Testing analysts...'}
                </div>
              ) : (
                <div style={{ borderColor: 'var(--border-subtle)' }} className="divide-y">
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
                        className="px-4 py-3 flex items-start justify-between gap-3 hover:bg-[var(--bg-surface-hover)] transition-colors"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2">
                            <span
                              style={{ backgroundColor: dotColor }}
                              className="w-2 h-2 rounded-full shrink-0"
                            />
                            <span className="text-[13px] font-medium truncate">{f.title}</span>
                            <span style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono shrink-0">
                              {f.severity}
                            </span>
                          </div>
                          <p style={{ color: 'var(--text-secondary)' }} className="text-xs line-clamp-1 pl-4">
                            {f.description}
                          </p>
                        </div>
                        {f.relative_path && (
                          <button
                            type="button"
                            onClick={() => onFocusFileInGraph(f.relative_path!)}
                            style={{
                              backgroundColor: 'var(--bg-inset)',
                              borderColor: 'var(--border-default)',
                              color: 'var(--text-secondary)',
                            }}
                            className="px-2 py-1 rounded border text-[11px] font-mono hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] shrink-0 transition-colors cursor-pointer"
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

            {/* Quick Tools */}
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
              }}
              className="rounded-lg border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-4 py-3 border-b flex items-center justify-between"
              >
                <h2 className="text-[13px] font-semibold">Quick tools</h2>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('tools')}
                  style={{ color: 'var(--accent-primary)' }}
                  className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  All 38 tools <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0">
                {TOOL_SHELF.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onOpenDeepTool(tool.id)}
                      style={{ borderColor: 'var(--border-subtle)' }}
                      className="px-4 py-3 border-b text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer flex items-center gap-3 group"
                    >
                      <Icon className="w-4 h-4 shrink-0 text-[var(--text-muted)] group-hover:text-[var(--accent-primary)] transition-colors" />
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

          {/* Right 5 Cols: Active Files + Memory */}
          <div className="lg:col-span-5 space-y-6">
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
              }}
              className="rounded-lg border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-4 py-3 border-b flex items-center justify-between"
              >
                <h2 className="text-[13px] font-semibold">Most active files</h2>
                <span style={{ color: 'var(--text-muted)' }} className="text-xs font-mono">
                  Git churn
                </span>
              </div>
              {topHotspots.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-4 text-[13px]">
                  No git churn history detected for this repository.
                </div>
              ) : (
                <div className="p-4 space-y-3">
                  {topHotspots.map((h) => {
                    const commits = h.total_commits || 0;
                    const pct = commits > 0 ? Math.max(8, Math.round((commits / maxChurn) * 100)) : 0;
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

            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
              }}
              className="rounded-lg border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-4 py-3 border-b flex items-center justify-between"
              >
                <h2 className="text-[13px] font-semibold">Repository memory</h2>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('memory')}
                  style={{ color: 'var(--accent-primary)' }}
                  className="text-xs font-medium hover:underline cursor-pointer"
                >
                  Open Vault →
                </button>
              </div>
              {memories.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-4 text-[13px]">
                  No memories recorded yet. Open Vault to auto-mine repository decisions.
                </div>
              ) : (
                <div style={{ borderColor: 'var(--border-subtle)' }} className="divide-y">
                  {memories.slice(0, 3).map((m) => (
                    <div
                      key={m.id}
                      style={{ borderColor: 'var(--border-subtle)' }}
                      className="px-4 py-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-medium truncate">{m.title}</span>
                        <span style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono shrink-0">
                          {m.memory_type}
                        </span>
                      </div>
                      <p style={{ color: 'var(--text-secondary)' }} className="text-xs line-clamp-1">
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
