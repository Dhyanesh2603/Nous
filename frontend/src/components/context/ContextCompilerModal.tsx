import React, { useEffect, useRef, useState } from 'react';
import {
  Layers,
  Sparkles,
  Copy,
  Check,
  Loader2,
  FileCode,
  ShieldAlert,
  Bookmark,
  TestTube2,
  GitBranch,
  Gauge,
} from 'lucide-react';
import type {
  CompiledContextPackage,
  ContextTaskType,
  FusionMethod,
} from '../../types';
import { compileContextPackage } from '../../services/api';
import { UltimateModal } from '../common/UltimateModal';

interface ContextCompilerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TASK_TYPES: Array<{ id: ContextTaskType; label: string; hint: string }> = [
  { id: 'feature', label: 'Feature', hint: 'Modules, AST chunks & integration points' },
  { id: 'bugfix', label: 'Bugfix', hint: 'Call chains, bug history & regression tests' },
  { id: 'refactor', label: 'Refactor', hint: 'Callers/callees, cycles & blast radius' },
  { id: 'migration', label: 'Migration', hint: 'Boundaries, contracts & ADR history' },
  { id: 'debug', label: 'Debug', hint: 'Dense code bodies & legacy flags' },
  { id: 'security', label: 'Security', hint: 'SAST guardrails, sinks & auth boundaries' },
];

const STARTER_TASKS = [
  'Add OAuth authentication alongside existing token verification',
  'Refactor core service layer to reduce tight coupling',
  'Audit authentication and data handling for security vulnerabilities',
  'Debug request processing pipeline and trace downstream callers',
];

export const ContextCompilerModal: React.FC<ContextCompilerModalProps> = ({
  isOpen,
  onClose,
}) => {
  const [task, setTask] = useState(STARTER_TASKS[0]);
  const [taskType, setTaskType] = useState<ContextTaskType>('feature');
  const [tokenBudget, setTokenBudget] = useState(6000);
  const [fusionMethod, setFusionMethod] = useState<FusionMethod>('rrf');
  const [focusFilesInput, setFocusFilesInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pkg, setPkg] = useState<CompiledContextPackage | null>(null);
  const [viewTab, setViewTab] = useState<'breakdown' | 'markdown'>('breakdown');
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const compileReqIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCompile = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!task.trim()) return;
    const reqId = ++compileReqIdRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const focusFiles = focusFilesInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await compileContextPackage({
        task: task.trim(),
        task_type: taskType,
        token_budget: tokenBudget,
        focus_files: focusFiles,
        fusion_method: fusionMethod,
      });
      if (reqId !== compileReqIdRef.current) return;
      setPkg(res);
    } catch (err: any) {
      if (reqId !== compileReqIdRef.current) return;
      setError(err?.response?.data?.detail || 'Failed to compile context package.');
    } finally {
      if (reqId === compileReqIdRef.current) {
        setIsLoading(false);
      }
    }
  };

  const handleCopyMarkdown = async () => {
    if (!pkg?.compiled_markdown) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(pkg.compiled_markdown);
      } else {
        const ta = document.createElement('textarea');
        ta.value = pkg.compiled_markdown;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Clipboard write failed. Please copy the Markdown tab manually.');
    }
  };

  return (
    <UltimateModal
      isOpen={isOpen}
      onClose={onClose}
      title="Context Compiler Studio"
      subtitle="Compile minimal, architecture-grounded, token-budgeted context packs for AI coding agents"
      badge="Phase 9 · Core Engine"
      icon={<Layers className="w-5 h-5 text-cyan-400" />}
      headerActions={
        pkg && (
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500/20 text-cyan-300 border border-cyan-500/40 hover:bg-cyan-500/30 transition-colors cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied Pack' : 'Copy Agent Pack'}
          </button>
        )
      }
    >
      <div className="p-6 space-y-5">
        {/* Compiler Controls */}
        <form onSubmit={handleCompile} className="space-y-4 bg-slate-900/70 border border-slate-800 rounded-xl p-4">
          <div>
            <label htmlFor="cc-task-input" className="block text-xs font-semibold text-slate-300 mb-1.5">
              Target Engineering Task
            </label>
            <div className="flex gap-2">
              <input
                id="cc-task-input"
                type="text"
                value={task}
                onChange={(e) => setTask(e.target.value)}
                placeholder="e.g. Add OAuth authentication without breaking existing sessions"
                className="flex-1 bg-slate-950 border border-slate-700/80 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-400"
              />
              <button
                type="submit"
                disabled={isLoading || !task.trim()}
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-gradient-to-r from-cyan-500 to-blue-600 text-slate-950 hover:from-cyan-400 hover:to-blue-500 disabled:opacity-50 transition-all cursor-pointer shrink-0"
              >
                {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                {isLoading ? 'Compiling...' : 'Compile Context'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {STARTER_TASKS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTask(st)}
                  className="text-[11px] px-2.5 py-1 rounded-md bg-slate-950/80 text-slate-400 border border-slate-800 hover:text-cyan-300 hover:border-cyan-500/40 transition-colors cursor-pointer"
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Task Type Selector + Budget Slider */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 pt-2 border-t border-slate-800/80">
            <div className="lg:col-span-6">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Task Profile
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {TASK_TYPES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTaskType(t.id)}
                    title={t.hint}
                    className={`px-2.5 py-2 rounded-lg text-xs font-medium border text-left transition-all cursor-pointer ${
                      taskType === t.id
                        ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/50'
                        : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="flex items-center justify-between mb-2">
                <label htmlFor="cc-budget" className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Token Budget Cap
                </label>
                <span className="text-xs font-mono font-bold text-cyan-300">
                  {tokenBudget.toLocaleString()} tokens
                </span>
              </div>
              <input
                id="cc-budget"
                type="range"
                min={1000}
                max={24000}
                step={500}
                value={tokenBudget}
                onChange={(e) => setTokenBudget(Number(e.target.value))}
                className="w-full cursor-pointer"
              />
              <div className="flex justify-between text-[10px] font-mono text-slate-500 mt-1">
                <span>1k (Ultra-tight)</span>
                <span>8k (Sweet spot)</span>
                <span>24k (Deep)</span>
              </div>
            </div>

            <div className="lg:col-span-2">
              <span className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-2">
                Fusion Ranker
              </span>
              <div className="flex flex-col gap-1">
                {(['rrf', 'linear', 'lexical'] as FusionMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setFusionMethod(m)}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono uppercase border transition-colors cursor-pointer ${
                      fusionMethod === m
                        ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/50'
                        : 'bg-slate-950/70 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="cc-focus-files" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
              Optional Focus Files (comma-separated relative paths)
            </label>
            <input
              id="cc-focus-files"
              type="text"
              value={focusFilesInput}
              onChange={(e) => setFocusFilesInput(e.target.value)}
              placeholder="e.g. auth/service.py, auth/jwt_utils.py"
              className="w-full bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-cyan-500"
            />
          </div>
        </form>

        {error && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-300 text-xs">
            {error}
          </div>
        )}

        {/* Compiled Results */}
        {pkg && (
          <div className="space-y-4">
            {/* Token Compression Telemetry Banner */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-xl bg-slate-900/80 border border-slate-800">
                <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
                  <Gauge className="w-3.5 h-3.5 text-slate-400" /> Raw Repository
                </div>
                <div className="text-xl font-bold font-mono text-slate-200 mt-1">
                  {pkg.budget_report.raw_repo_tokens.toLocaleString()}
                </div>
                <div className="text-[11px] text-slate-500">
                  tokens across {pkg.budget_report.raw_repo_files} files
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-cyan-500/10 border border-cyan-500/30">
                <div className="text-[11px] text-cyan-300 font-medium">Compiled Pack</div>
                <div className="text-xl font-bold font-mono text-cyan-200 mt-1">
                  {pkg.budget_report.compiled_tokens.toLocaleString()}
                </div>
                <div className="text-[11px] text-cyan-400/80">
                  within {pkg.budget_report.token_budget.toLocaleString()} cap · {pkg.elapsed_ms} ms
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30">
                <div className="text-[11px] text-emerald-300 font-medium">Tokens Saved</div>
                <div className="text-xl font-bold font-mono text-emerald-300 mt-1">
                  {pkg.budget_report.tokens_saved_pct}%
                </div>
                <div className="text-[11px] text-emerald-400/80">
                  {pkg.budget_report.tokens_saved > 0
                    ? `-${pkg.budget_report.tokens_saved.toLocaleString()} tokens eliminated`
                    : 'Compact repo — structured sections added'}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/30">
                <div className="text-[11px] text-indigo-300 font-medium">Compression Ratio</div>
                <div className="text-xl font-bold font-mono text-indigo-200 mt-1">
                  {pkg.budget_report.compression_ratio}x
                </div>
                <div className="text-[11px] text-indigo-400/80">
                  {pkg.relevant_files.length} files · {pkg.memories.length} memories · {pkg.risks.length} risks
                </div>
              </div>
            </div>

            {/* Output Tabs */}
            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setViewTab('breakdown')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    viewTab === 'breakdown'
                      ? 'bg-slate-800 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Structured Breakdown ({pkg.sections.length} Sections)
                </button>
                <button
                  type="button"
                  onClick={() => setViewTab('markdown')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    viewTab === 'markdown'
                      ? 'bg-slate-800 text-cyan-300'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Compiled Agent Prompt (Markdown)
                </button>
              </div>
            </div>

            {viewTab === 'breakdown' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {pkg.sections.map((sec) => {
                  const pct = Math.min(100, Math.round((sec.used_tokens / Math.max(sec.allocated_budget, 1)) * 100));
                  const Icon =
                    sec.name === 'primary_chunks'
                      ? FileCode
                      : sec.name === 'dependencies'
                      ? GitBranch
                      : sec.name === 'memories'
                      ? Bookmark
                      : sec.name === 'risks'
                      ? ShieldAlert
                      : sec.name === 'tests'
                      ? TestTube2
                      : Layers;
                  return (
                    <div
                      key={sec.name}
                      className="p-4 rounded-xl bg-slate-900/75 border border-slate-800 flex flex-col gap-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Icon className="w-4 h-4 text-cyan-400" />
                          <h2 className="text-xs font-bold text-slate-100">{sec.title}</h2>
                        </div>
                        <span className="text-[11px] font-mono text-slate-400">
                          {sec.used_tokens} / {sec.allocated_budget} tok
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full bg-gradient-to-r from-cyan-500 to-indigo-500"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <pre className="text-[11px] font-mono text-slate-300 bg-slate-950/90 border border-slate-800/80 rounded-lg p-3 overflow-x-auto max-h-48 whitespace-pre-wrap">
                        {sec.content_markdown}
                      </pre>
                    </div>
                  );
                })}
              </div>
            ) : (
              <pre className="text-xs font-mono text-slate-200 bg-slate-950 border border-slate-800 rounded-xl p-4 overflow-x-auto max-h-[46vh] whitespace-pre-wrap">
                {pkg.compiled_markdown}
              </pre>
            )}
          </div>
        )}
      </div>
    </UltimateModal>
  );
};
