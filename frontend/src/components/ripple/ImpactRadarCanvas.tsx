import React, { useState, useMemo } from 'react';
import {
  Radio,
  Layers,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  ShieldAlert,
  ArrowRight,
} from 'lucide-react';
import type { RippleLevelItem } from '../../types';

interface ImpactRadarCanvasProps {
  rootTarget: {
    id: string;
    name: string;
    type: string;
  };
  level1: RippleLevelItem[];
  level2: RippleLevelItem[];
  level3: RippleLevelItem[];
  overallRiskScore?: number;
  onSelectNode?: (nodeId: string) => void;
}

interface PositionedNode extends RippleLevelItem {
  x: number;
  y: number;
  tier: number;
}

export const ImpactRadarCanvas: React.FC<ImpactRadarCanvasProps> = ({
  rootTarget,
  level1,
  level2,
  level3,
  onSelectNode,
}) => {
  const [hoveredNode, setHoveredNode] = useState<RippleLevelItem | null>(null);
  const [viewMode, setViewMode] = useState<'radar' | 'tree'>('radar');
  const [zoomLevel, setZoomLevel] = useState<number>(1);

  // SVG Canvas dimensions
  const width = 860;
  const height = 520;
  const centerX = width / 2;
  const centerY = height / 2;

  // Radar concentric radii
  const r1 = 115; // Tier 1: Direct Callers
  const r2 = 195; // Tier 2: Transitive Cascades
  const r3 = 260; // Tier 3: Ingress Routes

  // Calculate radar positions
  const tier1Positions: PositionedNode[] = useMemo(() => {
    const total = level1.length;
    if (total === 0) return [];
    return level1.map((item, idx) => {
      const angle = (idx / total) * 2 * Math.PI - Math.PI / 2;
      return {
        ...item,
        x: centerX + r1 * Math.cos(angle),
        y: centerY + r1 * Math.sin(angle),
        tier: 1,
      };
    });
  }, [level1, centerX, centerY, r1]);

  const tier2Positions: PositionedNode[] = useMemo(() => {
    const total = level2.length;
    if (total === 0) return [];
    return level2.map((item, idx) => {
      const angle = ((idx + 0.4) / total) * 2 * Math.PI - Math.PI / 2;
      return {
        ...item,
        x: centerX + r2 * Math.cos(angle),
        y: centerY + r2 * Math.sin(angle),
        tier: 2,
      };
    });
  }, [level2, centerX, centerY, r2]);

  const tier3Positions: PositionedNode[] = useMemo(() => {
    const total = level3.length;
    if (total === 0) return [];
    return level3.map((item, idx) => {
      const angle = ((idx + 0.8) / total) * 2 * Math.PI - Math.PI / 2;
      return {
        ...item,
        x: centerX + r3 * Math.cos(angle),
        y: centerY + r3 * Math.sin(angle),
        tier: 3,
      };
    });
  }, [level3, centerX, centerY, r3]);

  // Tree mode column positions
  const treePositions = useMemo(() => {
    const cols = [
      [{ id: rootTarget.id, name: rootTarget.name, kind: rootTarget.type, file_path: rootTarget.id, relationship: 'epicenter', risk_level: 'critical' as const, risk_reason: 'Mutation Epicenter', tier: 0 }],
      level1.map((item) => ({ ...item, tier: 1 })),
      level2.map((item) => ({ ...item, tier: 2 })),
      level3.map((item) => ({ ...item, tier: 3 })),
    ];

    const colX = [120, 320, 560, 760];
    const positioned: PositionedNode[] = [];

    cols.forEach((col, cIdx) => {
      const x = colX[cIdx];
      const count = col.length;
      col.forEach((item, rIdx) => {
        const spacing = Math.min(65, (height - 100) / Math.max(count, 1));
        const startY = (height - (count - 1) * spacing) / 2;
        const y = startY + rIdx * spacing;
        positioned.push({
          ...(item as RippleLevelItem),
          x,
          y,
          tier: cIdx,
        });
      });
    });

    return positioned;
  }, [rootTarget, level1, level2, level3, height]);

  const getRiskColor = (risk: string) => {
    const r = (risk || '').toLowerCase();
    if (r.includes('crit')) return '#f43f5e'; // Rose-500
    if (r.includes('high')) return '#fb923c'; // Orange-400
    if (r.includes('med')) return '#fbbf24';  // Amber-400
    return '#34d399';                         // Emerald-400
  };

  const getKindBadge = (kind: string) => {
    switch (kind.toLowerCase()) {
      case 'route':
      case 'controller':
        return 'bg-pink-500/10 text-pink-400 border-pink-500/30';
      case 'class':
        return 'bg-purple-500/10 text-purple-400 border-purple-500/30';
      case 'function':
        return 'bg-blue-500/10 text-blue-400 border-blue-500/30';
      default:
        return 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30';
    }
  };

  const totalAffected = 1 + level1.length + level2.length + level3.length;

  return (
    <div className="rounded-2xl bg-slate-950/90 border border-slate-800 shadow-2xl p-5 space-y-4 relative overflow-hidden backdrop-blur-xl">
      {/* Background Ambient Glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-rose-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Header & Controls Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 relative z-10 border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="relative flex h-2.5 w-2.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-rose-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-rose-500"></span>
            </span>
            <Radio className="w-4 h-4 text-rose-400" />
            <h3 className="text-sm font-bold text-white tracking-tight">
              Interactive Ripple Radar Visualizer
            </h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-300 border border-rose-500/20">
              {totalAffected} impacted nodes
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Concentric radial blast radius mapping perturbation spread across caller boundaries
          </p>
        </div>

        <div className="flex items-center gap-2">
          {/* View Mode Toggle: Radar vs Cascade Tree */}
          <div className="flex items-center bg-slate-900 p-0.5 rounded-xl border border-slate-800 text-[11px]">
            <button
              onClick={() => setViewMode('radar')}
              className={`px-3 py-1 rounded-lg transition-all font-medium flex items-center gap-1.5 ${
                viewMode === 'radar'
                  ? 'bg-rose-600 text-white font-semibold shadow-md shadow-rose-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Radio className="w-3 h-3" />
              <span>Radial Radar</span>
            </button>
            <button
              onClick={() => setViewMode('tree')}
              className={`px-3 py-1 rounded-lg transition-all font-medium flex items-center gap-1.5 ${
                viewMode === 'tree'
                  ? 'bg-blue-600 text-white font-semibold shadow-md shadow-blue-600/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Layers className="w-3 h-3" />
              <span>Cascade Hierarchy</span>
            </button>
          </div>

          {/* Zoom controls */}
          <div className="flex items-center bg-slate-900 rounded-xl border border-slate-800 p-0.5">
            <button
              onClick={() => setZoomLevel((z) => Math.max(0.7, z - 0.1))}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors"
              title="Zoom out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[10px] font-mono px-1.5 text-slate-400">
              {Math.round(zoomLevel * 100)}%
            </span>
            <button
              onClick={() => setZoomLevel((z) => Math.min(1.5, z + 0.1))}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors"
              title="Zoom in"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setZoomLevel(1)}
              className="p-1.5 text-slate-400 hover:text-white rounded-lg transition-colors border-l border-slate-800 ml-0.5"
              title="Reset Zoom"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Main SVG Radar Canvas Container */}
      <div className="relative w-full h-[480px] bg-slate-950/90 rounded-xl border border-slate-800/80 overflow-hidden flex items-center justify-center">
        {/* Tier Legend Top Bar */}
        <div className="absolute top-3 left-3 z-10 flex items-center gap-2 bg-slate-900/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-800 text-[10px] font-mono">
          <span className="flex items-center gap-1 text-rose-400">
            <span className="w-2 h-2 rounded-full bg-rose-500" /> Epicenter
          </span>
          <span className="text-slate-600">•</span>
          <span className="flex items-center gap-1 text-orange-400">
            <span className="w-2 h-2 rounded-full bg-orange-500" /> Tier 1 Direct ({level1.length})
          </span>
          <span className="text-slate-600">•</span>
          <span className="flex items-center gap-1 text-amber-400">
            <span className="w-2 h-2 rounded-full bg-amber-400" /> Tier 2 Transitive ({level2.length})
          </span>
          <span className="text-slate-600">•</span>
          <span className="flex items-center gap-1 text-pink-400">
            <span className="w-2 h-2 rounded-full bg-pink-400" /> Ingress Routes ({level3.length})
          </span>
        </div>

        {/* Hover Inspector Pill Floating Overlay */}
        {hoveredNode && (
          <div className="absolute bottom-3 left-3 right-3 z-20 bg-slate-900/95 backdrop-blur-md border border-slate-700/80 rounded-xl p-3 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-3">
              <div
                className="p-2 rounded-lg"
                style={{ backgroundColor: `${getRiskColor(hoveredNode.risk_level)}20`, color: getRiskColor(hoveredNode.risk_level) }}
              >
                <ShieldAlert className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-white font-mono">{hoveredNode.name}</span>
                  <span className={`px-2 py-0.5 rounded text-[10px] font-mono border uppercase font-bold ${getKindBadge(hoveredNode.kind)}`}>
                    {hoveredNode.kind}
                  </span>
                  <span
                    className="px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase"
                    style={{ backgroundColor: `${getRiskColor(hoveredNode.risk_level)}25`, color: getRiskColor(hoveredNode.risk_level) }}
                  >
                    {hoveredNode.risk_level} Risk
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2 font-mono">
                  <span>{hoveredNode.file_path}</span>
                  {hoveredNode.line && <span>:L{hoveredNode.line}</span>}
                  <span className="text-slate-600">•</span>
                  <span className="text-slate-300">{hoveredNode.risk_reason}</span>
                </div>
              </div>
            </div>

            {onSelectNode && (
              <button
                onClick={() => onSelectNode(hoveredNode.id || hoveredNode.file_path)}
                className="px-3 py-1.5 rounded-lg bg-rose-600/30 hover:bg-rose-600 text-rose-200 hover:text-white border border-rose-500/40 text-[11px] font-mono flex items-center gap-1.5 transition shrink-0"
              >
                <span>Inspect in Graph</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            )}
          </div>
        )}

        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-full select-none"
          style={{
            transform: `scale(${zoomLevel})`,
            transformOrigin: 'center center',
            transition: 'transform 0.25s ease-out',
          }}
        >
          <defs>
            <filter id="radarGlow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur stdDeviation="3" result="blur" />
              <feComposite in="SourceGraphic" in2="blur" operator="over" />
            </filter>
          </defs>

          {viewMode === 'radar' ? (
            <g>
              {/* Radar Crosshairs */}
              <line x1={centerX - r3 - 20} y1={centerY} x2={centerX + r3 + 20} y2={centerY} stroke="#1e293b" strokeWidth="1" strokeDasharray="4 4" />
              <line x1={centerX} y1={centerY - r3 - 20} x2={centerX} y2={centerY + r3 + 20} stroke="#1e293b" strokeWidth="1" strokeDasharray="4 4" />

              {/* Concentric Rings */}
              <circle
                cx={centerX}
                cy={centerY}
                r={r3}
                fill="none"
                stroke="#ec4899"
                strokeWidth="1.2"
                strokeOpacity="0.25"
                strokeDasharray="6 6"
              />
              <text x={centerX + r3 - 4} y={centerY - 8} fill="#f472b6" fontSize="9" fontFamily="monospace" opacity="0.6">
                RING 3: INGRESS
              </text>

              <circle
                cx={centerX}
                cy={centerY}
                r={r2}
                fill="none"
                stroke="#fbbf24"
                strokeWidth="1.2"
                strokeOpacity="0.3"
                strokeDasharray="4 4"
              />
              <text x={centerX + r2 - 4} y={centerY - 8} fill="#fbbf24" fontSize="9" fontFamily="monospace" opacity="0.6">
                RING 2: TRANSITIVE
              </text>

              <circle
                cx={centerX}
                cy={centerY}
                r={r1}
                fill="none"
                stroke="#fb923c"
                strokeWidth="1.5"
                strokeOpacity="0.4"
              />
              <text x={centerX + r1 - 4} y={centerY - 8} fill="#fb923c" fontSize="9" fontFamily="monospace" opacity="0.7">
                RING 1: DIRECT
              </text>

              {/* Rotating Radar Sweep Line */}
              <g className="origin-center animate-[spin_8s_linear_infinite]" style={{ transformOrigin: `${centerX}px ${centerY}px` }}>
                <line
                  x1={centerX}
                  y1={centerY}
                  x2={centerX + r3 + 15}
                  y2={centerY}
                  stroke="#f43f5e"
                  strokeWidth="2"
                  strokeOpacity="0.5"
                  filter="url(#radarGlow)"
                />
              </g>

              {/* Laser Connector Beams: Center to Tier 1 */}
              {tier1Positions.map((node, i) => (
                <line
                  key={`beam-t1-${i}`}
                  x1={centerX}
                  y1={centerY}
                  x2={node.x}
                  y2={node.y}
                  stroke="#f43f5e"
                  strokeWidth="1.5"
                  strokeOpacity="0.4"
                  strokeDasharray="4 3"
                />
              ))}

              {/* Laser Connector Beams: Tier 1 to Tier 2 */}
              {tier2Positions.map((node, i) => {
                const nearestT1 = tier1Positions[i % Math.max(tier1Positions.length, 1)] || { x: centerX, y: centerY };
                return (
                  <line
                    key={`beam-t2-${i}`}
                    x1={nearestT1.x}
                    y1={nearestT1.y}
                    x2={node.x}
                    y2={node.y}
                    stroke="#fbbf24"
                    strokeWidth="1.2"
                    strokeOpacity="0.3"
                    strokeDasharray="3 3"
                  />
                );
              })}

              {/* Laser Connector Beams: Tier 2 to Tier 3 */}
              {tier3Positions.map((node, i) => {
                const nearestT2 = tier2Positions[i % Math.max(tier2Positions.length, 1)] || { x: centerX, y: centerY };
                return (
                  <line
                    key={`beam-t3-${i}`}
                    x1={nearestT2.x}
                    y1={nearestT2.y}
                    x2={node.x}
                    y2={node.y}
                    stroke="#ec4899"
                    strokeWidth="1.2"
                    strokeOpacity="0.3"
                    strokeDasharray="2 2"
                  />
                );
              })}

              {/* Tier 3 Ingress Nodes */}
              {tier3Positions.map((node) => (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  className="cursor-pointer transition-transform hover:scale-125"
                  onMouseEnter={() => setHoveredNode(node)}
                  onClick={() => onSelectNode && onSelectNode(node.id || node.file_path)}
                >
                  <circle r="9" fill="#0f172a" stroke="#ec4899" strokeWidth="2" filter="url(#radarGlow)" />
                  <circle r="4" fill="#ec4899" />
                  <text
                    x="13"
                    y="4"
                    fill="#f472b6"
                    fontSize="9.5"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {node.name.length > 14 ? `${node.name.slice(0, 12)}…` : node.name}
                  </text>
                </g>
              ))}

              {/* Tier 2 Transitive Nodes */}
              {tier2Positions.map((node) => (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  className="cursor-pointer transition-transform hover:scale-125"
                  onMouseEnter={() => setHoveredNode(node)}
                  onClick={() => onSelectNode && onSelectNode(node.id || node.file_path)}
                >
                  <circle r="10" fill="#0f172a" stroke="#fbbf24" strokeWidth="2" filter="url(#radarGlow)" />
                  <circle r="5" fill="#fbbf24" />
                  <text
                    x="14"
                    y="4"
                    fill="#fde047"
                    fontSize="10"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {node.name.length > 14 ? `${node.name.slice(0, 12)}…` : node.name}
                  </text>
                </g>
              ))}

              {/* Tier 1 Direct Nodes */}
              {tier1Positions.map((node) => (
                <g
                  key={node.id}
                  transform={`translate(${node.x}, ${node.y})`}
                  className="cursor-pointer transition-transform hover:scale-125"
                  onMouseEnter={() => setHoveredNode(node)}
                  onClick={() => onSelectNode && onSelectNode(node.id || node.file_path)}
                >
                  <circle r="12" fill="#0f172a" stroke="#fb923c" strokeWidth="2.5" filter="url(#radarGlow)" />
                  <circle r="6" fill="#fb923c" />
                  <text
                    x="15"
                    y="4"
                    fill="#fed7aa"
                    fontSize="10.5"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {node.name.length > 16 ? `${node.name.slice(0, 14)}…` : node.name}
                  </text>
                </g>
              ))}

              {/* Tier 0 Epicenter (Origin Mutation) */}
              <g
                transform={`translate(${centerX}, ${centerY})`}
                className="cursor-pointer"
                onClick={() => onSelectNode && onSelectNode(rootTarget.id)}
              >
                <circle r="26" fill="#f43f5e" fillOpacity="0.15" className="animate-ping" />
                <circle r="20" fill="#0f172a" stroke="#f43f5e" strokeWidth="3" filter="url(#radarGlow)" />
                <circle r="9" fill="#f43f5e" />
                <text
                  x="0"
                  y="34"
                  textAnchor="middle"
                  fill="#fda4af"
                  fontSize="11"
                  fontFamily="monospace"
                  fontWeight="bold"
                >
                  {rootTarget.name}
                </text>
                <text
                  x="0"
                  y="46"
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="8.5"
                  fontFamily="monospace"
                >
                  [EPICENTER]
                </text>
              </g>
            </g>
          ) : (
            /* CASCADE HIERARCHY TREE VIEW */
            <g>
              {/* Vertical Column Guides */}
              {[120, 320, 560, 760].map((x, idx) => (
                <line
                  key={`col-line-${idx}`}
                  x1={x}
                  y1={40}
                  x2={x}
                  y2={height - 40}
                  stroke="#1e293b"
                  strokeWidth="1"
                  strokeDasharray="4 4"
                />
              ))}

              {/* Column Headers */}
              {['Epicenter', 'Level 1 Direct', 'Level 2 Transitive', 'Level 3 Ingress'].map((title, idx) => (
                <text
                  key={`tree-col-${idx}`}
                  x={[120, 320, 560, 760][idx]}
                  y={30}
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="11"
                  fontFamily="monospace"
                  fontWeight="bold"
                >
                  {title}
                </text>
              ))}

              {/* Tree Connected Bezier Laser Lines */}
              {treePositions
                .filter((n) => n.tier > 0)
                .map((node, i) => {
                  const parentCol = treePositions.filter((p) => p.tier === node.tier - 1);
                  const parent = parentCol[i % Math.max(parentCol.length, 1)] || treePositions[0];
                  const midX = (parent.x + node.x) / 2;
                  const pathD = `M ${parent.x} ${parent.y} C ${midX} ${parent.y}, ${midX} ${node.y}, ${node.x} ${node.y}`;
                  return (
                    <path
                      key={`tree-edge-${i}`}
                      d={pathD}
                      fill="none"
                      stroke={getRiskColor(node.risk_level)}
                      strokeWidth="1.5"
                      strokeOpacity="0.4"
                      strokeDasharray="4 2"
                    />
                  );
                })}

              {/* Tree Nodes */}
              {treePositions.map((node) => (
                <g
                  key={`tree-node-${node.id}`}
                  transform={`translate(${node.x}, ${node.y})`}
                  className="cursor-pointer transition-transform hover:scale-110"
                  onMouseEnter={() => setHoveredNode(node)}
                  onClick={() => onSelectNode && onSelectNode(node.id || node.file_path)}
                >
                  <circle
                    r="12"
                    fill="#0f172a"
                    stroke={getRiskColor(node.risk_level)}
                    strokeWidth="2.5"
                    filter="url(#radarGlow)"
                  />
                  <circle r="5" fill={getRiskColor(node.risk_level)} />
                  <text
                    x="16"
                    y="4"
                    fill="#e2e8f0"
                    fontSize="10"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {node.name.length > 18 ? `${node.name.slice(0, 16)}…` : node.name}
                  </text>
                </g>
              ))}
            </g>
          )}
        </svg>
      </div>
    </div>
  );
};
