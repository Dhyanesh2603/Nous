import React, { useState, useEffect } from 'react';
import type {
  ArchitectureSynthesisResponse,
  SynthesizedBlueprint,
  SynthesizedRule,
  ArchitectureFixPromptResponse,
} from '../../types';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  X,
  Sparkles,
  Copy,
  Check,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { generateBlueprintFixPrompt } from '../../services/api';
import { copyToClipboard } from '../../utils/clipboard';

interface ArchitectureVerificationDialogProps {
  isOpen: boolean;
  onClose: () => void;
  synthesis: ArchitectureSynthesisResponse | null;
  onConfirmBlueprint?: (blueprint: SynthesizedBlueprint) => void;
}

export const ArchitectureVerificationDialog: React.FC<ArchitectureVerificationDialogProps> = ({
  isOpen,
  onClose,
  synthesis,
  onConfirmBlueprint,
}) => {
  const [editedBlueprint, setEditedBlueprint] = useState<SynthesizedBlueprint | null>(
    synthesis ? synthesis.blueprint : null
  );
  const [lastToggledRule, setLastToggledRule] = useState<SynthesizedRule | null>(null);
  const [fixPromptData, setFixPromptData] = useState<ArchitectureFixPromptResponse | null>(null);
  const [isLoadingPrompt, setIsLoadingPrompt] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  useEffect(() => {
    if (synthesis?.blueprint) {
      setEditedBlueprint(synthesis.blueprint);
    }
  }, [synthesis]);

  if (!isOpen || !editedBlueprint) return null;

  const handleToggleRule = (ruleId: string) => {
    if (!editedBlueprint) return;
    const target = editedBlueprint.rules.find((r) => r.id === ruleId);
    if (!target) return;

    const nextRules = editedBlueprint.rules.map((r) =>
      r.id === ruleId ? { ...r, is_allowed: !r.is_allowed } : r
    );

    const updatedBlueprint: SynthesizedBlueprint = {
      ...editedBlueprint,
      rules: nextRules,
    };

    setEditedBlueprint(updatedBlueprint);
    setLastToggledRule({ ...target, is_allowed: !target.is_allowed });
    if (onConfirmBlueprint) {
      onConfirmBlueprint(updatedBlueprint);
    }
  };

  const handleGeneratePrompt = async () => {
    if (!editedBlueprint) return;
    setIsLoadingPrompt(true);
    try {
      const res = await generateBlueprintFixPrompt(editedBlueprint);
      setFixPromptData(res);
    } catch (err) {
      console.error('Failed to generate fix prompt:', err);
    } finally {
      setIsLoadingPrompt(false);
    }
  };

  const handleCopyPrompt = async () => {
    if (!fixPromptData?.prompt) return;
    const ok = await copyToClipboard(fixPromptData.prompt);
    if (ok) {
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    }
  };

  const allowedCount = editedBlueprint.rules.filter((r) => r.is_allowed).length;
  const forbiddenCount = editedBlueprint.rules.filter((r) => !r.is_allowed).length;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-5xl h-[88vh] flex flex-col shadow-2xl overflow-hidden font-sans">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-100">
                  Architecture Rule Customizer & Verification
                </h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                  Interactive Boundary Invariants
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Audit discovered architectural layers and toggle Allowed ↔ Forbidden dependency paths in real-time.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Top Summary Bar */}
        <div className="px-6 py-3 border-b border-slate-800/80 bg-slate-950/40 flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-3">
            <span className="text-slate-400">Discovered Layers:</span>
            <div className="flex items-center gap-1.5">
              {editedBlueprint.layers.map((l) => (
                <span
                  key={l.name}
                  className="px-2 py-0.5 rounded-md text-[10px] font-bold border"
                  style={{ backgroundColor: `${l.color}15`, color: l.color, borderColor: `${l.color}30` }}
                >
                  {l.name} ({l.files.length})
                </span>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-emerald-400 font-bold">{allowedCount} Allowed</span>
            <span className="text-slate-600">•</span>
            <span className="text-rose-400 font-bold">{forbiddenCount} Forbidden</span>
            <button
              onClick={handleGeneratePrompt}
              disabled={isLoadingPrompt}
              className="ml-2 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center gap-1.5 shadow-md shadow-emerald-950/50 transition disabled:opacity-50"
            >
              {isLoadingPrompt ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>Generate AI Fix Prompt</span>
            </button>
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Last Toggled Rule Impact Alert */}
          {lastToggledRule && (
            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-700/80 flex items-center justify-between gap-3 text-xs animate-in fade-in">
              <div className="flex items-center gap-2 font-mono">
                <span className="text-slate-400">Updated Rule:</span>
                <span className="text-white font-bold">{lastToggledRule.source_layer}</span>
                <ArrowRight className="w-3 h-3 text-slate-500" />
                <span className="text-white font-bold">{lastToggledRule.target_layer}</span>
                <span className="text-slate-400">is now</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                    lastToggledRule.is_allowed
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-rose-500/20 text-rose-300'
                  }`}
                >
                  {lastToggledRule.is_allowed ? 'Allowed' : 'Forbidden'}
                </span>
              </div>
              <div className="text-[11px] text-slate-400 font-mono">
                Affects {lastToggledRule.existing_relationships_count || 0} dependency paths across {lastToggledRule.affected_files?.length || 0} files
              </div>
            </div>
          )}

          {/* AI Refactoring Prompt Card (if generated) */}
          {fixPromptData && (
            <div className="p-4 rounded-2xl bg-slate-950/90 border border-cyan-500/40 space-y-3 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-cyan-400 font-bold text-xs font-mono">
                  <Sparkles className="w-4 h-4" />
                  <span>{fixPromptData.title}</span>
                </div>
                <button
                  onClick={handleCopyPrompt}
                  className="px-3 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-mono flex items-center gap-1.5 transition"
                >
                  {copiedPrompt ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedPrompt ? 'Copied to Clipboard' : 'Copy AI Prompt'}</span>
                </button>
              </div>
              <p className="text-xs text-slate-300">{fixPromptData.summary}</p>
              <pre className="p-3 bg-slate-900 rounded-xl border border-slate-800 text-[11px] text-slate-300 font-mono overflow-x-auto max-h-44 whitespace-pre-wrap">
                {fixPromptData.prompt}
              </pre>
            </div>
          )}

          {/* Rules Grid */}
          <div className="space-y-3">
            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider font-mono">
              Boundary Invariant Rules Matrix
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {editedBlueprint.rules.map((rule) => {
                const isAllowed = rule.is_allowed;
                return (
                  <div
                    key={rule.id}
                    className={`p-4 rounded-2xl border transition-all space-y-3 ${
                      isAllowed
                        ? 'bg-emerald-950/15 border-emerald-500/30 hover:border-emerald-500/50'
                        : 'bg-rose-950/15 border-rose-500/30 hover:border-rose-500/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-mono text-xs">
                        <span className="font-bold text-white">{rule.source_layer}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-500" />
                        <span className="font-bold text-white">{rule.target_layer}</span>
                      </div>

                      {/* Interactive Allowed / Forbidden Toggle Switch */}
                      <button
                        onClick={() => handleToggleRule(rule.id)}
                        className={`px-3 py-1 rounded-lg text-[10px] font-mono font-bold uppercase transition flex items-center gap-1.5 border ${
                          isAllowed
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white border-emerald-500/60 shadow-md shadow-emerald-950/50'
                            : 'bg-rose-600 hover:bg-rose-500 text-white border-rose-500/60 shadow-md shadow-rose-950/50'
                        }`}
                      >
                        {isAllowed ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                        <span>{isAllowed ? 'Allowed' : 'Forbidden'}</span>
                      </button>
                    </div>

                    <p className="text-xs text-slate-300 font-sans leading-relaxed">
                      {rule.description}
                    </p>

                    {/* Affected paths preview */}
                    {rule.affected_paths && rule.affected_paths.length > 0 && (
                      <div className="text-[10px] text-slate-400 font-mono flex items-center gap-1.5 overflow-x-auto">
                        <span className="text-slate-500">Sample AST paths:</span>
                        <span className="text-cyan-400 truncate max-w-xs">
                          {rule.affected_paths.slice(0, 2).join(', ')}
                        </span>
                        {rule.affected_paths.length > 2 && (
                          <span className="text-slate-500">+{rule.affected_paths.length - 2} more</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950/70 flex items-center justify-between text-xs">
          <div className="text-slate-400 font-mono text-[11px]">
            Changes reflect immediately in drift evaluation and boundary checking.
          </div>
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold transition"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
