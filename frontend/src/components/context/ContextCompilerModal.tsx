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
} from 'lucide-react';
import type {
  CompiledContextPackage,
  ContextTaskType,
  FusionMethod,
} from '../../types';
import { compileContextPackage } from '../../services/api';
import { UltimateModal } from '../common/UltimateModal';
import { StatusBadge } from '../ui/StatusBadge';

interface ContextCompilerModalProps {
  isOpen: boolean;
  onClose: () => void;
  inline?: boolean;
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
  { label: 'Example: add OAuth', task: 'Add OAuth authentication alongside existing token verification' },
  { label: 'Example: refactor services', task: 'Refactor the core service layer to reduce tight coupling' },
];

export const ContextCompilerModal: React.FC<ContextCompilerModalProps> = ({
  isOpen,
  onClose,
  inline = false,
}) => {
  const [task, setTask] = useState('');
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
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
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
      if (reqId === compileReqIdRef.current) setIsLoading(false);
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
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Clipboard write failed. Please copy from the Markdown tab manually.');
    }
  };

  return (
    <UltimateModal
      isOpen={isOpen}
      onClose={onClose}
      inline={inline}
      title="Context Compiler"
      subtitle="Compile minimal, architecture-grounded, token-budgeted context packs for AI coding agents"
      icon={<Layers className="w-4 h-4" />}
      headerActions={
        pkg && (
          <button
            type="button"
            onClick={handleCopyMarkdown}
            style={{
              backgroundColor: 'var(--cta-bg)',
              color: 'var(--cta-text)',
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied Pack' : 'Copy Agent Pack'}
          </button>
        )
      }
    >
      {/* Asymmetrical 4 / 8 Studio Split */}
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-4 p-4 sm:p-6 xl:grid-cols-12">
        {/* Left 4 cols: Sticky Compiler Controls Rail */}
        <form
          onSubmit={handleCompile}
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
          }}
          className="xl:col-span-5 rounded-lg border p-4 space-y-4"
        >
          <div className="space-y-2">
            <label htmlFor="cc-task-input" className="block text-xs font-semibold">
              Engineering task
            </label>
            <textarea
              id="cc-task-input"
              rows={3}
              value={task}
              onChange={(e) => setTask(e.target.value)}
              placeholder="Describe the change you want to make"
              style={{
                backgroundColor: 'var(--bg-inset)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
              className="nous-input w-full leading-relaxed"
            />
            <div className="flex flex-wrap gap-1.5">
              {STARTER_TASKS.map(({ label, task: example }) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => setTask(example)}
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                  className="rounded border px-2 py-1 text-left text-xs hover:text-[var(--text-primary)]"
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span
              style={{ color: 'var(--text-muted)' }}
              className="block text-[10px] font-mono uppercase tracking-wider"
            >
              Task Profile
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {TASK_TYPES.map((t) => {
                const active = taskType === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setTaskType(t.id)}
                    title={t.hint}
                    style={{
                      backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-inset)',
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                    className="px-2.5 py-1.5 rounded-md border text-xs font-medium text-left transition-colors cursor-pointer"
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label
                htmlFor="cc-budget"
                style={{ color: 'var(--text-muted)' }}
                className="text-[10px] font-mono uppercase tracking-wider"
              >
                Token Budget Cap
              </label>
              <span
                style={{ color: 'var(--accent-primary)' }}
                className="text-xs font-mono font-semibold tabular-nums"
              >
                {tokenBudget.toLocaleString()} tok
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
            <div
              style={{ color: 'var(--text-muted)' }}
              className="flex justify-between text-[10px] font-mono"
            >
              <span>1k</span>
              <span>8k</span>
              <span>24k</span>
            </div>
          </div>

          <details className="rounded-md border border-[var(--border-subtle)] p-3">
            <summary className="cursor-pointer text-sm font-medium">Advanced</summary>
            <div className="mt-3 space-y-3">
              <div className="space-y-2">
                <span
                  style={{ color: 'var(--text-muted)' }}
                  className="block text-[10px] font-mono uppercase tracking-wider"
                >
                  Fusion Ranker
                </span>
                <div className="flex gap-1.5">
                  {(['rrf', 'linear', 'lexical'] as FusionMethod[]).map((m) => {
                    const active = fusionMethod === m;
                    return (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setFusionMethod(m)}
                        style={{
                          backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-inset)',
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        }}
                        className="flex-1 py-1.5 rounded-md border text-[11px] font-mono uppercase cursor-pointer"
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="cc-focus-files"
                  style={{ color: 'var(--text-muted)' }}
                  className="block text-[10px] font-mono uppercase tracking-wider"
                >
                  Focus Files (optional)
                </label>
                <input
                  id="cc-focus-files"
                  type="text"
                  value={focusFilesInput}
                  onChange={(e) => setFocusFilesInput(e.target.value)}
                  placeholder="auth/service.py, auth/jwt_utils.py"
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                  className="w-full rounded-md border px-3 py-1.5 text-xs font-mono focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

            </div>
          </details>

          <button
            type="submit"
            disabled={isLoading || !task.trim()}
            className="nous-button nous-button-primary w-full"
          >
            {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {isLoading ? 'Compiling Pack...' : 'Compile Context Pack'}
          </button>
        </form>

        {/* Right 8 cols: Asymmetrical Telemetry & Output Stage */}
        <div className="xl:col-span-7 min-w-0 space-y-5">
          {error && (
            <div
              style={{
                backgroundColor: 'var(--status-block-bg)',
                borderColor: 'var(--status-block)',
                color: 'var(--status-block)',
              }}
              className="p-3.5 rounded-md border text-xs"
            >
              {error}
            </div>
          )}

          {!pkg ? (
            <div
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              className="p-10 rounded-lg border border-dashed text-left space-y-2"
            >
              <div className="text-sm font-semibold">No context pack compiled yet</div>
              <p style={{ color: 'var(--text-secondary)' }} className="text-xs max-w-md leading-relaxed">
                Configure your task, profile, and token budget on the left rail, then compile to inspect exact token savings and copy the ready-to-paste agent prompt.
              </p>
            </div>
          ) : (
            <>
              {/* Asymmetrical Telemetry Strip (dominant compression figure left + ledger right) */}
              <div
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-default)',
                }}
                className="rounded-lg border p-5 grid grid-cols-1 sm:grid-cols-12 gap-5 items-center"
              >
                <div className="sm:col-span-5 flex items-baseline gap-3">
                  <span
                    style={{ color: 'var(--accent-primary)' }}
                    className="text-4xl font-mono font-bold tabular-nums leading-none"
                  >
                    {pkg.budget_report.compression_ratio}x
                  </span>
                  <div className="space-y-0.5">
                    <StatusBadge tone="pass">
                      {pkg.budget_report.tokens_saved_pct}% saved
                    </StatusBadge>
                    <div style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono">
                      {pkg.elapsed_ms} ms
                    </div>
                  </div>
                </div>

                <div
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="sm:col-span-7 sm:border-l sm:pl-5 grid grid-cols-3 gap-3 font-mono"
                >
                  <div>
                    <div style={{ color: 'var(--text-muted)' }} className="text-[10px] uppercase">
                      Raw Repo
                    </div>
                    <div className="text-sm font-semibold tabular-nums mt-0.5">
                      {pkg.budget_report.raw_repo_tokens.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)' }} className="text-[10px] uppercase">
                      Compiled
                    </div>
                    <div className="text-sm font-semibold tabular-nums mt-0.5">
                      {pkg.budget_report.compiled_tokens.toLocaleString()}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'var(--text-muted)' }} className="text-[10px] uppercase">
                      Included
                    </div>
                    <div className="text-sm font-semibold tabular-nums mt-0.5">
                      {pkg.relevant_files.length}f · {pkg.memories.length}m
                    </div>
                  </div>
                </div>
              </div>

              {/* Output Mode Tabs */}
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="flex items-center gap-1 border-b"
              >
                {[
                  { id: 'breakdown' as const, label: `Structured Sections (${pkg.sections.length})` },
                  { id: 'markdown' as const, label: 'Compiled Markdown Prompt' },
                ].map((t) => {
                  const active = viewTab === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setViewTab(t.id)}
                      style={{
                        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                        borderBottomColor: active ? 'var(--accent-primary)' : 'transparent',
                      }}
                      className="px-3 py-2 text-xs font-medium border-b-2 -mb-px cursor-pointer"
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              {viewTab === 'breakdown' ? (
                <div className="space-y-3">
                  {pkg.sections.map((sec) => {
                    const pct = Math.min(
                      100,
                      Math.round((sec.used_tokens / Math.max(sec.allocated_budget, 1)) * 100)
                    );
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
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                        className="p-4 rounded-lg border space-y-2.5"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <Icon className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                            <h3 className="text-xs font-semibold">{sec.title}</h3>
                          </div>
                          <span
                            style={{ color: 'var(--text-muted)' }}
                            className="text-[11px] font-mono tabular-nums"
                          >
                            {sec.used_tokens} / {sec.allocated_budget} tok
                          </span>
                        </div>
                        <div
                          style={{ backgroundColor: 'var(--bg-inset)' }}
                          className="h-1 rounded-full overflow-hidden"
                        >
                          <div
                            style={{ width: `${pct}%`, backgroundColor: 'var(--accent-primary)' }}
                            className="h-full"
                          />
                        </div>
                        <pre
                          style={{
                            backgroundColor: 'var(--bg-inset)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                          className="text-[11px] font-mono border rounded-md p-3 overflow-x-auto max-h-48 whitespace-pre-wrap"
                        >
                          {sec.content_markdown}
                        </pre>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <pre
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  className="text-xs font-mono border rounded-lg p-4 overflow-x-auto max-h-[60vh] whitespace-pre-wrap"
                >
                  {pkg.compiled_markdown}
                </pre>
              )}
            </>
          )}
        </div>
      </div>
    </UltimateModal>
  );
};
