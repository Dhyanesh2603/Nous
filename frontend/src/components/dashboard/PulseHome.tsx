import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Flame,
  Network,
  Layers,
  AlertTriangle,
  Bookmark,
  Cpu,
  ShieldCheck,
  ShieldAlert,
  Database,
  Clock,
  GitPullRequest,
  Activity,
  Search,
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
  { id: 'drift', title: 'Arch Drift', hint: 'Clean Arch boundaries', icon: ShieldCheck },
  { id: 'security', title: 'Security SAST', hint: 'Secrets & taint sinks', icon: ShieldAlert },
  { id: 'data', title: 'Database ERD', hint: 'Schema & relations', icon: Database },
  { id: 'history', title: 'Time Machine', hint: 'Git evolution replay', icon: Clock },
  { id: 'pr_docs', title: 'PR Impact', hint: 'Blast radius review', icon: GitPullRequest },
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
  const [analystsError, setAnalystsError] = useState(false);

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
    setAnalystsError(false);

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
      .then((res) => {
        if (!cancelled) {
          setAnalysts(res);
          setAnalystsError(false);
        }
      })
      .catch(() => {
        if (!cancelled) setAnalystsError(true);
      });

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

  const topHotspots = [...(gitChurn?.files || [])]
    .sort((a, b) => (b.total_commits || 0) - (a.total_commits || 0))
    .slice(0, 5);
  const maxChurn = Math.max(1, ...topHotspots.map((h) => h.total_commits || 1));
  const topFindings = (analysts?.top_blockers || []).slice(0, 5);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto nous-dot-grid">
      <div className="max-w-[1380px] mx-auto px-6 pt-6 pb-28 space-y-6">
        {/* Row 1: Asymmetrical 8 / 4 Showcase */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 8 Cols: Repository Identity + Health Grade + Clear Primary Actions */}
          <section
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
            }}
            className="lg:col-span-8 rounded-xl border p-6 flex flex-col justify-between gap-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-2xl font-bold tracking-tight">{repoName}</h1>
                  {frameworks?.detected_frameworks?.slice(0, 4).map((fw) => (
                    <StatusBadge key={fw} tone="info">
                      {fw}
                    </StatusBadge>
                  ))}
                </div>
                <p
                  style={{ color: 'var(--text-muted)' }}
                  className="text-xs font-mono truncate max-w-xl"
                >
                  {currentRepoPath || 'No repository loaded'}
                </p>
              </div>

              {/* Oversized Grade Indicator */}
              <button
                type="button"
                onClick={() => onSelectWorkspace('analysts')}
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-subtle)',
                }}
                className="flex items-center gap-3.5 px-4 py-2.5 rounded-xl border hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0"
              >
                <span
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
                  className="text-3xl font-mono font-extrabold leading-none"
                >
                  {analysts ? analysts.overall_grade : '—'}
                </span>
                <div className="text-left">
                  <StatusBadge tone={verdictTone}>
                    {analysts ? analysts.ship_verdict : analystsError ? 'UNAVAILABLE' : 'AUDITING'}
                  </StatusBadge>
                  <div style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono mt-0.5">
                    {analysts ? `${analysts.overall_score}/100` : analystsError ? 'Open to retry' : '5 analysts'}
                  </div>
                </div>
              </button>
            </div>

            {/* Clear, Friendly Action Bar */}
            <div
              style={{ borderColor: 'var(--border-subtle)' }}
              className="pt-4 border-t flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('graph')}
                  style={{
                    background: 'var(--cta-bg)',
                    color: 'var(--cta-text)',
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold cursor-pointer"
                >
                  <Network className="w-3.5 h-3.5" />
                  Explore Architecture Graph
                </button>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('context')}
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-semibold hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                  Compile AI Context
                </button>
                <button
                  type="button"
                  onClick={onOpenSearch}
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  Ask Codebase
                </button>
              </div>

              {analysts && (
                <span style={{ color: 'var(--text-muted)' }} className="text-xs font-mono">
                  {analysts.critical_count} critical · {analysts.high_count} high
                </span>
              )}
            </div>
          </section>

          {/* Right 4 Cols: Compact Live Telemetry Stack */}
          <section
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
            }}
            className="lg:col-span-4 rounded-xl border p-5 flex flex-col justify-between gap-4 min-w-0"
          >
            <div className="grid grid-cols-3 gap-4 font-mono">
              <div className="min-w-0">
                <div style={{ color: 'var(--text-muted)' }} className="text-[11px] font-semibold uppercase tracking-wide">
                  Files
                </div>
                <div className="text-xl font-bold tabular-nums mt-1 truncate">
                  {summary?.total_files ?? '—'}
                </div>
              </div>
              <div className="min-w-0">
                <div style={{ color: 'var(--text-muted)' }} className="text-[11px] font-semibold uppercase tracking-wide">
                  Symbols
                </div>
                <div className="text-xl font-bold tabular-nums mt-1 truncate">
                  {summary?.total_symbols ?? '—'}
                </div>
              </div>
              <div className="min-w-0">
                <div style={{ color: 'var(--text-muted)' }} className="text-[11px] font-semibold uppercase tracking-wide">
                  Edges
                </div>
                <div className="text-xl font-bold tabular-nums mt-1 truncate">
                  {summary?.total_dependencies ?? '—'}
                </div>
              </div>
            </div>

            <div
              style={{ borderColor: 'var(--border-subtle)' }}
              className="pt-3 border-t space-y-2.5"
            >
              <button
                type="button"
                onClick={onOpenSearch}
                className="w-full flex items-center justify-between text-xs hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Cpu
                    className="w-3.5 h-3.5"
                    style={{
                      color: indexStatus?.has_semantic_index
                        ? 'var(--accent-live)'
                        : 'var(--accent-primary)',
                    }}
                  />
                  <span>Retrieval Index</span>
                </span>
                <span style={{ color: 'var(--text-secondary)' }} className="font-mono text-[11px]">
                  {indexStatus ? `${indexStatus.live_doc_count} chunks` : '—'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSelectWorkspace('memory')}
                className="w-full flex items-center justify-between text-xs hover:text-[var(--accent-primary)] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <Bookmark className="w-3.5 h-3.5" style={{ color: 'var(--accent-live)' }} />
                  <span>Repository Memory</span>
                </span>
                <span style={{ color: 'var(--text-secondary)' }} className="font-mono text-[11px]">
                  {memories.length} records
                </span>
              </button>
            </div>
          </section>
        </div>

        {/* Row 2: Asymmetrical 5 / 7 Workspace (Hotspots & Memory LEFT, Findings & Tool Shelf RIGHT) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 5 Cols: Churn Hotspots + Recent Memories */}
          <div className="lg:col-span-5 space-y-5">
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              className="rounded-xl border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-4 py-3 border-b flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  <h2 className="text-xs font-semibold">Most Active Files (Hotspots)</h2>
                </div>
                <span style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono">
                  Click to inspect
                </span>
              </div>
              {topHotspots.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-4 text-xs">
                  No git churn history detected for this repository.
                </div>
              ) : (
                <div className="p-4 space-y-3">
                  {topHotspots.map((h) => {
                    const pct = Math.max(10, Math.round(((h.total_commits || 1) / maxChurn) * 100));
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

            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              className="rounded-xl border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-4 py-3 border-b flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Bookmark className="w-4 h-4" style={{ color: 'var(--accent-live)' }} />
                  <h2 className="text-xs font-semibold">Recent Decisions & Memory</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('memory')}
                  style={{ color: 'var(--accent-primary)' }}
                  className="text-xs font-medium cursor-pointer hover:underline"
                >
                  Open Vault →
                </button>
              </div>
              {memories.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-4 text-xs">
                  No memories recorded yet. Open Vault to auto-mine repo decisions.
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {memories.slice(0, 3).map((m) => (
                    <div
                      key={m.id}
                      style={{ borderColor: 'var(--border-subtle)' }}
                      className="px-4 py-3 space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <StatusBadge tone="info">{m.memory_type}</StatusBadge>
                        <span className="text-xs font-semibold truncate">{m.title}</span>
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

          {/* Right 7 Cols: Priority Findings + Clean 6-Tool Quick Shelf */}
          <div className="lg:col-span-7 space-y-5">
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              className="rounded-xl border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-4 py-3 border-b flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  <h2 className="text-xs font-semibold">Priority Findings</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('analysts')}
                  style={{ color: 'var(--accent-primary)' }}
                  className="text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:underline"
                >
                  Full 5-Agent Audit <ArrowRight className="w-3 h-3" />
                </button>
              </div>

              {topFindings.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-6 text-xs">
                  {analysts
                    ? 'No critical or high blockers detected across the 5 specialists.'
                    : 'Running Architecture, Security, Performance, Refactoring, and Testing analysts...'}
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
                          <span className="text-xs font-semibold truncate">{f.title}</span>
                        </div>
                        <p style={{ color: 'var(--text-secondary)' }} className="text-xs line-clamp-1">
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
                            color: 'var(--accent-primary)',
                          }}
                          className="px-2.5 py-1 rounded-md border text-[11px] font-mono hover:border-[var(--border-strong)] shrink-0 cursor-pointer"
                        >
                          {f.relative_path}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Quick Deep Tools Shelf (Clean 3x2 + Direct Link to All 38 Tools) */}
            <section className="space-y-2.5">
              <div className="flex items-center justify-between px-0.5">
                <span
                  style={{ color: 'var(--text-muted)' }}
                  className="text-[11px] font-mono font-semibold uppercase tracking-wider"
                >
                  Quick Intelligence Tools
                </span>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('tools')}
                  style={{ color: 'var(--accent-primary)' }}
                  className="text-xs font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  Browse all 38 tools <ArrowRight className="w-3 h-3" />
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {TOOL_SHELF.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onOpenDeepTool(tool.id)}
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                      className="p-3.5 rounded-xl border text-left hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] transition-all cursor-pointer space-y-1.5"
                    >
                      <Icon className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                      <div className="text-xs font-semibold">{tool.title}</div>
                      <div style={{ color: 'var(--text-muted)' }} className="text-[11px]">
                        {tool.hint}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
