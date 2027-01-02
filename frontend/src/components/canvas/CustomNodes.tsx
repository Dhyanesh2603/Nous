import React, { memo } from 'react';
import { Handle, Position } from '@xyflow/react';
import type { NodeProps } from '@xyflow/react';
import {
  FileCode,
  AlertTriangle,
  Code2,
} from 'lucide-react';
import type { GraphNodeData } from '../../types';

// Custom Module Node
export const ModuleNode: React.FC<NodeProps> = memo(({ data, selected }) => {
  const d = data as unknown as GraphNodeData;
  const name = d.name ?? d.label;
  return (
    <div
      className="module-node relative flex h-16 w-60 flex-col justify-center gap-0.5 rounded-lg border bg-[var(--bg-surface)] px-3 text-[var(--text-primary)]"
      style={{ borderColor: selected ? 'var(--accent-primary)' : 'var(--border-default)' }}
      title={name}
    >
      <Handle id="target-top" type="target" position={Position.Top} className="handle-dot" />
      <Handle id="source-bottom" type="source" position={Position.Bottom} className="handle-dot" />
      <Handle id="target-left" type="target" position={Position.Left} className="handle-dot" />
      <Handle id="source-right" type="source" position={Position.Right} className="handle-dot" />
      <h4 className="nous-module-label truncate text-xl font-semibold leading-tight">
        <span className="nous-module-name">{name}</span>
        <span className="nous-module-short-name">{name?.split('/').pop()}</span>
      </h4>
      <p className="nous-module-count text-sm text-[var(--text-secondary)]">{d.fileCount ?? 0} files</p>
    </div>
  );
});

// Custom File Node
export const FileNode: React.FC<NodeProps> = memo(({ data, selected }) => {
  const d = data as unknown as GraphNodeData;
  const isTarget = d.isTarget;
  const inCycle = d.inCycle;

  return (
    <div
      className="file-node relative rounded-xl border p-3 transition-all duration-200"
      style={{
        minWidth: 240,
        backgroundColor: isTarget ? 'var(--status-block-bg)' : 'var(--bg-surface)',
        borderColor: isTarget
          ? 'var(--status-block)'
          : selected
          ? 'var(--accent-primary)'
          : inCycle
          ? 'var(--status-warn)'
          : 'var(--border-default)',
        color: 'var(--text-primary)',
        boxShadow: selected ? '0 0 0 2px var(--accent-primary-soft)' : undefined,
      }}
    >
      <Handle id="target-top" type="target" position={Position.Top} className="handle-dot" />
      <Handle id="source-bottom" type="source" position={Position.Bottom} className="handle-dot" />
      <Handle id="target-left" type="target" position={Position.Left} className="handle-dot" />
      <Handle id="source-right" type="source" position={Position.Right} className="handle-dot" />

      <div className="flex items-center justify-between gap-2 pb-2">
        <div className="flex items-center gap-2 truncate">
          <FileCode className="w-4 h-4 flex-shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <div className="truncate">
            <h4 className="text-xs font-semibold truncate font-mono">{d.label}</h4>
            <p style={{ color: 'var(--text-muted)' }} className="text-[10px] truncate">
              {d.relativePath}
            </p>
          </div>
        </div>
        <span
          style={{
            backgroundColor: 'var(--accent-primary-soft)',
            color: 'var(--accent-primary)',
            borderColor: 'var(--border-subtle)',
          }}
          className="px-1.5 py-0.5 rounded text-[9px] font-mono border uppercase shrink-0"
        >
          {d.language}
        </span>
      </div>

      {inCycle && (
        <div
          style={{
            color: 'var(--status-warn)',
            backgroundColor: 'var(--status-warn-bg)',
            borderColor: 'var(--status-warn)',
          }}
          className="flex items-center gap-1 text-[10px] border rounded px-2 py-0.5 mb-2"
        >
          <AlertTriangle className="w-3 h-3 flex-shrink-0" />
          <span>Circular Dependency</span>
        </div>
      )}

      {d.symbols && d.symbols.length > 0 && (
        <div
          style={{ borderColor: 'var(--border-subtle)' }}
          className="flex flex-wrap gap-1 mt-1 pt-2 border-t"
        >
          {d.symbols.slice(0, 4).map((s, idx) => (
            <span
              key={idx}
              style={{
                backgroundColor: 'var(--bg-inset)',
                color: 'var(--text-secondary)',
                borderColor: 'var(--border-subtle)',
              }}
              className="text-[9px] font-mono px-1.5 py-0.5 rounded border"
            >
              {s.kind === 'class' ? 'C' : 'f'}: {s.name}
            </span>
          ))}
          {d.symbols.length > 4 && (
            <span style={{ color: 'var(--text-muted)' }} className="text-[9px] font-mono self-center">
              +{d.symbols.length - 4} more
            </span>
          )}
        </div>
      )}

      <div
        style={{
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-secondary)',
        }}
        className="flex items-center justify-between text-[10px] mt-2 pt-1.5 border-t font-mono"
      >
        <span>{d.lineCount || 0} LOC</span>
        <span>{d.symbolCount || 0} symbols</span>
        <span>{d.importCount || 0} imports</span>
      </div>
    </div>
  );
});

// Custom Symbol Node
export const SymbolNode: React.FC<NodeProps> = memo(({ data, selected }) => {
  const d = data as unknown as GraphNodeData;
  const isTarget = d.isTarget;
  const complexity = d.complexity ?? 1;

  const complexityStyle: React.CSSProperties =
    complexity >= 8
      ? { color: 'var(--status-block)', backgroundColor: 'var(--status-block-bg)', borderColor: 'var(--status-block)' }
      : complexity >= 4
      ? { color: 'var(--status-warn)', backgroundColor: 'var(--status-warn-bg)', borderColor: 'var(--status-warn)' }
      : { color: 'var(--status-pass)', backgroundColor: 'var(--status-pass-bg)', borderColor: 'var(--status-pass)' };

  return (
    <div
      className="symbol-node relative rounded-xl border p-3 transition-all duration-200"
      style={{
        minWidth: 220,
        backgroundColor: isTarget ? 'var(--status-block-bg)' : 'var(--bg-surface)',
        borderColor: isTarget
          ? 'var(--status-block)'
          : selected
          ? 'var(--accent-primary)'
          : 'var(--border-default)',
        color: 'var(--text-primary)',
        boxShadow: selected ? '0 0 0 2px var(--accent-primary-soft)' : undefined,
      }}
    >
      <Handle id="target-top" type="target" position={Position.Top} className="handle-dot" />
      <Handle id="source-bottom" type="source" position={Position.Bottom} className="handle-dot" />
      <Handle id="target-left" type="target" position={Position.Left} className="handle-dot" />
      <Handle id="source-right" type="source" position={Position.Right} className="handle-dot" />

      <div className="flex items-center justify-between gap-2 pb-1.5">
        <div className="flex items-center gap-1.5 truncate">
          <Code2 className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <h4 className="text-xs font-semibold truncate font-mono">{d.name}</h4>
        </div>
        <span
          style={{
            backgroundColor: 'var(--accent-primary-soft)',
            color: 'var(--accent-primary)',
            borderColor: 'var(--border-subtle)',
          }}
          className="px-1.5 py-0.5 rounded text-[9px] font-mono uppercase border shrink-0"
        >
          {d.kind}
        </span>
      </div>

      <p style={{ color: 'var(--text-muted)' }} className="text-[10px] truncate font-mono mb-2">
        {d.scope ? `${d.scope} · ` : ''}{d.relativePath}
      </p>

      {d.signature && (
        <div
          style={{
            backgroundColor: 'var(--bg-inset)',
            color: 'var(--text-secondary)',
            borderColor: 'var(--border-subtle)',
          }}
          className="rounded p-1.5 text-[10px] font-mono border truncate mb-2"
        >
          {d.signature}
        </div>
      )}

      <div
        style={{ borderColor: 'var(--border-subtle)' }}
        className="flex items-center justify-between text-[10px] pt-1 border-t font-mono"
      >
        <span style={{ color: 'var(--text-secondary)' }}>
          L{d.startLine}-{d.endLine}
        </span>
        <span style={complexityStyle} className="px-1.5 py-0.5 rounded border text-[9px]">
          CC: {complexity}
        </span>
      </div>
    </div>
  );
});

export const nodeTypes = {
  moduleNode: ModuleNode,
  fileNode: FileNode,
  symbolNode: SymbolNode,
};
