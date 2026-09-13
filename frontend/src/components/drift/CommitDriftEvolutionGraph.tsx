import React, { useState } from 'react';
import type { DriftCheckpoint } from '../../types';
import {
  GitCommit,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react';

interface CommitDriftEvolutionGraphProps {
  checkpoints: DriftCheckpoint[];
  currentCoupling: number;
  couplingGrowthRate?: number;
  blueprintName?: string;
  onSelectCheckpoint?: (cp: DriftCheckpoint) => void;
}

function formatCommitDate(dateStr: string): string {
  if (!dateStr) return '';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return dateStr.slice(0, 10);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return dateStr.slice(0, 10);
  }
}

export const CommitDriftEvolutionGraph: React.FC<CommitDriftEvolutionGraphProps> = ({
  checkpoints,
  currentCoupling,
  couplingGrowthRate = 0,
  blueprintName = 'Clean Architecture 4-Tier Blueprint',
  onSelectCheckpoint,
}) => {
  const [selectedCp, setSelectedCp] = useState<DriftCheckpoint | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  if (!checkpoints || checkpoints.length === 0) {
    return null;
  }

  const items = checkpoints;
  const maxCoupling = Math.max(...items.map((c) => c.coupling_index * 100), 100);
  const minCoupling = 0;

  // Spacing and dimensions
  const pointSpacing = Math.max(50, Math.min(80, 800 / Math.max(items.length, 1)));
  const width = Math.max(800, items.length * pointSpacing);
  const height = 200;
  const padLeft = 45;
  const padRight = 45;
  const padTop = 30;
  const padBottom = 40;

  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const getX = (index: number) => {
    if (items.length <= 1) return padLeft + chartW / 2;
    return padLeft + (index / (items.length - 1)) * chartW;
  };

  const getY = (score: number) => {
    const clamped = Math.max(minCoupling, Math.min(maxCoupling, score));
    return padTop + chartH - (clamped / maxCoupling) * chartH;
  };

  // Coordinates for the SVG polyline / curve
  const points = items.map((c, i) => `${getX(i)},${getY(c.coupling_index * 100)}`);
  const pathD = `M ${points.join(' L ')}`;
  const areaD = `${pathD} L ${getX(items.length - 1)},${padTop + chartH} L ${getX(0)},${padTop + chartH} Z`;

  const activeCommit = hoveredIdx !== null
    ? items[hoveredIdx]
    : selectedCp || items[items.length - 1];

  const driftTrend = couplingGrowthRate > 5 ? 'degrading' : couplingGrowthRate < -5 ? 'improving' : 'stable';

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
      {/* Header Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800/80 pb-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <GitCommit className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-bold text-white tracking-tight">
              Architectural Drift Trajectory Over Git Commits
            </h3>
            <span className="text-[10px] px-2 py-0.5 rounded-full font-mono bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              vs {blueprintName}
            </span>
          </div>
          <p className="text-xs text-slate-400">
            Evolution across {items.length} Git commit checkpoints — hover commit nodes to inspect architectural telemetry.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs font-medium">
            {driftTrend === 'improving' ? (
              <span className="flex items-center gap-1 text-emerald-400 font-mono">
                <TrendingDown className="w-3.5 h-3.5" />
                Decoupling (-Drift)
              </span>
            ) : driftTrend === 'degrading' ? (
              <span className="flex items-center gap-1 text-rose-400 font-mono">
                <TrendingUp className="w-3.5 h-3.5" />
                Degrading (+Drift)
              </span>
            ) : (
              <span className="flex items-center gap-1 text-slate-400 font-mono">
                <Minus className="w-3.5 h-3.5" />
                Stable Modularity
              </span>
            )}
          </div>
          <div className="h-4 w-px bg-slate-800" />
          <div className="text-right font-mono">
            <span className="text-[10px] uppercase text-slate-500 block">HEAD Coupling</span>
            <span className="text-sm font-black text-amber-400">{currentCoupling.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {/* SVG Chart with Horizontal Scroll */}
      <div className="w-full overflow-x-auto pb-2 scrollbar-thin scrollbar-thumb-slate-800 scrollbar-track-transparent">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          style={{ width: `${width}px`, minWidth: '100%', height: `${height}px` }}
          className="select-none"
        >
          <defs>
            <linearGradient id="driftAreaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0" />
            </linearGradient>
            <linearGradient id="driftLineGrad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
            <filter id="driftGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {/* Grid lines */}
          {[0, 25, 50, 75, 100].map((val) => {
            const y = getY(val);
            return (
              <g key={val}>
                <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke="#1e293b" strokeWidth="1" strokeDasharray="3 3" />
                <text x={padLeft - 8} y={y + 3} textAnchor="end" fill="#64748b" fontSize="9" fontFamily="monospace">
                  {val}%
                </text>
              </g>
            );
          })}

          {/* Gradient Area under curve */}
          <path d={areaD} fill="url(#driftAreaGrad)" />

          {/* Main Trajectory Line */}
          <path
            d={pathD}
            fill="none"
            stroke="url(#driftLineGrad)"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#driftGlow)"
          />

          {/* Commit Nodes & X-Axis Labels */}
          {items.map((commit, idx) => {
            const x = getX(idx);
            const score = commit.coupling_index * 100;
            const y = getY(score);
            const isHovered = hoveredIdx === idx;
            const isSelected = selectedCp?.commit_hash === commit.commit_hash;
            const isLatest = idx === items.length - 1;

            const isHealthy = commit.architectural_status === 'Healthy';
            const nodeColor = isHealthy ? '#38bdf8' : commit.architectural_status === 'Drifting' ? '#f59e0b' : '#ef4444';

            return (
              <g key={commit.commit_hash}>
                {/* Vertical guideline on hover/active */}
                {(isHovered || isSelected) && (
                  <line x1={x} y1={padTop} x2={x} y2={padTop + chartH} stroke="#475569" strokeWidth="1" strokeDasharray="2 2" />
                )}

                {/* Node Circle */}
                <circle
                  cx={x}
                  cy={y}
                  r={isHovered || isSelected ? 7 : isLatest ? 5.5 : 4}
                  fill={isSelected ? '#ffffff' : '#0f172a'}
                  stroke={nodeColor}
                  strokeWidth={isHovered || isSelected ? 3 : 2}
                  className="cursor-pointer transition-all duration-150"
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  onClick={() => {
                    setSelectedCp(commit);
                    if (onSelectCheckpoint) onSelectCheckpoint(commit);
                  }}
                />

                {/* X-axis Date */}
                <text
                  x={x}
                  y={padTop + chartH + 18}
                  textAnchor="middle"
                  fill={isHovered || isSelected ? '#ffffff' : '#64748b'}
                  fontSize="9"
                  fontFamily="monospace"
                  className="cursor-pointer"
                  onClick={() => {
                    setSelectedCp(commit);
                    if (onSelectCheckpoint) onSelectCheckpoint(commit);
                  }}
                >
                  {formatCommitDate(commit.date)}
                </text>

                {/* Hover Tooltip Pill */}
                {isHovered && (
                  <g transform={`translate(${x}, ${Math.max(padTop + 2, y - 28)})`}>
                    <rect
                      x="-55"
                      y="-16"
                      width="110"
                      height="22"
                      rx="6"
                      fill="#020617"
                      stroke="#475569"
                      strokeWidth="1"
                      filter="url(#driftGlow)"
                    />
                    <text x="0" y="-1" textAnchor="middle" fill="#f8fafc" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
                      {commit.short_hash} • {score.toFixed(1)}%
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Active Commit Inspector Ribbon */}
      {activeCommit && (
        <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800/90 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs font-mono">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 shrink-0">
              <GitCommit className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-white text-sm">{activeCommit.short_hash}</span>
                <span className="text-slate-400">•</span>
                <span className="text-slate-300 font-sans">{activeCommit.author}</span>
                <span className="text-slate-500 text-[11px]">{formatCommitDate(activeCommit.date)}</span>
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                    activeCommit.architectural_status === 'Healthy'
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                      : activeCommit.architectural_status === 'Drifting'
                      ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                      : 'bg-rose-500/10 text-rose-400 border-rose-500/30'
                  }`}
                >
                  {activeCommit.architectural_status}
                </span>
              </div>
              <p className="text-slate-400 text-[11px] font-sans truncate max-w-xl mt-0.5">
                "{activeCommit.message}"
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 text-[11px] shrink-0">
            <div className="text-right">
              <span className="text-slate-500 block text-[9px] uppercase">Coupling Index</span>
              <span className="text-amber-400 font-bold">{activeCommit.coupling_index.toFixed(2)}</span>
            </div>
            <div className="text-right">
              <span className="text-slate-500 block text-[9px] uppercase">Cyclomatic Avg</span>
              <span className="text-cyan-400 font-bold">{activeCommit.cyclomatic_avg.toFixed(1)}</span>
            </div>
            <div className="text-right">
              <span className="text-slate-500 block text-[9px] uppercase">Circular Cycles</span>
              <span className={activeCommit.circular_cycles > 0 ? 'text-rose-400 font-bold' : 'text-emerald-400 font-bold'}>
                {activeCommit.circular_cycles}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
