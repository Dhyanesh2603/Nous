import { useEffect, useState } from 'react';
import { ArrowRight, Layers, Network } from 'lucide-react';
import type { GraphSummary } from '../../types';
import { fetchFrameworkOverview, fetchGitChurnReport, fetchMemories, getRetrievalIndexStatus } from '../../services/api';
import { auditStatusLabel } from '../../hooks/useRepositoryAudit';
import type { AuditState } from '../../hooks/useRepositoryAudit';
import { StatusBadge } from '../ui/StatusBadge';
import type { WorkspaceId } from '../ui/AppShell';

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
    load().then((data) => {
      if (current) setState({ status: 'ready', data });
    }, () => {
      if (current) setState({ status: 'error' });
    });
    return () => { current = false; };
  }, [load, revision]);

  function retry() {
    setState({ status: 'loading' });
    setRevision((value) => value + 1);
  }

  return { state, retry };
}

const section = 'min-w-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)]';
const heading = 'flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3';
const action = 'rounded text-sm font-medium text-[var(--accent-primary)] hover:underline';

export function PulseHome({
  currentRepoPath, summary, audit, onRetryAudit, onSelectWorkspace, onFocusFileInGraph, onOpenSearch,
}: PulseHomeProps) {
  const { state: stack } = useOverviewResource(fetchFrameworkOverview);
  const { state: churn, retry: retryChurn } = useOverviewResource(fetchGitChurnReport);
  const { state: index, retry: retryIndex } = useOverviewResource(getRetrievalIndexStatus);
  const { state: memories } = useOverviewResource(fetchMemories);
  const frameworks = stack.status === 'ready' ? stack.data.detected_frameworks : [];
  const report = audit.status === 'ready' ? audit.report : undefined;
  const verdict = report?.ship_verdict;
  const tone = verdict === 'PASS' ? 'pass' : verdict === 'BLOCK' ? 'block' : verdict === 'WARN' ? 'warn' : 'neutral';
  const hotspots = churn.status === 'ready'
    ? [...churn.data.files].sort((a, b) => b.total_commits - a.total_commits).slice(0, 5)
    : [];
  const repoName = currentRepoPath?.split(/[/\\\\]/).filter(Boolean).pop() || 'Repository';

  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <div className="mx-auto max-w-6xl space-y-5 p-4 sm:p-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight break-words">{repoName}</h1>
            {currentRepoPath && <p title={currentRepoPath} className="mt-1 truncate font-mono text-xs text-[var(--text-secondary)]">{currentRepoPath}</p>}
            {frameworks.length > 0 && stack.status === 'ready' && (
              <details className="mt-2 text-xs text-[var(--text-secondary)]">
                <summary className="w-fit cursor-pointer rounded">
                  {frameworks.slice(0, 2).join(' · ')}{frameworks.length > 2 && ' · +' + (frameworks.length - 2)}
                </summary>
                <ul className="mt-2 space-y-1 break-words">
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
          <div className="flex flex-wrap gap-2">
            <button type="button" className="nous-button" onClick={() => onSelectWorkspace('graph')}>
              <Network className="size-4" /> Open graph
            </button>
            <button type="button" className="nous-button nous-button-primary" onClick={() => onSelectWorkspace('context')}>
              <Layers className="size-4" /> Compile context
            </button>
          </div>
        </header>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <section className={section + ' p-4'} aria-label="Repository health">
            <h2 className="text-sm font-semibold">Ship verdict</h2>
            <div aria-live="polite" className="mt-2 flex items-center gap-2">
              {report && <span className="text-2xl font-semibold">{report.overall_grade}</span>}
              <StatusBadge tone={tone}>{auditStatusLabel(audit)}</StatusBadge>
            </div>
            {report && <p className="mt-1 text-xs text-[var(--text-secondary)]">{report.overall_score}/100 · {report.critical_count} critical · {report.high_count} high</p>}
          </section>
          <section className={section + ' p-4'}>
            <h2 className="text-sm font-semibold">Indexed code</h2>
            {summary ? (
              <p className="mt-2 text-sm tabular-nums text-[var(--text-secondary)]">
                <strong className="text-[var(--text-primary)]">{summary.total_files.toLocaleString()}</strong> files ·{' '}
                <strong className="text-[var(--text-primary)]">{summary.total_symbols.toLocaleString()}</strong> symbols
              </p>
            ) : <p className="mt-2 text-sm text-[var(--text-secondary)]">Waiting for graph totals</p>}
          </section>
          <section className={section + ' p-4'}>
            <h2 className="text-sm font-semibold">Search index</h2>
            <div className="mt-2 text-sm text-[var(--text-secondary)]">
              {index.status === 'loading' && <span role="status">Checking index…</span>}
              {index.status === 'ready' && (
                <button type="button" className={action} onClick={onOpenSearch}>
                  {index.data.live_doc_count === 0 ? 'No indexed documents' : index.data.live_doc_count.toLocaleString() + ' documents'}
                </button>
              )}
              {index.status === 'error' && (
                <>Unavailable <button type="button" className={action} onClick={retryIndex}>Retry index status</button></>
              )}
            </div>
          </section>
          <section className={section + ' p-4'}>
            <h2 className="text-sm font-semibold">Repository memory</h2>
            <button type="button" className={action + ' mt-2'} onClick={() => onSelectWorkspace('memory')}>
              {memories.status === 'ready' ? (memories.data.memories?.length ?? 0) + ' records' : 'Open memory'}
            </button>
          </section>
        </div>

        <div className="grid items-start gap-4 xl:grid-cols-[3fr_2fr]">
          <section className={section}>
            <div className={heading}>
              <h2 className="text-sm font-semibold">Priority findings</h2>
              <button type="button" onClick={() => onSelectWorkspace('analysts')} className={action + ' flex items-center gap-1'}>
                Open Analysts <ArrowRight className="size-3.5" />
              </button>
            </div>
            {audit.status === 'loading' && <p role="status" className="p-4 text-sm text-[var(--text-secondary)]">Running the repository audit…</p>}
            {audit.status === 'error' && (
              <div className="space-y-2 p-4" role="alert">
                <p className="text-sm text-[var(--status-block)]">{audit.message}</p>
                <button type="button" className="nous-button" onClick={onRetryAudit}>Retry audit</button>
              </div>
            )}
            {report && (report.top_blockers.length > 0 ? (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {report.top_blockers.slice(0, 5).map((finding) => (
                  <li key={finding.id} className="space-y-1.5 p-4">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={finding.severity === 'critical' ? 'block' : 'warn'}>{finding.severity}</StatusBadge>
                      <h3 className="text-sm font-medium">{finding.title}</h3>
                    </div>
                    <p className="break-words text-sm text-[var(--text-secondary)]">{finding.description}</p>
                    {finding.relative_path && (
                      <button type="button" className={action + ' break-all text-left font-mono text-xs'}
                        onClick={() => onFocusFileInGraph(finding.relative_path!)}>
                        {finding.relative_path}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            ) : <p className="p-4 text-sm text-[var(--text-secondary)]">No critical or high findings.</p>)}
          </section>

          <section className={section}>
            <div className={heading}><h2 className="text-sm font-semibold">Most active files</h2></div>
            {churn.status === 'loading' && <p role="status" className="p-4 text-sm text-[var(--text-secondary)]">Loading Git history…</p>}
            {churn.status === 'error' && (
              <div className="p-4 text-sm text-[var(--text-secondary)]">
                Git history unavailable. <button type="button" className={action} onClick={retryChurn}>Retry Git history</button>
              </div>
            )}
            {churn.status === 'ready' && (hotspots.length ? (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {hotspots.map((file) => (
                  <li key={file.file_path}>
                    <button type="button" title={file.relative_path || file.file_path}
                      onClick={() => onFocusFileInGraph(file.relative_path || file.file_path)}
                      className="flex w-full items-start justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--bg-surface-hover)] focus-visible:outline-offset-[-2px]">
                      <span className="min-w-0 break-all font-mono text-xs">{file.relative_path || file.file_path}</span>
                      <span className="shrink-0 text-xs text-[var(--text-secondary)]">{file.total_commits} commits</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : <p className="p-4 text-sm text-[var(--text-secondary)]">No Git activity for this repository.</p>)}
          </section>
        </div>
      </div>
    </div>
  );
}
