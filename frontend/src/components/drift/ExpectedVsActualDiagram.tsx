import React, { useState } from 'react';
import type { CleanArchitectureLayer, CleanArchitectureViolation, SynthesizedBlueprint } from '../../types';
import {
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  ArrowRight,
  Sparkles,
  AlertTriangle,
} from 'lucide-react';

interface ExpectedVsActualDiagramProps {
  layers: CleanArchitectureLayer[];
  violations: CleanArchitectureViolation[];
  blueprint?: SynthesizedBlueprint | null;
  onSelectViolation?: (v: CleanArchitectureViolation) => void;
  onOpenVerificationDialog?: () => void;
}

export const ExpectedVsActualDiagram: React.FC<ExpectedVsActualDiagramProps> = ({
  layers,
  violations,
  blueprint,
  onSelectViolation,
  onOpenVerificationDialog,
}) => {
  const [activeFilter, setActiveFilter] = useState<'all' | 'critical' | 'high' | 'medium'>('all');

  const rules = blueprint?.rules || [
    { id: '1', source_layer: 'Presentation', target_layer: 'Application', is_allowed: true, severity: 'low', description: 'Permitted: Controllers invoke Application use cases.' },
    { id: '2', source_layer: 'Application', target_layer: 'Domain', is_allowed: true, severity: 'low', description: 'Permitted: Application services consume Domain entities.' },
    { id: '3', source_layer: 'Infrastructure', target_layer: 'Domain', is_allowed: true, severity: 'low', description: 'Permitted: Repositories implement Domain interfaces.' },
    { id: '4', source_layer: 'Infrastructure', target_layer: 'Application', is_allowed: true, severity: 'low', description: 'Permitted: Infrastructure adapters consume Application models.' },
    { id: '5', source_layer: 'Presentation', target_layer: 'Infrastructure', is_allowed: false, severity: 'medium', description: 'Forbidden: Direct DB bypass from HTTP routes.' },
    { id: '6', source_layer: 'Application', target_layer: 'Presentation', is_allowed: false, severity: 'critical', description: 'Forbidden: Inward dependency on Presentation.' },
    { id: '7', source_layer: 'Infrastructure', target_layer: 'Presentation', is_allowed: false, severity: 'high', description: 'Forbidden: Persistence depends on UI routes.' },
    { id: '8', source_layer: 'Domain', target_layer: 'Infrastructure', is_allowed: false, severity: 'critical', description: 'Forbidden: Core domain imports external DB adapters.' },
    { id: '9', source_layer: 'Domain', target_layer: 'Presentation', is_allowed: false, severity: 'critical', description: 'Forbidden: Core domain imports HTTP controllers.' },
  ];

  const filteredViolations = violations.filter((v) => {
    if (activeFilter === 'all') return true;
    return v.severity.toLowerCase() === activeFilter;
  });

  const getSeverityBadge = (sev: string) => {
    switch (sev.toLowerCase()) {
      case 'critical':
        return 'bg-rose-500/15 text-rose-400 border-rose-500/30';
      case 'high':
        return 'bg-orange-500/15 text-orange-400 border-orange-500/30';
      default:
        return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* 1. Expected Architectural Boundaries (Emerald Enforced Rules) */}
      <div className="relative p-6 rounded-3xl bg-slate-900/95 border border-emerald-500/40 space-y-4 shadow-2xl backdrop-blur-xl flex flex-col overflow-hidden group hover:border-emerald-400/60 transition-all duration-300">
        <div className="absolute -top-20 -right-20 w-60 h-60 rounded-full bg-emerald-500/10 blur-3xl pointer-events-none group-hover:bg-emerald-500/20 transition-colors" />

        <div className="relative z-10 flex items-center justify-between pb-3.5 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-emerald-950/80 border border-emerald-500/40 text-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.3)]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-mono font-bold text-emerald-400 uppercase tracking-wider">
                RULE SPECIFICATION
              </div>
              <h3 className="text-base font-black text-white tracking-tight">
                {blueprint?.name || 'Expected Architectural Boundaries'}
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                {layers.length} Layers • {rules.filter((r) => r.is_allowed).length} Allowed, {rules.filter((r) => !r.is_allowed).length} Forbidden
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {onOpenVerificationDialog && (
              <button
                onClick={onOpenVerificationDialog}
                className="text-[10px] font-mono font-bold text-emerald-300 hover:text-white bg-emerald-950/80 hover:bg-emerald-800/60 px-3 py-1 rounded-full border border-emerald-500/50 shadow-inner flex items-center gap-1.5 transition"
              >
                <Sparkles className="w-3 h-3 text-emerald-400" />
                Customize Rules
              </button>
            )}
            <span className="text-[10px] font-mono font-bold text-emerald-300 bg-emerald-950/90 px-2.5 py-1 rounded-full border border-emerald-500/50 shadow-inner flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              ENFORCED
            </span>
          </div>
        </div>

        {/* Rules List Container */}
        <div className="relative z-10 space-y-2.5 flex-1 max-h-[420px] overflow-y-auto pr-1">
          {rules.map((rule) => {
            const isAllowed = rule.is_allowed;
            return (
              <div
                key={rule.id}
                className={`p-3.5 rounded-2xl border transition-all ${
                  isAllowed
                    ? 'bg-emerald-950/20 border-emerald-500/30 hover:border-emerald-500/50'
                    : 'bg-rose-950/20 border-rose-500/30 hover:border-rose-500/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs">
                    {isAllowed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                    <span className="font-bold text-white capitalize">{rule.source_layer}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                    <span className="font-bold text-white capitalize">{rule.target_layer}</span>
                  </div>

                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[9px] font-mono font-bold uppercase tracking-wider ${
                      isAllowed
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    }`}
                  >
                    {isAllowed ? 'Allowed' : 'Forbidden'}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-1.5 pl-6 leading-relaxed font-sans">
                  {rule.description}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Actual Observed AST Drift (Rose Observed Telemetry) */}
      <div className="relative p-6 rounded-3xl bg-slate-900/95 border border-rose-500/40 space-y-4 shadow-2xl backdrop-blur-xl flex flex-col overflow-hidden group hover:border-rose-400/60 transition-all duration-300">
        <div className="absolute -top-20 -right-20 w-60 h-60 rounded-full bg-rose-500/10 blur-3xl pointer-events-none group-hover:bg-rose-500/20 transition-colors" />

        <div className="relative z-10 flex items-center justify-between pb-3.5 border-b border-slate-800/80">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-rose-950/80 border border-rose-500/40 text-rose-400 shadow-[0_0_20px_rgba(244,63,94,0.3)]">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="text-[10px] font-mono font-bold text-rose-400 uppercase tracking-wider">
                OBSERVED TELEMETRY
              </div>
              <h3 className="text-base font-black text-white tracking-tight">
                Actual Observed AST Drift
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5 font-mono">
                {violations.length} Active Structural Boundary Violations
              </p>
            </div>
          </div>

          {/* Severity Filter Pills */}
          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 text-[10px] font-mono">
            {(['all', 'critical', 'high', 'medium'] as const).map((lvl) => (
              <button
                key={lvl}
                onClick={() => setActiveFilter(lvl)}
                className={`px-2 py-0.5 rounded capitalize transition ${
                  activeFilter === lvl
                    ? 'bg-rose-600 text-white font-bold'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {/* Violations List Container */}
        <div className="relative z-10 space-y-2.5 flex-1 max-h-[420px] overflow-y-auto pr-1">
          {filteredViolations.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
              <h4 className="text-sm font-bold text-slate-200">No Boundary Violations Detected</h4>
              <p className="text-xs text-slate-400">
                All parsed AST dependencies conform to the active architecture layer rules.
              </p>
            </div>
          ) : (
            filteredViolations.map((v) => (
              <div
                key={v.id}
                onClick={() => onSelectViolation && onSelectViolation(v)}
                className="p-3.5 rounded-2xl bg-rose-950/20 border border-rose-500/30 hover:border-rose-500/60 transition-all cursor-pointer space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 font-mono text-xs text-rose-300">
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span className="font-bold text-white truncate max-w-[140px]">{v.source_file.split('/').pop()}</span>
                    <span className="text-slate-500">({v.source_layer})</span>
                    <ArrowRight className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                    <span className="font-bold text-white truncate max-w-[140px]">{v.target_file.split('/').pop()}</span>
                    <span className="text-slate-500">({v.target_layer})</span>
                  </div>

                  <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold uppercase border ${getSeverityBadge(v.severity)}`}>
                    {v.severity}
                  </span>
                </div>

                <div className="text-[11px] text-slate-300 leading-relaxed font-sans">
                  {v.reason}
                </div>

                <div className="p-2 rounded-lg bg-slate-950/80 border border-slate-800/80 text-[10px] text-cyan-300 font-mono">
                  <span className="text-slate-400 font-sans">Suggested Fix: </span>
                  {v.suggested_fix}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
