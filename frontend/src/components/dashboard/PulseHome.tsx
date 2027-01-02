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
  color: string;
  soft: string;
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>;
}> = [
  { id: 'ripple', title: 'Ripple Simulator', hint: 'Failure cascade radar', color: 'var(--sig-security)', soft: 'var(--sig-security-soft)', icon: Activity },
  { id: 'drift', title: 'Arch Drift', hint: 'Clean Arch boundaries', color: 'var(--sig-graph)', soft: 'var(--sig-graph-soft)', icon: ShieldCheck },
  { id: 'security', title: 'Security SAST', hint: 'Secrets & taint sinks', color: 'var(--sig-security)', soft: 'var(--sig-security-soft)', icon: ShieldAlert },
  { id: 'data', title: 'Database ERD', hint: 'Schema & relations', color: 'var(--sig-data)', soft: 'var(--sig-data-soft)', icon: Database },
  { id: 'history', title: 'Time Machine', hint: 'Git evolution replay', color: 'var(--sig-ai)', soft: 'var(--sig-ai-soft)', icon: Clock },
  { id: 'pr_docs', title: 'PR Impact', hint: 'Blast radius review', color: 'var(--sig-context)', soft: 'var(--sig-context-soft)', icon: GitPullRequest },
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

  const verdictTone =
    analysts?.ship_verdict === 'PASS'
      ? 'pass'
      : analysts?.ship_verdict === 'BLOCK'
      ? 'block'
      : analysts?.ship_verdict === 'WARN'
      ? 'warn'
      : 'neutral';

  const gradeColor =
    verdictTone === 'pass'
      ? 'var(--sig-memory)'
      : verdictTone === 'block'
      ? 'var(--sig-security)'
      : verdictTone === 'warn'
      ? 'var(--sig-context)'
      : 'var(--text-muted)';

  const topHotspots = [...(gitChurn?.files || [])]
    .sort((a, b) => (b.total_commits || 0) - (a.total_commits || 0))
    .slice(0, 5);
  const maxChurn = Math.max(1, ...topHotspots.map((h) => h.total_commits || 1));
  const topFindings = (analysts?.top_blockers || []).slice(0, 5);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto nous-dot-grid">
      <div className="max-w-[1380px] mx-auto px-5 sm:px-6 pt-6 pb-28 space-y-6">
        {/* Row 1: Asymmetrical 8 / 4 Telemetry Header */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 8 Cols: Repository Identity + Health Grade + Actions */}
          <section
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
            }}
            className="lg:col-span-8 rounded-xl border p-6 flex flex-col justify-between gap-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0 space-y-1.5">
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight">
                  {repoName}
                </h1>
                <p
                  style={{ color: 'var(--text-secondary)' }}
                  className="text-[13px] font-mono truncate max-w-xl"
                >
                  {currentRepoPath || 'No repository loaded'}
                </p>
                {frameworks?.detected_frameworks && frameworks.detected_frameworks.length > 0 && (
                  <p style={{ color: 'var(--text-muted)' }} className="text-[13px]">
                    Stack: <span style={{ color: 'var(--text-primary)' }} className="font-medium">{frameworks.detected_frameworks.slice(0, 5).join(' · ')}</span>
                  </p>
                )}
              </div>

              {/* Audit Grade Slab */}
              <button
                type="button"
                onClick={() => onSelectWorkspace('analysts')}
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-default)',
                  borderLeftColor: gradeColor,
                }}
                className="flex items-center gap-3.5 px-4 py-2.5 rounded-lg border border-l-4 hover:border-[var(--border-strong)] transition-colors cursor-pointer shrink-0"
              >
                <span
                  style={{ color: gradeColor }}
                  className="text-3xl font-mono font-bold leading-none tabular-nums"
                >
                  {analysts ? analysts.overall_grade : '—'}
                </span>
                <div className="text-left">
                  <StatusBadge tone={verdictTone}>
                    {analysts ? analysts.ship_verdict : 'AUDITING'}
                  </StatusBadge>
                  <div style={{ color: 'var(--text-secondary)' }} className="text-xs font-mono tabular-nums mt-0.5">
                    {analysts ? `${analysts.overall_score}/100` : '5 analysts'}
                  </div>
                </div>
              </button>
            </div>

            {/* Action Bar */}
            <div
              style={{ borderColor: 'var(--border-subtle)' }}
              className="pt-4 border-t flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('graph')}
                  style={{
                    backgroundColor: 'var(--cta-bg)',
                    color: 'var(--cta-text)',
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-[13px] font-semibold hover:brightness-110 transition-colors cursor-pointer"
                >
                  <Network className="w-4 h-4" />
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
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-[13px] font-semibold hover:border-[var(--sig-context)] transition-colors cursor-pointer"
                >
                  <Layers className="w-4 h-4" style={{ color: 'var(--sig-context)' }} />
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
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-[13px] font-medium hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                >
                  <Search className="w-4 h-4" style={{ color: 'var(--sig-data)' }} />
                  Ask Codebase
                </button>
              </div>

              {analysts && (
                <span style={{ color: 'var(--text-secondary)' }} className="text-xs font-mono tabular-nums">
                  <span style={{ color: 'var(--sig-security)' }} className="font-semibold">{analysts.critical_count} critical</span>
                  {' · '}
                  <span style={{ color: 'var(--sig-context)' }} className="font-semibold">{analysts.high_count} high</span>
                </span>
              )}
            </div>
          </section>

          {/* Right 4 Cols: Hairline-Separated Multi-Chromatic Telemetry Strip */}
          <section
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
            }}
            className="lg:col-span-4 rounded-xl border p-5 flex flex-col justify-between gap-4 min-w-0"
          >
            <div className="grid grid-cols-3 divide-x font-mono" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="pr-3 min-w-0">
                <div style={{ color: 'var(--text-muted)' }} className="text-xs font-sans font-medium">
                  Files
                </div>
                <div
                  style={{ color: 'var(--sig-graph)' }}
                  className="text-2xl font-bold tabular-nums mt-1 truncate"
                >
                  {summary?.total_files ?? '—'}
                </div>
              </div>
              <div className="px-3 min-w-0" style={{ borderColor: 'var(--border-subtle)' }}>
                <div style={{ color: 'var(--text-muted)' }} className="text-xs font-sans font-medium">
                  Symbols
                </div>
                <div
                  style={{ color: 'var(--sig-ai)' }}
                  className="text-2xl font-bold tabular-nums mt-1 truncate"
                >
                  {summary?.total_symbols ?? '—'}
                </div>
              </div>
              <div className="pl-3 min-w-0" style={{ borderColor: 'var(--border-subtle)' }}>
                <div style={{ color: 'var(--text-muted)' }} className="text-xs font-sans font-medium">
                  Edges
                </div>
                <div
                  style={{ color: 'var(--sig-data)' }}
                  className="text-2xl font-bold tabular-nums mt-1 truncate"
                >
                  {summary?.total_dependencies ?? '—'}
                </div>
              </div>
            </div>

            <div
              style={{ borderColor: 'var(--border-subtle)' }}
              className="pt-3.5 border-t space-y-2.5"
            >
              <button
                type="button"
                onClick={onOpenSearch}
                className="w-full flex items-center justify-between text-[13px] hover:text-[var(--sig-data)] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <Cpu className="w-4 h-4" style={{ color: 'var(--sig-data)' }} />
                  <span>Retrieval Index</span>
                </span>
                <span style={{ color: 'var(--text-secondary)' }} className="font-mono text-xs tabular-nums">
                  {indexStatus ? `${indexStatus.live_doc_count} chunks` : '—'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSelectWorkspace('memory')}
                className="w-full flex items-center justify-between text-[13px] hover:text-[var(--sig-memory)] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 font-medium">
                  <Bookmark className="w-4 h-4" style={{ color: 'var(--sig-memory)' }} />
                  <span>Repository Memory</span>
                </span>
                <span style={{ color: 'var(--text-secondary)' }} className="font-mono text-xs tabular-nums">
                  {memories.length} records
                </span>
              </button>
            </div>
          </section>
        </div>

        {/* Row 2: Asymmetrical 7 / 5 Intelligence Workspace (Findings & Tools LEFT, Hotspots & Memory RIGHT) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 7 Cols: Priority Findings + Color-Coded Tool Workbench */}
          <div className="lg:col-span-7 space-y-5">
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
              }}
              className="rounded-xl border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-5 py-3.5 border-b flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" style={{ color: 'var(--sig-security)' }} />
                  <h2 className="text-sm font-semibold">Priority findings</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('analysts')}
                  style={{ color: 'var(--sig-ai)' }}
                  className="text-xs font-semibold inline-flex items-center gap-1 cursor-pointer hover:underline"
                >
                  Full 5-Agent Audit <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {topFindings.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-6 text-[13px]">
                  {analysts
                    ? 'No critical or high blockers detected across the 5 specialists.'
                    : 'Running Architecture, Security, Performance, Refactoring, and Testing analysts...'}
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {topFindings.map((f) => {
                    const sevColor =
                      f.severity === 'critical'
                        ? 'var(--sig-security)'
                        : f.severity === 'high'
                        ? 'var(--sig-context)'
                        : 'var(--sig-graph)';
                    return (
                      <div
                        key={`${f.analyst}-${f.id}`}
                        style={{
                          borderColor: 'var(--border-subtle)',
                          borderLeftColor: sevColor,
                        }}
                        className="px-5 py-3.5 border-l-3 flex items-start justify-between gap-3 hover:bg-[var(--bg-surface-hover)] transition-colors"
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
                            <span className="text-[13px] font-semibold truncate">{f.title}</span>
                          </div>
                          <p style={{ color: 'var(--text-secondary)' }} className="text-[13px] line-clamp-1">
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
                              color: 'var(--sig-graph)',
                            }}
                            className="px-2.5 py-1 rounded-md border text-xs font-mono hover:border-[var(--border-strong)] shrink-0 cursor-pointer"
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

            {/* Quick Deep Tools Workbench (Hairline 2-col table, zero card soup) */}
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
              }}
              className="rounded-xl border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-5 py-3.5 border-b flex items-center justify-between"
              >
                <h2 className="text-sm font-semibold">Quick intelligence tools</h2>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('tools')}
                  style={{ color: 'var(--sig-graph)' }}
                  className="text-xs font-semibold inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  Browse all 38 tools <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:gap-px"
              >
                {TOOL_SHELF.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onOpenDeepTool(tool.id)}
                      style={{
                        borderColor: 'var(--border-subtle)',
                      }}
                      className="p-4 text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer flex items-center gap-3.5 border-b sm:border-b"
                    >
                      <span
                        style={{
                          backgroundColor: tool.soft,
                          color: tool.color,
                        }}
                        className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold">{tool.title}</div>
                        <div style={{ color: 'var(--text-secondary)' }} className="text-xs">
                          {tool.hint}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right 5 Cols: Amber Churn Hotspots + Emerald Repository Memory */}
          <div className="lg:col-span-5 space-y-5">
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
              }}
              className="rounded-xl border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-5 py-3.5 border-b flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4" style={{ color: 'var(--sig-context)' }} />
                  <h2 className="text-sm font-semibold">Most active files</h2>
                </div>
                <span style={{ color: 'var(--text-muted)' }} className="text-xs font-mono">
                  Click to inspect
                </span>
              </div>
              {topHotspots.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-5 text-[13px]">
                  No git churn history detected for this repository.
                </div>
              ) : (
                <div className="p-5 space-y-3.5">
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
                          <span className="truncate group-hover:text-[var(--sig-context)] transition-colors">
                            {h.relative_path || h.file_path}
                          </span>
                          <span style={{ color: 'var(--text-secondary)' }} className="shrink-0 tabular-nums">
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
                              backgroundColor: 'var(--sig-context)',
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
              className="rounded-xl border overflow-hidden"
            >
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-5 py-3.5 border-b flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Bookmark className="w-4 h-4" style={{ color: 'var(--sig-memory)' }} />
                  <h2 className="text-sm font-semibold">Recent decisions &amp; memory</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('memory')}
                  style={{ color: 'var(--sig-memory)' }}
                  className="text-xs font-semibold cursor-pointer hover:underline"
                >
                  Open Vault →
                </button>
              </div>
              {memories.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-5 text-[13px]">
                  No memories recorded yet. Open Vault to auto-mine repository decisions.
                </div>
              ) : (
                <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {memories.slice(0, 3).map((m) => (
                    <div
                      key={m.id}
                      style={{
                        borderColor: 'var(--border-subtle)',
                        borderLeftColor: 'var(--sig-memory)',
                      }}
                      className="px-5 py-3.5 border-l-3 space-y-1"
                    >
                      <div className="flex items-center gap-2">
                        <StatusBadge tone="pass">{m.memory_type}</StatusBadge>
                        <span className="text-[13px] font-semibold truncate">{m.title}</span>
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
