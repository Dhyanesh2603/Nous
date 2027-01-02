import React from 'react';
import { AlertOctagon } from 'lucide-react';
import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
} from '@xyflow/react';
import type { EdgeProps } from '@xyflow/react';

export const CustomEdge: React.FC<EdgeProps> = ({
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  label,
  animated,
  data,
}) => {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  const isBlastRadius = (data as any)?.isBlastRadius;

  return (
    <>
      <BaseEdge
        path={edgePath}
        markerEnd={markerEnd}
        style={{
          stroke: isBlastRadius ? '#f43f5e' : (style.stroke || '#475569'),
          strokeWidth: isBlastRadius ? 2.5 : (style.strokeWidth || 1.5),
          strokeDasharray: animated ? '5,5' : undefined,
          ...style,
        }}
      />
      {label && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: 'absolute',
              transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
              pointerEvents: 'all',
            }}
            className="nous-edge-label nodrag nopan px-1.5 py-0.5 rounded text-[9px] font-mono bg-[var(--bg-inset)] text-[var(--text-secondary)] border border-[var(--border-subtle)] backdrop-blur-sm truncate max-w-[140px]"
          >
            {label}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
};

export const DriftViolationEdge: React.FC<EdgeProps> = ({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  style = {},
  markerEnd,
  data,
}) => {
  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });

  return (
    <>
      {/* Glowing Red Underline */}
      <path
        id={`${id}-glow`}
        className="react-flow__edge-path"
        d={edgePath}
        stroke="#f43f5e"
        strokeWidth={6}
        strokeOpacity={0.3}
        fill="none"
      />

      {/* Animated Dashed Violation Path */}
      <path
        id={id}
        style={style}
        className="react-flow__edge-path animate-pulse"
        d={edgePath}
        stroke="#f43f5e"
        strokeWidth={2.5}
        strokeDasharray="6,4"
        markerEnd={markerEnd}
        fill="none"
      />

      {/* Edge Warning Badge */}
      <EdgeLabelRenderer>
        <div
          style={{
            position: 'absolute',
            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
            pointerEvents: 'all',
          }}
          className="nodrag nopan flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-950 border border-rose-500 text-rose-300 text-[10px] font-semibold shadow-lg shadow-rose-950/80 cursor-pointer hover:scale-105 transition-transform"
          title={(data as any)?.violationMessage || 'Clean Architecture Boundary Violation'}
        >
          <AlertOctagon className="w-3 h-3 text-rose-400" />
          <span>Violation</span>
        </div>
      </EdgeLabelRenderer>
    </>
  );
};

export const edgeTypes = {
  custom: CustomEdge,
  driftViolation: DriftViolationEdge,
};

