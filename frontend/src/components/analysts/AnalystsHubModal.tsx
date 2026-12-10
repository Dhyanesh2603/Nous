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
  AlertTriangle,
  CheckCircle2,
  XCircle,
  BookmarkPlus,
} from 'lucide-react';
import type { AnalystName, AnalystsHubReport, ShipVerdict } from '../../types';
import { createMemory, runAutonomousAnalysts } from '../../services/api';
import { UltimateModal } from '../common/UltimateModal';

interface AnalystsHubModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ANALYST_ICONS: Record<AnalystName, React.ComponentType<{ className?: string }>> = {
  architecture: Compass,
  security: ShieldAlert,
  performance: Gauge,
  refactoring: Wrench,
  testing: TestTube2,
};

const VERDICT_STYLE: Record<ShipVerdict, { bg: string; text: string; icon: React.ComponentType<{ className?: string }> }> = {
  PASS: { bg: 'bg-emerald-500/15 border-emerald-500/40', text: 'text-emerald-300', icon: CheckCircle2 },
  WARN: { bg: 'bg-amber-500/15 border-amber-500/40', text: 'text-amber-300', icon: AlertTriangle },
  BLOCK: { bg: 'bg-rose-500/15 border-rose-500/40', text: 'text-rose-300', icon: XCircle },
};

const SEV_BADGE: Record<string, string> = {
  critical: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
  high: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  medium: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35',
  low: 'bg-slate-800 text-slate-300 border-slate-700',
};

export const AnalystsHubModal: React.FC<AnalystsHubModalProps> = ({ isOpen, onClose }) => {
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
      const scopeFiles = scopeInput.split(',').map((s) => s.trim()).filter(Boolean);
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
      if (reqId === runReqIdRef.current) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    if (isOpen && !report) {
      executeRun(false);
    }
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

  return (
    <UltimateModal
      isOpen={isOpen}
      onClose={onClose}
      title="Autonomous Software Analysts Hub"
      subtitle="Coordinated 5-specialist review: Architecture · Security · Performance · Refactoring · Testing"
      badge="Phase 11 · Multi-Analyst"
      icon={<ShieldCheck className="w-5 h-5 text-emerald-400" />}
    >
      <div className="p-6 space-y-5">
        {/* Run Controls */}
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between p-4 rounded-xl bg-slate-900/75 border border-slate-800">
          <div className="flex-1 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
            <input
              type="text"
              value={scopeInput}
              onChange={(e) => setScopeInput(e.target.value)}
              placeholder="Optional scope files (comma-separated, leave blank for full repo)"
              className="flex-1 bg-slate-950 border border-slate-800 rounded-lg px-3 py-2 text-xs font-mono text-slate-200 placeholder-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={recordToMemory}
                onChange={(e) => setRecordToMemory(e.target.checked)}
                className="rounded border-slate-700"
              />
              Persist blockers to Memory
            </label>
          </div>
          <button
            type="button"
            onClick={() => executeRun(recordToMemory)}
            disabled={isLoading}
            className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold bg-gradient-to-r from-emerald-500 to-cyan-500 text-slate-950 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
            {isLoading ? 'Running 5 Analysts...' : 'Run Full Audit'}
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-300 text-xs">
            {error}
          </div>
        )}

        {report && (
          <>
            {/* Verdict Banner */}
            {(() => {
              const vs = VERDICT_STYLE[report.ship_verdict];
              const VerdictIcon = vs.icon;
              return (
                <div className={`p-4 rounded-xl border flex flex-wrap items-center justify-between gap-4 ${vs.bg}`}>
                  <div className="flex items-center gap-3">
                    <VerdictIcon className={`w-7 h-7 ${vs.text}`} />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`text-sm font-extrabold tracking-wide ${vs.text}`}>
                          SHIP VERDICT: {report.ship_verdict}
                        </span>
                        <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-950/70 text-slate-200">
                          Grade {report.overall_grade} ({report.overall_score}/100)
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 mt-0.5">
                        {report.total_findings} total findings ({report.critical_count} critical, {report.high_count} high) ·{' '}
                        {report.scope_mode === 'scoped' ? `Scoped to ${report.scope_files.length} file(s)` : 'Full repository'} ·{' '}
                        {report.elapsed_ms} ms
                        {report.memories_recorded > 0 && ` · ${report.memories_recorded} saved to Memory`}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })()}

            {/* 5 Specialist Scorecard Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {report.analysts.map((a) => {
                const Icon = ANALYST_ICONS[a.analyst];
                const isSelected = selectedAnalyst === a.analyst;
                return (
                  <button
                    key={a.analyst}
                    type="button"
                    onClick={() => setSelectedAnalyst(isSelected ? 'all' : a.analyst)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-cyan-500/15 border-cyan-500/50'
                        : 'bg-slate-900/75 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <Icon className="w-4 h-4 text-cyan-400" />
                      <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${VERDICT_STYLE[a.status].bg} ${VERDICT_STYLE[a.status].text}`}>
                        {a.status}
                      </span>
                    </div>
                    <div className="text-xs font-bold text-slate-100">{a.display_name.replace(' Analyst', '')}</div>
                    <div className="flex items-baseline gap-1.5 mt-1">
                      <span className="text-lg font-mono font-extrabold text-slate-50">{a.score}</span>
                      <span className="text-[11px] font-mono text-slate-400">Grade {a.grade}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {a.findings_count} {a.findings_count === 1 ? 'finding' : 'findings'} · {a.elapsed_ms}ms
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Findings Stream */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {selectedAnalyst === 'all' ? 'All Findings' : `${selectedAnalyst} Findings`} ({visibleFindings.length})
                </h2>
                {selectedAnalyst !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedAnalyst('all')}
                    className="text-xs text-cyan-400 hover:underline cursor-pointer"
                  >
                    Show all 5 analysts
                  </button>
                )}
              </div>

              {visibleFindings.length === 0 ? (
                <div className="p-8 text-center rounded-xl bg-slate-900/50 border border-slate-800 text-xs text-slate-400">
                  Zero findings in this view — looking clean!
                </div>
              ) : (
                <div className="space-y-2">
                  {visibleFindings.slice(0, 40).map((f) => {
                    const saved = savedFindingIds.has(f.id);
                    return (
                      <div
                        key={`${f.analyst}-${f.id}`}
                        className="p-3.5 rounded-xl bg-slate-900/75 border border-slate-800/90 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase font-bold border ${SEV_BADGE[f.severity]}`}>
                              {f.severity}
                            </span>
                            <span className="text-[10px] font-mono uppercase px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                              {f.analyst}
                            </span>
                            <span className="text-xs font-bold text-slate-100">{f.title}</span>
                          </div>
                          <p className="text-xs text-slate-300">{f.description}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px]">
                            {f.relative_path && (
                              <span className="font-mono text-cyan-300">
                                {f.relative_path}
                                {f.line_number ? `:${f.line_number}` : ''}
                              </span>
                            )}
                            {f.remediation && (
                              <span className="text-slate-400">Fix: {f.remediation}</span>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleSaveFinding(f)}
                          disabled={saved}
                          title="Save finding to Repository Memory"
                          className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium border shrink-0 transition-colors cursor-pointer ${
                            saved
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                              : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-cyan-500/40 hover:text-cyan-300'
                          }`}
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          {saved ? 'Saved' : 'Remember'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </UltimateModal>
  );
};
