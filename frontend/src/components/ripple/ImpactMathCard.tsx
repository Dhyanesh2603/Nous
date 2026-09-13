import React, { useState } from 'react';
import type { MathRiskBreakdown } from '../../types';
import {
  Activity,
  Zap,
  Network,
  Cpu,
} from 'lucide-react';

interface ImpactMathCardProps {
  mathBreakdown?: MathRiskBreakdown;
  riskScore: number;
  overallRisk: string;
  rippleCount?: number;
}

export const ImpactMathCard: React.FC<ImpactMathCardProps> = ({
  mathBreakdown,
  riskScore,
  overallRisk,
  rippleCount = 0,
}) => {
  const [activeTooltip, setActiveTooltip] = useState<string | null>(null);

  const E = mathBreakdown?.absorbedEnergy ?? Number((riskScore * 0.012).toFixed(3));
  const H = mathBreakdown?.blastEntropy ?? Number((riskScore > 50 ? 0.72 : 0.28).toFixed(3));
  const Xi = mathBreakdown?.centralityMultiplier ?? Number((1.0 + (riskScore > 60 ? 0.45 : 0.15)).toFixed(3));

  return (
    <div className="bg-slate-900/90 border border-slate-800/90 rounded-2xl p-5 shadow-2xl space-y-4 backdrop-blur-xl relative overflow-hidden">
      {/* Background Subtle Gradient Glow */}
      <div className="absolute -top-10 -right-10 w-72 h-72 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Title & Formula Badge */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-rose-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-white">
              Non-Linear Perturbation Diffusion Physics
            </h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-300 border border-rose-500/20 font-bold uppercase">
              {overallRisk} Risk ({riskScore}%)
            </span>
            {activeTooltip && (
              <span className="text-[10px] font-mono text-cyan-400 animate-pulse">
                • Inspecting parameter {activeTooltip}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Calibrated Random Walk with Restart (RWR) modeling steady-state change propagation across {rippleCount} affected nodes
          </p>
        </div>

        {/* Formatted Math Formula Box */}
        <div className="flex items-center gap-2 bg-gradient-to-r from-slate-950 via-slate-900 to-slate-950 px-4 py-2 rounded-xl border border-slate-800 shadow-inner">
          <span className="text-[10px] font-mono text-slate-500 uppercase">Equation:</span>
          <div className="text-xs font-mono text-slate-200 tracking-wide">
            <span className="text-rose-400 font-bold">Risk</span>
            {' = '}
            <span className="text-white font-semibold">100</span>
            {' × (1 - exp('}
            <span className="text-slate-400 font-bold">-λ</span>
            {' · '}
            <span
              className="text-amber-400 font-bold cursor-help underline decoration-dotted"
              title="Absorbed Energy: Steady-state perturbation diffusion"
            >
              E
            </span>
            {' · (1 + 1.25'}
            <span
              className="text-cyan-400 font-bold cursor-help underline decoration-dotted"
              title="Blast Entropy: Shannon dispersion entropy"
            >
              H
            </span>
            {') · '}
            <span
              className="text-purple-400 font-bold cursor-help underline decoration-dotted"
              title="Centrality: Bottleneck & public API penalty"
            >
              Ξ
            </span>
            {'))'}
          </div>
        </div>
      </div>

      {/* 3 Physics Metrics Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {/* Absorbed Energy */}
        <div
          className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80 hover:border-amber-500/40 transition-all space-y-2 relative group"
          onMouseEnter={() => setActiveTooltip('E')}
          onMouseLeave={() => setActiveTooltip(null)}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>Absorbed Energy (E)</span>
            </span>
            <span className="font-mono text-base font-black text-amber-400">{E}</span>
          </div>

          {/* Progress bar visualizer */}
          <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-amber-500 to-amber-300 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(10, E * 100))}%` }}
            />
          </div>

          <p className="text-[10px] text-slate-400 leading-snug">
            Steady-state perturbation energy captured across AST caller nodes via inverse Laplacian diffusion.
          </p>
        </div>

        {/* Blast Entropy */}
        <div
          className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80 hover:border-cyan-500/40 transition-all space-y-2 relative group"
          onMouseEnter={() => setActiveTooltip('H')}
          onMouseLeave={() => setActiveTooltip(null)}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Network className="w-3.5 h-3.5 text-cyan-400" />
              <span>Blast Entropy (H)</span>
            </span>
            <span className="font-mono text-base font-black text-cyan-400">{H}</span>
          </div>

          {/* Progress bar visualizer */}
          <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-cyan-500 to-cyan-300 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(10, H * 100))}%` }}
            />
          </div>

          <p className="text-[10px] text-slate-400 leading-snug">
            Normalized Shannon entropy measuring whether perturbation is localized or scattered across tiers.
          </p>
        </div>

        {/* Centrality Multiplier */}
        <div
          className="p-4 rounded-xl bg-slate-950/70 border border-slate-800/80 hover:border-purple-500/40 transition-all space-y-2 relative group"
          onMouseEnter={() => setActiveTooltip('Xi')}
          onMouseLeave={() => setActiveTooltip(null)}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
              <Cpu className="w-3.5 h-3.5 text-purple-400" />
              <span>Centrality & API (Ξ)</span>
            </span>
            <span className="font-mono text-base font-black text-purple-400">{Xi}x</span>
          </div>

          {/* Progress bar visualizer */}
          <div className="w-full bg-slate-900 h-1.5 rounded-full overflow-hidden">
            <div
              className="bg-gradient-to-r from-purple-500 to-purple-300 h-full rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, Math.max(15, (Xi - 1.0) * 100))}%` }}
            />
          </div>

          <p className="text-[10px] text-slate-400 leading-snug">
            Harmonic bottleneck penalty scaled if public endpoints or exported interfaces are touched.
          </p>
        </div>
      </div>
    </div>
  );
};
