import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Layers,
  Network,
  Flame,
  Bookmark,
  AlertTriangle,
} from 'lucide-react';
import type { GraphSummary } from '../../types';
import {
  fetchFrameworkOverview,
  fetchGitChurnReport,
  fetchMemories,
  getRetrievalIndexStatus,
} from '../../services/api';
import { auditStatusLabel } from '../../hooks/useRepositoryAudit';
import type { AuditState } from '../../hooks/useRepositoryAudit';
import { StatusBadge } from '../ui/StatusBadge';
import type { WorkspaceId } from '../ui/AppShell';
import { CountUp, FadeContent, ShadcnButton, SpotlightCard } from '../ui/ShadcnPrimitives';

interface PulseHomeProps {
  currentRepoPath?: string;
  summary?: GraphSummary;
  audit: AuditState;
  onRetryAudit: () => void;
  onSelectWorkspace: (workspace: WorkspaceId) => void;
  onFocusFileInGraph: (path: string) => void;
  onOpenSearch: () => void;
}

type Resource<T> = { status: 'loading' } | { status: 'error' } | { status: 'ready'; data: T };

function useOverviewResource<T>(load: () => Promise<T>) {
  const [revision, setRevision] = useState(0);
  const [state, setState] = useState<Resource<T>>({ status: 'loading' });
  useEffect(() => {
    let current = true;
    load().then(
      (data) => {
        if (current) setState({ status: 'ready', data });
      },
      () => {
        if (current) setState({ status: 'error' });
      }
    );
    return () => {
      current = false;
    };
  }, [load, revision]);

  function retry() {
    setState({ status: 'loading' });
    setRevision((value) => value + 1);
  }

  return { state, retry };
}

export function PulseHome({
  currentRepoPath,
  summary,
  audit,
  onRetryAudit,
  onSelectWorkspace,
  onFocusFileInGraph,
  onOpenSearch,
}: PulseHomeProps) {
  const { state: stack } = useOverviewResource(fetchFrameworkOverview);
  const { state: churn, retry: retryChurn } = useOverviewResource(fetchGitChurnReport);
  const { state: index, retry: retryIndex } = useOverviewResource(getRetrievalIndexStatus);
  const { state: memories } = useOverviewResource(fetchMemories);

  const frameworks = stack.status === 'ready' ? stack.data.detected_frameworks : [];
  const report = audit.status === 'ready' ? audit.report : undefined;
  const verdict = report?.ship_verdict;
  const tone =
    verdict === 'PASS' ? 'pass' : verdict === 'BLOCK' ? 'block' : verdict === 'WARN' ? 'warn' : 'neutral';
  const verdictColor =
    verdict === 'PASS'
      ? 'var(--domain-emerald)'
      : verdict === 'BLOCK'
      ? 'var(--domain-rose)'
      : verdict === 'WARN'
      ? 'var(--domain-amber)'
      : 'var(--text-muted)';
  const verdictSoft =
    verdict === 'PASS'
      ? 'var(--domain-emerald-soft)'
      : verdict === 'BLOCK'
      ? 'var(--domain-rose-soft)'
      : verdict === 'WARN'
      ? 'var(--domain-amber-soft)'
      : 'var(--bg-inset)';

  const hotspots =
    churn.status === 'ready'
      ? [...churn.data.files].sort((a, b) => b.total_commits - a.total_commits).slice(0, 5)
      : [];
  const maxChurn = Math.max(1, ...hotspots.map((h) => h.total_commits || 1));
  const memoryList = memories.status === 'ready' ? memories.data.memories ?? [] : [];
  const repoName = currentRepoPath?.split(/[/\\]/).filter(Boolean).pop() || 'Repository';

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-[1260px] space-y-6 px-5 py-7 sm:px-8">
        {/* Row 1: Asymmetrical 8 / 4 Split */}
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
          {/* Left 8 Cols: Identity + Audit Verdict + Flat shadcn Buttons */}
          <FadeContent delayMs={0} className="lg:col-span-8">
            <SpotlightCard spotlightColor="rgba(59, 130, 246, 0.08)" className="h-full">
              <div className="flex h-full flex-col justify-between gap-6 p-6">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="min-w-0 space-y-1.5">
                    <h1 className="break-words text-2xl font-semibold tracking-[-0.025em]">
                      {repoName}
                    </h1>
                    {currentRepoPath && (
                      <p
                        title={currentRepoPath}
                        className="max-w-xl truncate font-mono text-xs text-[var(--text-muted)]"
                      >
                        {currentRepoPath}
                      </p>
                    )}
                    {frameworks.length > 0 && stack.status === 'ready' && (
                      <details className="pt-1 text-sm text-[var(--text-secondary)]">
                        <summary className="w-fit cursor-pointer rounded">
                          {frameworks.slice(0, 3).join(' · ')}
                          {frameworks.length > 3 && ` · +${frameworks.length - 3}`}
                        </summary>
                        <ul className="mt-2 space-y-1 break-words text-xs">
                          {frameworks.map((framework) => (
                            <li key={framework}>
                              {framework}
                              {stack.data.framework_evidence?.[framework]?.length
                                ? ' — ' + stack.data.framework_evidence[framework].join(', ')
                                : ''}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>

                  <button
                    type="button"
                    aria-label="Repository health"
                    onClick={() => onSelectWorkspace('analysts')}
                    style={{ backgroundColor: verdictSoft, borderColor: verdictColor }}
                    className="flex shrink-0 cursor-pointer items-center gap-3 rounded-lg border px-4 py-2 transition-transform active:scale-[0.98]"
                  >
                    <span
                      style={{ color: verdictColor }}
                      className="font-mono text-2xl font-bold leading-none tabular-nums"
                    >
                      {report ? report.overall_grade : '—'}
                    </span>
                    <div aria-live="polite" className="text-left leading-tight">
                      <StatusBadge tone={tone}>{auditStatusLabel(audit)}</StatusBadge>
                      {report && (
                        <div className="mt-0.5 font-mono text-xs tabular-nums text-[var(--text-secondary)]">
                          {report.overall_score}/100
                        </div>
                      )}
                    </div>
                  </button>
                </div>

                <div
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"
                >
                  <div className="flex flex-wrap items-center gap-2.5">
                    <ShadcnButton
                      variant="default"
                      onClick={() => onSelectWorkspace('graph')}
                      className="group"
                    >
                      <Network className="size-4" />
                      <span>Open Graph</span>
                      <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                    </ShadcnButton>

                    <ShadcnButton
                      variant="tinted"
                      tintColor="var(--domain-amber)"
                      tintBg="var(--domain-amber-soft)"
                      onClick={() => onSelectWorkspace('context')}
                    >
                      <Layers className="size-4" />
                      <span>Compile Context</span>
                    </ShadcnButton>

                    <ShadcnButton variant="outline" onClick={onOpenSearch}>
                      <span>Search Code</span>
                    </ShadcnButton>
                  </div>

                  {report && (
                    <span className="flex items-center gap-2 font-mono text-xs tabular-nums">
                      <span style={{ color: 'var(--domain-rose)' }} className="font-semibold">
                        {report.critical_count} critical
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>·</span>
                      <span style={{ color: 'var(--domain-amber)' }} className="font-semibold">
                        {report.high_count} high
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
              <div className="grid h-full grid-cols-2">
                <div
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="flex flex-col justify-between border-b border-r p-4 sm:p-5"
                >
                  <span className="text-sm font-medium text-[var(--text-secondary)]">Files</span>
                  <div style={{ color: 'var(--domain-blue)' }} className="mt-2 font-mono text-2xl font-semibold">
                    <CountUp value={summary?.total_files} />
                  </div>
                </div>

                <div
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="flex flex-col justify-between border-b p-4 sm:p-5"
                >
                  <span className="text-sm font-medium text-[var(--text-secondary)]">Symbols</span>
                  <div style={{ color: 'var(--domain-violet)' }} className="mt-2 font-mono text-2xl font-semibold">
                    <CountUp value={summary?.total_symbols} />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={index.status === 'error' ? retryIndex : onOpenSearch}
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="flex cursor-pointer flex-col justify-between border-r p-4 text-left transition-colors hover:bg-[var(--bg-surface-hover)] sm:p-5"
                >
                  <span className="text-sm font-medium text-[var(--text-secondary)]">Indexed</span>
                  <div style={{ color: 'var(--domain-sky)' }} className="mt-2 font-mono text-2xl font-semibold">
                    {index.status === 'ready' ? (
                      <CountUp value={index.data.live_doc_count} />
                    ) : index.status === 'error' ? (
                      <span className="text-sm font-sans text-[var(--domain-rose)]">Retry</span>
                    ) : (
                      '—'
                    )}
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onSelectWorkspace('memory')}
                  className="flex cursor-pointer flex-col justify-between p-4 text-left transition-colors hover:bg-[var(--bg-surface-hover)] sm:p-5"
                >
                  <span className="text-sm font-medium text-[var(--text-secondary)]">Memories</span>
                  <div style={{ color: 'var(--domain-emerald)' }} className="mt-2 font-mono text-2xl font-semibold">
                    <CountUp value={memories.status === 'ready' ? memoryList.length : undefined} />
                  </div>
                </button>
              </div>
            </SpotlightCard>
          </FadeContent>
        </div>

        {/* Row 2: Reversed Asymmetrical 5 / 7 Split */}
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Left 5 Cols: Amber Churn Hotspots + Emerald Memory */}
          <FadeContent delayMs={110} className="space-y-5 lg:col-span-5">
            <SpotlightCard spotlightColor="rgba(245, 158, 11, 0.08)">
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="flex items-center justify-between border-b px-5 py-3.5"
              >
                <div className="flex items-center gap-2">
                  <Flame className="size-4" style={{ color: 'var(--domain-amber)' }} />
                  <h2 className="text-sm font-semibold">Most active files</h2>
                </div>
                <span className="font-mono text-xs text-[var(--text-muted)]">Git churn</span>
              </div>

              {churn.status === 'loading' && (
                <p role="status" className="p-5 text-sm text-[var(--text-secondary)]">
                  Loading commit history…
                </p>
              )}
              {churn.status === 'error' && (
                <div className="space-y-2 p-5" role="alert">
                  <p className="text-sm text-[var(--domain-rose)]">Could not load git churn.</p>
                  <ShadcnButton variant="outline" size="sm" onClick={retryChurn}>
                    Retry churn
                  </ShadcnButton>
                </div>
              )}
              {churn.status === 'ready' && hotspots.length === 0 && (
                <p className="p-5 text-sm text-[var(--text-secondary)]">
                  No git churn history detected for this repository.
                </p>
              )}
              {churn.status === 'ready' && hotspots.length > 0 && (
                <div className="space-y-3.5 p-5">
                  {hotspots.map((h) => {
                    const commits = h.total_commits || 0;
                    const pct = commits > 0 ? Math.max(8, Math.round((commits / maxChurn) * 100)) : 0;
                    return (
                      <button
                        key={h.file_path}
                        type="button"
                        onClick={() => onFocusFileInGraph(h.relative_path || h.file_path)}
                        className="group w-full cursor-pointer space-y-1.5 text-left"
                      >
                        <div className="flex items-center justify-between gap-2 font-mono text-xs">
                          <span className="truncate transition-colors group-hover:text-[var(--domain-amber)]">
                            {h.relative_path || h.file_path}
                          </span>
                          <span className="shrink-0 tabular-nums text-[var(--text-secondary)]">
                            {commits}
                          </span>
                        </div>
                        <div
                          style={{ backgroundColor: 'var(--bg-inset)' }}
                          className="h-1.5 overflow-hidden rounded-full"
                        >
                          <div
                            style={{ width: `${pct}%`, backgroundColor: 'var(--domain-amber)' }}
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
                className="flex items-center justify-between border-b px-5 py-3.5"
              >
                <div className="flex items-center gap-2">
                  <Bookmark className="size-4" style={{ color: 'var(--domain-emerald)' }} />
                  <h2 className="text-sm font-semibold">Repository memory</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('memory')}
                  style={{ color: 'var(--domain-emerald)' }}
                  className="cursor-pointer text-sm font-medium hover:underline"
                >
                  Open Vault →
                </button>
              </div>
              {memoryList.length === 0 ? (
                <p className="p-5 text-sm text-[var(--text-secondary)]">
                  No memories recorded yet. Open Vault to auto-mine decisions.
                </p>
              ) : (
                <div style={{ borderColor: 'var(--border-subtle)' }} className="divide-y">
                  {memoryList.slice(0, 3).map((m) => (
                    <div
                      key={m.id}
                      style={{
                        borderColor: 'var(--border-subtle)',
                        borderLeftColor: 'var(--domain-emerald)',
                      }}
                      className="space-y-1 border-l-3 px-5 py-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{m.title}</span>
                        <span
                          style={{
                            backgroundColor: 'var(--domain-emerald-soft)',
                            color: 'var(--domain-emerald)',
                          }}
                          className="shrink-0 rounded px-2 py-0.5 font-mono text-xs"
                        >
                          {m.memory_type}
                        </span>
                      </div>
                      <p className="line-clamp-1 text-sm text-[var(--text-secondary)]">
                        {m.content}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </SpotlightCard>
          </FadeContent>

          {/* Right 7 Cols: Priority Findings */}
          <FadeContent delayMs={160} className="lg:col-span-7">
            <SpotlightCard spotlightColor="rgba(244, 63, 94, 0.08)">
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3.5"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="size-4" style={{ color: 'var(--domain-rose)' }} />
                  <h2 className="text-sm font-semibold">Priority findings</h2>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectWorkspace('analysts')}
                  style={{ color: 'var(--domain-violet)' }}
                  className="inline-flex cursor-pointer items-center gap-1 text-sm font-medium hover:underline"
                >
                  Open Analysts <ArrowRight className="size-3.5" />
                </button>
              </div>

              {audit.status === 'loading' && (
                <p role="status" className="p-5 text-sm text-[var(--text-secondary)]">
                  Running the repository audit…
                </p>
              )}
              {audit.status === 'error' && (
                <div className="space-y-3 p-5" role="alert">
                  <p className="text-sm text-[var(--domain-rose)]">{audit.message}</p>
                  <ShadcnButton variant="outline" size="sm" onClick={onRetryAudit}>
                    Retry audit
                  </ShadcnButton>
                </div>
              )}
              {report &&
                (report.top_blockers.length > 0 ? (
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {report.top_blockers.slice(0, 6).map((finding) => {
                      const sevColor =
                        finding.severity === 'critical'
                          ? 'var(--domain-rose)'
                          : finding.severity === 'high'
                          ? 'var(--domain-amber)'
                          : 'var(--domain-blue)';
                      const sevSoft =
                        finding.severity === 'critical'
                          ? 'var(--domain-rose-soft)'
                          : finding.severity === 'high'
                          ? 'var(--domain-amber-soft)'
                          : 'var(--domain-blue-soft)';
                      return (
                        <li
                          key={finding.id}
                          style={{ borderLeftColor: sevColor }}
                          className="flex items-start justify-between gap-3 border-l-3 px-5 py-3.5 transition-colors hover:bg-[var(--bg-surface-hover)]"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                style={{ backgroundColor: sevSoft, color: sevColor }}
                                className="shrink-0 rounded px-2 py-0.5 font-mono text-xs font-medium"
                              >
                                {finding.severity}
                              </span>
                              <h3 className="text-sm font-medium">{finding.title}</h3>
                            </div>
                            <p className="line-clamp-2 text-sm text-[var(--text-secondary)]">
                              {finding.description}
                            </p>
                          </div>
                          {finding.relative_path && (
                            <button
                              type="button"
                              onClick={() => onFocusFileInGraph(finding.relative_path!)}
                              style={{
                                backgroundColor: 'var(--bg-inset)',
                                borderColor: 'var(--border-default)',
                                color: 'var(--domain-blue)',
                              }}
                              className="shrink-0 cursor-pointer rounded-md border px-2.5 py-1 font-mono text-xs transition-colors hover:border-[var(--domain-blue)]"
                            >
                              {finding.relative_path}
                            </button>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="p-5 text-sm text-[var(--text-secondary)]">
                    No priority blockers reported across the 5 specialists.
                  </p>
                ))}
            </SpotlightCard>
          </FadeContent>
        </div>
      </div>
    </div>
  );
}
