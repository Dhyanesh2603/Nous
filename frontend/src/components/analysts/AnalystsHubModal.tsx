import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  ShieldAlert,
  Gauge,
  Wrench,
  TestTube2,
  Compass,
  Play,
  Loader2,
  BookmarkPlus,
} from 'lucide-react';
import type { AnalystName, AnalystsHubReport } from '../../types';
import { createMemory, runAutonomousAnalysts } from '../../services/api';
import { UltimateModal } from '../common/UltimateModal';
import { StatusBadge } from '../ui/StatusBadge';

interface AnalystsHubModalProps {
  isOpen: boolean;
  onClose: () => void;
  inline?: boolean;
}

const ANALYST_ICONS: Record<AnalystName, React.ComponentType<{ className?: string }>> = {
  architecture: Compass,
  security: ShieldAlert,
  performance: Gauge,
  refactoring: Wrench,
  testing: TestTube2,
};

export const AnalystsHubModal: React.FC<AnalystsHubModalProps> = ({
  isOpen,
  onClose,
  inline = false,
}) => {
  const [report, setReport] = useState<AnalystsHubReport | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [scopeInput, setScopeInput] = useState('');
  const [recordToMemory, setRecordToMemory] = useState(false);
  const [selectedAnalyst, setSelectedAnalyst] = useState<AnalystName | 'all'>('all');
  const [savedFindingIds, setSavedFindingIds] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const runReqIdRef = useRef(0);

  const executeRun = async (autoMem = recordToMemory) => {
    const reqId = ++runReqIdRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const scopeFiles = scopeInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await runAutonomousAnalysts({
        scope_files: scopeFiles,
        record_to_memory: autoMem,
      });
      if (reqId !== runReqIdRef.current) return;
      setReport(res);
    } catch (err: any) {
      if (reqId !== runReqIdRef.current) return;
      setError(err?.response?.data?.detail || 'Failed to run autonomous analysts.');
    } finally {
      if (reqId === runReqIdRef.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && !report) executeRun(false);
  }, [isOpen]);

  const handleSaveFinding = async (finding: AnalystsHubReport['top_blockers'][number]) => {
    try {
      await createMemory({
        memory_type: finding.analyst === 'architecture' ? 'architecture' : 'development',
        title: `[${finding.analyst.toUpperCase()}] ${finding.title}`,
        content: finding.description,
        rationale: finding.remediation || 'Saved from Autonomous Analysts Hub.',
        linked_files: finding.relative_path ? [finding.relative_path] : [],
        linked_symbols: finding.symbol_name ? [finding.symbol_name] : [],
        tags: ['analyst', finding.analyst, finding.severity],
      });
      setSavedFindingIds((prev) => new Set(prev).add(finding.id));
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to save finding to Repository Memory.');
    }
  };

  const visibleFindings = report
    ? report.analysts
        .filter((a) => selectedAnalyst === 'all' || a.analyst === selectedAnalyst)
        .flatMap((a) => a.findings)
    : [];

  const verdictTone =
    report?.ship_verdict === 'PASS'
      ? 'pass'
      : report?.ship_verdict === 'BLOCK'
      ? 'block'
      : report?.ship_verdict === 'WARN'
      ? 'warn'
      : 'neutral';

  return (
    <UltimateModal
      isOpen={isOpen}
      onClose={onClose}
      inline={inline}
      title="Autonomous Software Analysts"
      subtitle="Coordinated 5-specialist audit across Architecture, Security, Performance, Refactoring, and Testing"
      badge="Multi-Analyst Hub"
      icon={<ShieldCheck className="w-4 h-4" />}
    >
      <div className="max-w-[1400px] mx-auto p-6 space-y-6">
        {/* Asymmetrical 5 / 7 Top Strip: Verdict Left + Scope & Run Controls Right */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
            }}
            className="lg:col-span-5 rounded-lg border p-5 flex items-center justify-between gap-4"
          >
            <div className="flex items-baseline gap-4">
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
                className="text-4xl font-mono font-bold tabular-nums leading-none"
              >
                {report ? report.overall_grade : '—'}
              </span>
              <div className="space-y-1">
                <StatusBadge tone={verdictTone}>
                  {report ? `VERDICT: ${report.ship_verdict}` : 'READY'}
                </StatusBadge>
                <div style={{ color: 'var(--text-secondary)' }} className="text-xs font-mono">
                  {report
                    ? `${report.overall_score}/100 · ${report.critical_count} crit · ${report.high_count} high`
                    : 'Run audit to compute score'}
                </div>
              </div>
            </div>
            {report && (
              <span style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono">
                {report.elapsed_ms} ms
              </span>
            )}
          </div>

          <div
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
            className="lg:col-span-7 rounded-lg border p-5 flex flex-col justify-center gap-3"
          >
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={scopeInput}
                onChange={(e) => setScopeInput(e.target.value)}
                placeholder="Optional scope files (comma-separated, blank = full repo)"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
                className="flex-1 rounded-md border px-3 py-2 text-xs font-mono focus:outline-none focus:border-[var(--accent-primary)]"
              />
              <button
                type="button"
                onClick={() => executeRun(recordToMemory)}
                disabled={isLoading}
                style={{
                  backgroundColor: 'var(--accent-primary)',
                  color: 'var(--text-inverse)',
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
              >
                {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                {isLoading ? 'Running...' : 'Run Audit'}
              </button>
            </div>
            <label
              style={{ color: 'var(--text-secondary)' }}
              className="inline-flex items-center gap-2 text-xs cursor-pointer"
            >
              <input
                type="checkbox"
                checked={recordToMemory}
                onChange={(e) => setRecordToMemory(e.target.checked)}
              />
              Persist critical & high blockers to Repository Memory
            </label>
          </div>
        </div>

        {error && (
          <div
            style={{
              backgroundColor: 'var(--status-block-bg)',
              borderColor: 'var(--status-block)',
              color: 'var(--status-block)',
            }}
            className="p-3 rounded-md border text-xs"
          >
            {error}
          </div>
        )}

        {/* Asymmetrical 4 / 8 Body: Vertical Specialist Rail Left + Findings Ledger Right */}
        {report && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 space-y-2">
              <button
                type="button"
                onClick={() => setSelectedAnalyst('all')}
                style={{
                  backgroundColor:
                    selectedAnalyst === 'all' ? 'var(--accent-primary-soft)' : 'var(--bg-surface)',
                  borderColor:
                    selectedAnalyst === 'all' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color:
                    selectedAnalyst === 'all' ? 'var(--accent-primary)' : 'var(--text-primary)',
                }}
                className="w-full px-3.5 py-2.5 rounded-lg border text-left flex items-center justify-between text-xs font-semibold cursor-pointer"
              >
                <span>All 5 Specialists</span>
                <span className="font-mono">{report.total_findings}</span>
              </button>

              {report.analysts.map((a) => {
                const Icon = ANALYST_ICONS[a.analyst];
                const active = selectedAnalyst === a.analyst;
                const statusTone =
                  a.status === 'PASS' ? 'pass' : a.status === 'BLOCK' ? 'block' : 'warn';
                return (
                  <button
                    key={a.analyst}
                    type="button"
                    onClick={() => setSelectedAnalyst(active ? 'all' : a.analyst)}
                    style={{
                      backgroundColor: active ? 'var(--bg-surface-hover)' : 'var(--bg-surface)',
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    }}
                    className="w-full p-3.5 rounded-lg border text-left space-y-2 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Icon className="w-3.5 h-3.5" />
                        <span className="text-xs font-semibold">
                          {a.display_name.replace(' Analyst', '')}
                        </span>
                      </div>
                      <StatusBadge tone={statusTone}>{a.status}</StatusBadge>
                    </div>
                    <div className="flex items-baseline justify-between font-mono text-xs">
                      <span>
                        <strong>{a.score}</strong>/100 · Grade {a.grade}
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>
                        {a.findings_count} findings
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-8 space-y-2.5">
              {visibleFindings.length === 0 ? (
                <div
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                  className="p-8 rounded-lg border text-xs"
                >
                  Zero findings in this specialist view.
                </div>
              ) : (
                visibleFindings.slice(0, 40).map((f) => {
                  const saved = savedFindingIds.has(f.id);
                  const sevTone =
                    f.severity === 'critical'
                      ? 'block'
                      : f.severity === 'high'
                      ? 'warn'
                      : f.severity === 'medium'
                      ? 'info'
                      : 'neutral';
                  return (
                    <div
                      key={`${f.analyst}-${f.id}`}
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                      className="p-4 rounded-lg border flex items-start justify-between gap-4"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <StatusBadge tone={sevTone}>{f.severity}</StatusBadge>
                          <StatusBadge tone="neutral">{f.analyst}</StatusBadge>
                          <span className="text-xs font-semibold">{f.title}</span>
                        </div>
                        <p style={{ color: 'var(--text-secondary)' }} className="text-xs leading-relaxed">
                          {f.description}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px]">
                          {f.relative_path && (
                            <span
                              style={{ color: 'var(--accent-primary)' }}
                              className="font-mono"
                            >
                              {f.relative_path}
                              {f.line_number ? `:${f.line_number}` : ''}
                            </span>
                          )}
                          {f.remediation && (
                            <span style={{ color: 'var(--text-muted)' }}>
                              Fix: {f.remediation}
                            </span>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleSaveFinding(f)}
                        disabled={saved}
                        style={{
                          backgroundColor: saved ? 'var(--status-pass-bg)' : 'var(--bg-inset)',
                          borderColor: saved ? 'var(--status-pass)' : 'var(--border-subtle)',
                          color: saved ? 'var(--status-pass)' : 'var(--text-secondary)',
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border text-[11px] font-medium shrink-0 cursor-pointer"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        {saved ? 'Saved' : 'Remember'}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>
    </UltimateModal>
  );
};
