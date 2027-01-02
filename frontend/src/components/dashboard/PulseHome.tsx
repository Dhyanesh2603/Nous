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
  Flame,
  Bookmark,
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
import type { DeepToolId, WorkspaceId } from '../ui/AppShell';
import { CountUp, FadeContent, ShadcnButton, SpotlightCard } from '../ui/ShadcnPrimitives';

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
  { id: 'ripple', title: 'Ripple Simulator', hint: 'Failure cascade radar', color: 'var(--domain-rose)', soft: 'var(--domain-rose-soft)', icon: Activity },
  { id: 'drift', title: 'Architecture Drift', hint: 'Clean Arch boundaries', color: 'var(--domain-blue)', soft: 'var(--domain-blue-soft)', icon: ShieldCheck },
  { id: 'security', title: 'Security SAST', hint: 'Secrets & taint sinks', color: 'var(--domain-rose)', soft: 'var(--domain-rose-soft)', icon: ShieldAlert },
  { id: 'data', title: 'Database ERD', hint: 'Schema & relations', color: 'var(--domain-sky)', soft: 'var(--domain-sky-soft)', icon: Database },
  { id: 'history', title: 'Time Machine', hint: 'Git evolution replay', color: 'var(--domain-violet)', soft: 'var(--domain-violet-soft)', icon: Clock },
  { id: 'pr_docs', title: 'PR Impact Review', hint: 'Blast radius diff', color: 'var(--domain-amber)', soft: 'var(--domain-amber-soft)', icon: GitPullRequest },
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
      ? 'var(--domain-emerald)'
      : analysts?.ship_verdict === 'BLOCK'
      ? 'var(--domain-rose)'
      : analysts?.ship_verdict === 'WARN'
      ? 'var(--domain-amber)'
      : 'var(--text-muted)';

  const verdictSoft =
    analysts?.ship_verdict === 'PASS'
      ? 'var(--domain-emerald-soft)'
      : analysts?.ship_verdict === 'BLOCK'
      ? 'var(--domain-rose-soft)'
      : analysts?.ship_verdict === 'WARN'
      ? 'var(--domain-amber-soft)'
      : 'var(--bg-inset)';

  const topHotspots = [...(gitChurn?.files || [])]
    .sort((a, b) => (b.total_commits || 0) - (a.total_commits || 0))
    .slice(0, 5);
  const maxChurn = Math.max(1, ...topHotspots.map((h) => h.total_commits || 1));
  const topFindings = (analysts?.top_blockers || []).slice(0, 5);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-[1260px] mx-auto px-5 sm:px-8 py-7 space-y-6">
        {/* Row 1: Asymmetrical 8 / 4 Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left 8 Cols: Repo Identity + Audit Grade + shadcn Buttons */}
          <FadeContent delayMs={0} className="lg:col-span-8">
            <SpotlightCard spotlightColor="rgba(59, 130, 246, 0.08)" className="h-full">
              <div className="p-6 h-full flex flex-col justify-between gap-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <h1 className="text-2xl font-semibold tracking-[-0.025em] truncate">
                      {repoName}
                    </h1>
                    <p style={{ color: 'var(--text-muted)' }} className="text-xs font-mono truncate max-w-xl">
                      {currentRepoPath || 'No repository loaded'}
                    </p>
                    {frameworks?.detected_frameworks && frameworks.detected_frameworks.length > 0 && (
                      <p style={{ color: 'var(--text-secondary)' }} className="text-sm">
                        {frameworks.detected_frameworks.slice(0, 5).join(' · ')}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectWorkspace('analysts')}
                    style={{
                      backgroundColor: verdictSoft,
                      borderColor: verdictColor,
                    }}
                    className="flex items-center gap-3 px-4 py-2 rounded-lg border transition-transform active:scale-[0.98] cursor-pointer shrink-0"
                  >
                    <span
                      style={{ color: verdictColor }}
                      className="text-2xl font-mono font-bold leading-none tabular-nums"
                    >
                      {analysts ? analysts.overall_grade : '—'}
                    </span>
                    <div className="text-left leading-tight">
                      <div style={{ color: verdictColor }} className="text-xs font-semibold">
                        {analysts ? analysts.ship_verdict : 'Auditing'}
                      </div>
                      <div style={{ color: 'var(--text-secondary)' }} className="text-xs font-mono tabular-nums">
                        {analysts ? `${analysts.overall_score}/100` : '5 analysts'}
                      </div>
                    </div>
                  </button>
                </div>

                <div
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="pt-4 border-t flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <ShadcnButton variant="default" onClick={() => onSelectWorkspace('graph')} className="group">
                      <Network className="w-4 h-4" />
                      <span>Open Graph</span>
                      <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                    </ShadcnButton>

                    <ShadcnButton
                      variant="tinted"
                      tintColor="var(--domain-amber)"
                      tintBg="var(--domain-amber-soft)"
                      onClick={() => onSelectWorkspace('context')}
                    >
                      <Layers className="w-4 h-4" />
                      <span>Compile Context</span>
                    </ShadcnButton>

                    <ShadcnButton variant="outline" onClick={onOpenSearch}>
                      <span>Ask Codebase</span>
                    </ShadcnButton>
                  </div>

                  {analysts && (
                    <span className="text-xs font-mono tabular-nums flex items-center gap-2">
                      <span style={{ color: 'var(--domain-rose)' }} className="font-semibold">
                        {analysts.critical_count} critical
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>·</span>
                      <span style={{ color: 'var(--domain-amber)' }} className="font-semibold">
                        {analysts.high_count} high
                      </span>
                    </span>
                  )}
                </div>
              </div>
            </SpotlightCard>
          </FadeContent>

          {/* Right 4 Cols: 2x2 Animated CountUp Bento (Zero 3-in-a-row) */}
          <FadeContent delayMs={60} className="lg:col-span-4">
            <SpotlightCard spotlightColor="rgba(16, 185, 129, 0.08)" className="h-full">
              <div className="grid grid-cols-2 h-full">
                <div
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="p-4 sm:p-5 border-r border-b flex flex-col justify-between"
                >
                  <span style={{ color: 'var(--text-secondary)' }} className="text-sm font-medium">
                    Files
                  </span>
                  <div style={{ color: 'var(--domain-blue)' }} className="text-2xl font-mono font-semibold mt-2">
                    <CountUp value={summary?.total_files} />
                  </div>
                </div>

                <div
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="p-4 sm:p-5 border-b flex flex-col justify-between"
                >
                  <span style={{ color: 'var(--text-secondary)' }} className="text-sm font-medium">
                    Symbols
                  </span>
                  <div style={{ color: 'var(--domain-violet)' }} className="text-2xl font-mono font-semibold mt-2">
                    <CountUp value={summary?.total_symbols} />
                  </div>
                </div>

                <div
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="p-4 sm:p-5 border-r flex flex-col justify-between"
                >
                  <span style={{ color: 'var(--text-secondary)' }} className="text-sm font-medium">
                    Edges
                  </span>
                  <div style={{ color: 'var(--domain-sky)' }} className="text-2xl font-mono font-semibold mt-2">
                    <CountUp value={summary?.total_dependencies} />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onOpenSearch}
                  className="p-4 sm:p-5 text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer flex flex-col justify-between"
                >
                  <span style={{ color: 'var(--text-secondary)' }} className="text-sm font-medium">
                    Chunks
                  </span>
                  <div style={{ color: 'var(--domain-emerald)' }} className="text-2xl font-mono font-semibold mt-2">
                    <CountUp value={indexStatus?.live_doc_count} />
                  </div>
                </button>
              </div>
            </SpotlightCard>
          </FadeContent>
        </div>

        {/* Row 2: Asymmetrical 5 / 7 Split (Reverses Row 1 visual weight!) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left 5 Cols: Amber Hotspots + Emerald Memory */}
          <FadeContent delayMs={110} className="lg:col-span-5 space-y-5">
            <SpotlightCard spotlightColor="rgba(245, 158, 11, 0.08)">
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-5 py-3.5 border-b flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Flame className="w-4 h-4" style={{ color: 'var(--domain-amber)' }} />
                  <h2 className="text-sm font-semibold">Most active files</h2>
                </div>
                <span style={{ color: 'var(--text-muted)' }} className="text-xs font-mono">
                  Git churn
                </span>
              </div>
              {topHotspots.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-5 text-sm">
                  No git churn history detected for this repository.
                </div>
              ) : (
                <div className="p-5 space-y-3.5">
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
                          <span className="truncate group-hover:text-[var(--domain-amber)] transition-colors">
                            {h.relative_path || h.file_path}
                          </span>
                          <span style={{ color: 'var(--text-secondary)' }} className="shrink-0 tabular-nums">
                            {commits}
                          </span>
                        </div>
                        <div
                          style={{ backgroundColor: 'var(--bg-inset)' }}
                          className="h-1.5 rounded-full overflow-hidden"
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              backgroundColor: 'var(--domain-amber)',
                            }}
                            className="h-full rounded-full transition-[width] duration-300 ease-out"
                          />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </SpotlightCard>

            <SpotlightCard spotlightColor="rgba(16, 185, 129, 0.08)">
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-5 py-3.5 border-b flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Bookmark className="w-4 h-4" style={{ color: 'var(--domain-emerald)' }} />
                  <h2 className="text-sm font-semibold">Repository memory</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('memory')}
                  style={{ color: 'var(--domain-emerald)' }}
                  className="text-sm font-medium hover:underline cursor-pointer"
                >
                  Open Vault →
                </button>
              </div>
              {memories.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-5 text-sm">
                  No memories recorded yet. Open Vault to auto-mine decisions.
                </div>
              ) : (
                <div style={{ borderColor: 'var(--border-subtle)' }} className="divide-y">
                  {memories.slice(0, 3).map((m) => (
                    <div
                      key={m.id}
                      style={{
                        borderColor: 'var(--border-subtle)',
                        borderLeftColor: 'var(--domain-emerald)',
                      }}
                      className="px-5 py-3.5 border-l-3 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium truncate">{m.title}</span>
                        <span
                          style={{
                            backgroundColor: 'var(--domain-emerald-soft)',
                            color: 'var(--domain-emerald)',
                          }}
                          className="px-2 py-0.5 rounded text-xs font-mono shrink-0"
                        >
                          {m.memory_type}
                        </span>
                      </div>
                      <p style={{ color: 'var(--text-secondary)' }} className="text-sm line-clamp-1">
                        {m.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </SpotlightCard>
          </FadeContent>

          {/* Right 7 Cols: Priority Findings + 2-Column Domain-Colored Quick Tools */}
          <FadeContent delayMs={160} className="lg:col-span-7 space-y-5">
            <SpotlightCard spotlightColor="rgba(244, 63, 94, 0.08)">
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-5 py-3.5 border-b flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" style={{ color: 'var(--domain-rose)' }} />
                  <h2 className="text-sm font-semibold">Priority findings</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('analysts')}
                  style={{ color: 'var(--domain-violet)' }}
                  className="text-sm font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  Full audit <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {topFindings.length === 0 ? (
                <div style={{ color: 'var(--text-secondary)' }} className="p-5 text-sm">
                  {analysts
                    ? 'No critical or high blockers detected across the 5 analysts.'
                    : 'Running Architecture, Security, Performance, Refactoring, and Testing analysts...'}
                </div>
              ) : (
                <div style={{ borderColor: 'var(--border-subtle)' }} className="divide-y">
                  {topFindings.map((f) => {
                    const sevColor =
                      f.severity === 'critical'
                        ? 'var(--domain-rose)'
                        : f.severity === 'high'
                        ? 'var(--domain-amber)'
                        : 'var(--domain-blue)';
                    const sevSoft =
                      f.severity === 'critical'
                        ? 'var(--domain-rose-soft)'
                        : f.severity === 'high'
                        ? 'var(--domain-amber-soft)'
                        : 'var(--domain-blue-soft)';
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
                            <span
                              style={{ backgroundColor: sevSoft, color: sevColor }}
                              className="px-2 py-0.5 rounded text-xs font-mono font-medium shrink-0"
                            >
                              {f.severity}
                            </span>
                            <span className="text-sm font-medium truncate">{f.title}</span>
                          </div>
                          <p style={{ color: 'var(--text-secondary)' }} className="text-sm line-clamp-1">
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
                              color: 'var(--domain-blue)',
                            }}
                            className="px-2.5 py-1 rounded-md border text-xs font-mono hover:border-[var(--domain-blue)] shrink-0 transition-colors cursor-pointer"
                          >
                            {f.relative_path}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </SpotlightCard>

            {/* Quick Tools — Strictly 2-Column Grid (Never 3 cards in a row) */}
            <SpotlightCard spotlightColor="rgba(59, 130, 246, 0.08)">
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="px-5 py-3.5 border-b flex items-center justify-between"
              >
                <h2 className="text-sm font-semibold">Quick tools</h2>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('tools')}
                  style={{ color: 'var(--domain-blue)' }}
                  className="text-sm font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                >
                  All 38 tools <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2">
                {TOOL_SHELF.map((tool) => {
                  const Icon = tool.icon;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => onOpenDeepTool(tool.id)}
                      style={{ borderColor: 'var(--border-subtle)' }}
                      className="p-4 border-b text-left hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer flex items-center gap-3.5 group"
                    >
                      <span
                        style={{ backgroundColor: tool.soft, color: tool.color }}
                        className="w-9 h-9 rounded-md flex items-center justify-center shrink-0"
                      >
                        <Icon className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-medium">{tool.title}</div>
                        <div style={{ color: 'var(--text-secondary)' }} className="text-sm truncate">
                          {tool.hint}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </SpotlightCard>
          </FadeContent>
        </div>
      </div>
    </div>
  );
};
