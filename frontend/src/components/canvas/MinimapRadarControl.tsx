import React, { useState } from 'react';
import { useReactFlow, useViewport, MiniMap } from '@xyflow/react';
import {
  Maximize2,
  Scan,
  ZoomIn,
  ZoomOut,
  Compass,
  ChevronUp,
  ChevronDown,
} from 'lucide-react';

interface MinimapRadarControlProps {
  layoutDirection?: 'TB' | 'LR';
}

export const MinimapRadarControl: React.FC<MinimapRadarControlProps> = ({
  layoutDirection = 'TB',
}) => {
  const { fitView, zoomTo, getNodes, setCenter } = useReactFlow();
  const { zoom } = useViewport();
  const [isExpanded, setIsExpanded] = useState(true);
  const [activeSector, setActiveSector] = useState<'all' | 'top' | 'mid' | 'bot'>('all');

  const jumpToSector = (sector: 'top' | 'mid' | 'bot' | 'all') => {
    setActiveSector(sector);
    const nodes = getNodes();
    if (!nodes || nodes.length === 0) return;

    if (sector === 'all') {
      fitView({ padding: 0.2, duration: 600 });
      return;
    }

    const isHorizontal = layoutDirection === 'LR';
    const sorted = [...nodes].sort((a, b) => {
      const posA = isHorizontal ? a.position.x : a.position.y;
      const posB = isHorizontal ? b.position.x : b.position.y;
      return posA - posB;
    });

    const total = sorted.length;
    let targetNodes = sorted;
    if (sector === 'top') {
      targetNodes = sorted.slice(0, Math.max(1, Math.ceil(total * 0.35)));
    } else if (sector === 'mid') {
      const start = Math.floor(total * 0.3);
      const end = Math.ceil(total * 0.7);
      targetNodes = sorted.slice(start, Math.max(start + 1, end));
    } else if (sector === 'bot') {
      targetNodes = sorted.slice(Math.floor(total * 0.65));
    }

    if (targetNodes.length > 0) {
      const avgX =
        targetNodes.reduce((acc, n) => acc + (n.position.x || 0) + 130, 0) /
        targetNodes.length;
      const avgY =
        targetNodes.reduce((acc, n) => acc + (n.position.y || 0) + 70, 0) /
        targetNodes.length;

      setCenter(avgX, avgY, { zoom: Math.max(0.65, zoom), duration: 600 });
    }
  };

  const handleZoomSlider = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newZoom = parseFloat(e.target.value);
    zoomTo(newZoom, { duration: 150 });
  };

  return (
    <div className="absolute bottom-4 right-4 z-20 flex flex-col items-end gap-1.5 select-none font-mono">
      <div
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-default)',
          color: 'var(--text-primary)',
        }}
        className="border rounded-xl overflow-hidden flex flex-col w-64 transition-all duration-200"
      >
        {/* Radar Header */}
        <div
          style={{
            backgroundColor: 'var(--bg-shell)',
            borderColor: 'var(--border-subtle)',
          }}
          className="px-3 py-2 border-b flex items-center justify-between text-xs"
        >
          <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--accent-primary)' }}>
            <Scan className="w-3.5 h-3.5" />
            <span className="text-[11px] tracking-wide">Viewport Radar</span>
          </div>

          <div className="flex items-center gap-1">
            <span
              style={{
                backgroundColor: 'var(--bg-inset)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
              className="text-[10px] px-1.5 py-0.5 rounded border"
            >
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setIsExpanded(!isExpanded)}
              style={{ color: 'var(--text-secondary)' }}
              className="p-1 rounded hover:text-[var(--text-primary)] transition cursor-pointer"
              title={isExpanded ? 'Collapse Minimap' : 'Expand Minimap'}
            >
              {isExpanded ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </button>
          </div>
        </div>

        {isExpanded && (
          <>
            {/* Sector Jump Bar */}
            <div
              style={{
                backgroundColor: 'var(--bg-shell)',
                borderColor: 'var(--border-subtle)',
              }}
              className="p-1.5 border-b grid grid-cols-4 gap-1 text-[10px]"
            >
              {(['top', 'mid', 'bot', 'all'] as const).map((sec) => {
                const active = activeSector === sec;
                const label = sec === 'top' ? 'Top' : sec === 'mid' ? 'Mid' : sec === 'bot' ? 'Base' : 'All';
                return (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => jumpToSector(sec)}
                    style={{
                      backgroundColor: active ? 'var(--sig-graph-soft)' : 'var(--bg-surface)',
                      borderColor: active ? 'var(--sig-graph)' : 'var(--border-subtle)',
                      color: active ? 'var(--sig-graph)' : 'var(--text-secondary)',
                    }}
                    className="px-1.5 py-1 rounded border text-center font-semibold flex items-center justify-center gap-0.5 cursor-pointer"
                  >
                    {sec === 'all' && <Maximize2 className="w-2.5 h-2.5" />}
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* MiniMap Area */}
            <div
              style={{ backgroundColor: 'var(--bg-inset)' }}
              className="relative w-full h-36 overflow-hidden cursor-crosshair"
            >
              <MiniMap
                nodeColor={(node) => {
                  if (node.type === 'moduleNode') return '#3b82f6';
                  if (node.type === 'symbolNode') return '#8b5cf6';
                  return '#06b6d4';
                }}
                nodeStrokeColor="var(--border-default)"
                nodeStrokeWidth={1}
                nodeBorderRadius={3}
                pannable={true}
                zoomable={true}
                maskColor="var(--backdrop-color)"
                maskStrokeColor="var(--accent-primary)"
                maskStrokeWidth={2}
                className="!m-0 !w-full !h-full !bg-transparent !border-0"
              />

              <div
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--accent-primary)',
                }}
                className="absolute bottom-1 right-2 z-10 pointer-events-none text-[9px] px-1.5 py-0.5 rounded"
              >
                Drag frame to pan
              </div>
            </div>

            {/* Zoom Controls */}
            <div
              style={{
                backgroundColor: 'var(--bg-shell)',
                borderColor: 'var(--border-subtle)',
              }}
              className="p-2 border-t flex items-center justify-between gap-2 text-xs"
            >
              <button
                type="button"
                onClick={() => zoomTo(zoom - 0.2, { duration: 200 })}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
                className="p-1 rounded border hover:text-[var(--accent-primary)] transition cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>

              <input
                type="range"
                min="0.2"
                max="2.0"
                step="0.05"
                value={Math.min(2.0, Math.max(0.2, zoom))}
                onChange={handleZoomSlider}
                className="flex-1 h-1 rounded-lg cursor-pointer"
                title="Slide to Zoom Lens"
              />

              <button
                type="button"
                onClick={() => zoomTo(zoom + 0.2, { duration: 200 })}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
                className="p-1 rounded border hover:text-[var(--accent-primary)] transition cursor-pointer"
                title="Zoom In"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => fitView({ padding: 0.2, duration: 400 })}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
                className="p-1 rounded border hover:text-[var(--accent-primary)] transition cursor-pointer"
                title="Recenter & Fit All"
              >
                <Compass className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
