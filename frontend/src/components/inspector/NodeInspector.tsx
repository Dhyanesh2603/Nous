import React, { useState, useEffect } from 'react';
import {
  X,
  Zap,
  Code2,
  FileCode,
  Layers,
  Copy,
  Check,
  Workflow,
  Database,
  Sparkles,
  Activity,
} from 'lucide-react';
import type { GraphNodeData, FileContentResponse, SymbolFactsResponse } from '../../types';
import { fetchFileContent, fetchSymbolFacts } from '../../services/api';
import { copyToClipboard } from '../../utils/clipboard';
import { CodePreview } from './CodePreview';

interface NodeInspectorProps {
  node: GraphNodeData | null;
  onClose: () => void;
  onCalculateBlastRadius: (nodeId: string, nodeType?: 'symbol' | 'file') => void;
  onTraceSequence?: (symbolId: string) => void;
  onAskArchitectAI?: (nodeId: string, label: string) => void;
  onSimulateRipple?: (nodeId: string, nodeType: 'file' | 'symbol') => void;
}

export const NodeInspector: React.FC<NodeInspectorProps> = ({
  node,
  onClose,
  onCalculateBlastRadius,
  onTraceSequence,
  onAskArchitectAI,
  onSimulateRipple,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'code' | 'facts'>('overview');
  const [fileContent, setFileContent] = useState<FileContentResponse | null>(null);
  const [symbolFacts, setSymbolFacts] = useState<SymbolFactsResponse | null>(null);
  const [isLoadingFile, setIsLoadingFile] = useState(false);
  const [isLoadingFacts, setIsLoadingFacts] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!node) {
      setFileContent(null);
      setSymbolFacts(null);
      setIsLoadingFile(false);
      setIsLoadingFacts(false);
      return;
    }

    let cancelled = false;
    const filePath = node.filePath || node.relativePath || (node.id.startsWith('mod::') ? null : node.id);
    if (filePath && !node.id.startsWith('mod::')) {
      setIsLoadingFile(true);
      fetchFileContent(filePath, node.startLine, node.endLine)
        .then((res) => {
          if (!cancelled) setFileContent(res);
        })
        .catch((err) => {
          if (!cancelled) {
            console.error('Failed to load file content:', err);
            setFileContent(null);
          }
        })
        .finally(() => {
          if (!cancelled) setIsLoadingFile(false);
        });
    } else {
      setFileContent(null);
      setIsLoadingFile(false);
    }

    if (!node.id.startsWith('mod::')) {
      setIsLoadingFacts(true);
      fetchSymbolFacts(node.id)
        .then((res) => {
          if (!cancelled) setSymbolFacts(res);
        })
        .catch((err) => {
          if (!cancelled) {
            console.error('Failed to load facts:', err);
            setSymbolFacts(null);
          }
        })
        .finally(() => {
          if (!cancelled) setIsLoadingFacts(false);
        });
    } else {
      setSymbolFacts(null);
      setIsLoadingFacts(false);
    }

    return () => {
      cancelled = true;
    };
  }, [node]);

  if (!node) return null;

  const isModule = node.id.startsWith('mod::') || node.fileCount !== undefined;
  const isSymbol = !!node.kind || node.id.includes('::');
  const isFile = !isModule && !isSymbol;

  const handleCopy = async () => {
    const textToCopy = node.filePath || node.relativePath || node.name || node.label || '';
    const ok = await copyToClipboard(textToCopy);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <aside
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-default)',
        color: 'var(--text-primary)',
      }}
      className="fixed right-0 top-[95px] bottom-0 w-96 max-w-[92vw] md:w-[460px] border-l flex flex-col z-40"
    >
      {/* Header */}
      <div
        style={{
          backgroundColor: 'var(--bg-shell)',
          borderColor: 'var(--border-subtle)',
        }}
        className="p-4 border-b flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-default)',
              color: 'var(--accent-primary)',
            }}
            className="p-2 rounded-md border shrink-0"
          >
            {isModule ? <Layers className="w-4 h-4" /> : isFile ? <FileCode className="w-4 h-4" /> : <Code2 className="w-4 h-4" />}
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-semibold truncate font-mono">
              {node.name || node.label}
            </h3>
            <p style={{ color: 'var(--text-muted)' }} className="text-xs truncate font-mono">
              {node.relativePath || (isModule ? 'Architectural Module' : node.id)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            style={{ color: 'var(--text-secondary)' }}
            className="p-1.5 rounded-md hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
            title="Copy path"
          >
            {copied ? <Check className="w-4 h-4" style={{ color: 'var(--status-pass)' }} /> : <Copy className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inspector"
            style={{ color: 'var(--text-secondary)' }}
            className="p-1.5 rounded-md hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Action Bar */}
      <div
        style={{ borderColor: 'var(--border-subtle)' }}
        className="p-3 border-b flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          onClick={() => onCalculateBlastRadius(node.id, isSymbol ? 'symbol' : 'file')}
          style={{
            backgroundColor: 'var(--status-block-bg)',
            borderColor: 'var(--status-block)',
            color: 'var(--status-block)',
          }}
          className="flex-1 py-1.5 px-3 rounded-md border font-medium text-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Zap className="w-3.5 h-3.5" />
          Blast Radius
        </button>

        {isSymbol && onTraceSequence && (
          <button
            type="button"
            onClick={() => onTraceSequence(node.id)}
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
            className="py-1.5 px-3 rounded-md border font-medium text-xs hover:border-[var(--border-strong)] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            title="Trace execution sequence"
          >
            <Workflow className="w-3.5 h-3.5" />
            Trace
          </button>
        )}

        {onAskArchitectAI && (
          <button
            type="button"
            onClick={() => onAskArchitectAI(node.id, node.label || node.id)}
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
            className="py-1.5 px-3 rounded-md border font-medium text-xs hover:border-[var(--border-strong)] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            title="Ask Architect AI to explain this component"
          >
            <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            Ask AI
          </button>
        )}

        {onSimulateRipple && (
          <button
            type="button"
            onClick={() => onSimulateRipple(node.id, isSymbol ? 'symbol' : 'file')}
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
            className="py-1.5 px-3 rounded-md border font-medium text-xs hover:border-[var(--border-strong)] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            title="Simulate Ripple Effect & Failure Cascade"
          >
            <Activity className="w-3.5 h-3.5" style={{ color: 'var(--status-warn)' }} />
            Ripple
          </button>
        )}
      </div>

      {/* Navigation Tabs */}
      <div
        style={{ borderColor: 'var(--border-subtle)' }}
        className="px-4 border-b flex items-center gap-4 text-xs font-medium"
      >
        <button
          type="button"
          onClick={() => setActiveTab('overview')}
          style={{
            borderBottomColor: activeTab === 'overview' ? 'var(--accent-primary)' : 'transparent',
            color: activeTab === 'overview' ? 'var(--text-primary)' : 'var(--text-secondary)',
          }}
          className="py-2.5 border-b-2 transition-colors cursor-pointer"
        >
          Overview
        </button>
        {!isModule && (
          <button
            type="button"
            onClick={() => setActiveTab('code')}
            style={{
              borderBottomColor: activeTab === 'code' ? 'var(--accent-primary)' : 'transparent',
              color: activeTab === 'code' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
            className="py-2.5 border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5" />
            Code
          </button>
        )}
        {!isModule && (
          <button
            type="button"
            onClick={() => setActiveTab('facts')}
            style={{
              borderBottomColor: activeTab === 'facts' ? 'var(--accent-primary)' : 'transparent',
              color: activeTab === 'facts' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
            className="py-2.5 border-b-2 transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
            Facts {symbolFacts ? `(${symbolFacts.total_facts})` : ''}
          </button>
        )}
      </div>

      {/* Tab Content */}
      <div className="p-4 flex-1 overflow-y-auto space-y-4">
        {activeTab === 'overview' ? (
          <>
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              {node.language && (
                <div
                  style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
                  className="p-2.5 rounded-md border"
                >
                  <span style={{ color: 'var(--text-muted)' }} className="block font-sans text-[11px]">
                    Language
                  </span>
                  <span className="font-semibold uppercase mt-0.5 block">{node.language}</span>
                </div>
              )}
              {node.lineCount !== undefined && (
                <div
                  style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
                  className="p-2.5 rounded-md border"
                >
                  <span style={{ color: 'var(--text-muted)' }} className="block font-sans text-[11px]">
                    Lines of code
                  </span>
                  <span className="font-semibold tabular-nums mt-0.5 block">{node.lineCount} LOC</span>
                </div>
              )}
              {node.symbolCount !== undefined && (
                <div
                  style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
                  className="p-2.5 rounded-md border"
                >
                  <span style={{ color: 'var(--text-muted)' }} className="block font-sans text-[11px]">
                    AST symbols
                  </span>
                  <span className="font-semibold tabular-nums mt-0.5 block">{node.symbolCount}</span>
                </div>
              )}
              {node.complexity !== undefined && (
                <div
                  style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
                  className="p-2.5 rounded-md border"
                >
                  <span style={{ color: 'var(--text-muted)' }} className="block font-sans text-[11px]">
                    Cyclomatic
                  </span>
                  <span
                    style={{ color: node.complexity > 10 ? 'var(--status-warn)' : 'var(--text-primary)' }}
                    className="font-semibold tabular-nums mt-0.5 block"
                  >
                    v(G) = {node.complexity}
                  </span>
                </div>
              )}
            </div>

            {node.signature && (
              <div className="space-y-1.5">
                <span style={{ color: 'var(--text-secondary)' }} className="text-xs font-medium">
                  Signature
                </span>
                <div
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--accent-primary)',
                  }}
                  className="p-3 border rounded-md text-xs font-mono break-all"
                >
                  {node.signature}
                </div>
              </div>
            )}

            {node.docstring && (
              <div className="space-y-1.5">
                <span style={{ color: 'var(--text-secondary)' }} className="text-xs font-medium">
                  Description
                </span>
                <div
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                  className="p-3 border rounded-md text-xs leading-relaxed"
                >
                  {node.docstring}
                </div>
              </div>
            )}

            {isModule && node.files && node.files.length > 0 && (
              <div className="space-y-2">
                <span style={{ color: 'var(--text-secondary)' }} className="text-xs font-medium">
                  Contained files ({node.files.length})
                </span>
                <div className="max-h-60 overflow-y-auto space-y-1 font-mono text-xs">
                  {node.files.map((f, idx) => (
                    <div
                      key={idx}
                      style={{
                        backgroundColor: 'var(--bg-inset)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                      className="p-2 border rounded flex items-center gap-2"
                    >
                      <FileCode className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                      <span className="truncate">{f}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : activeTab === 'code' ? (
          isLoadingFile ? (
            <div style={{ color: 'var(--text-muted)' }} className="py-12 text-center text-xs">
              Loading code slice...
            </div>
          ) : fileContent ? (
            <CodePreview
              content={fileContent.content}
              language={fileContent.language}
              startLine={fileContent.start_line}
              endLine={fileContent.end_line}
            />
          ) : (
            <div style={{ color: 'var(--text-muted)' }} className="py-12 text-center text-xs">
              No code preview available.
            </div>
          )
        ) : isLoadingFacts ? (
          <div style={{ color: 'var(--text-muted)' }} className="py-12 text-center text-xs">
            Loading relational facts...
          </div>
        ) : symbolFacts ? (
          <div className="space-y-4 font-mono text-xs">
            <div
              style={{
                backgroundColor: 'var(--bg-inset)',
                borderColor: 'var(--border-default)',
              }}
              className="p-3 rounded-md border flex items-center justify-between"
            >
              <span>Provenance facts</span>
              <span className="font-semibold tabular-nums">{symbolFacts.total_facts} relations</span>
            </div>

            {symbolFacts.calls_made.length > 0 && (
              <div className="space-y-1.5">
                <span style={{ color: 'var(--text-secondary)' }} className="text-xs font-sans font-medium">
                  Calls made ({symbolFacts.calls_made.length})
                </span>
                {symbolFacts.calls_made.map((f) => (
                  <div
                    key={f.id}
                    style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
                    className="p-2 border rounded flex items-center justify-between"
                  >
                    <span style={{ color: 'var(--accent-primary)' }}>{f.object_id}()</span>
                    <span style={{ color: 'var(--text-muted)' }} className="text-[11px]">
                      Line {f.line_number}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {symbolFacts.called_by.length > 0 && (
              <div className="space-y-1.5">
                <span style={{ color: 'var(--text-secondary)' }} className="text-xs font-sans font-medium">
                  Called by ({symbolFacts.called_by.length})
                </span>
                {symbolFacts.called_by.map((f) => (
                  <div
                    key={f.id}
                    style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
                    className="p-2 border rounded flex items-center justify-between"
                  >
                    <span style={{ color: 'var(--status-pass)' }}>{f.subject_id.split('::').pop()}</span>
                    <span style={{ color: 'var(--text-muted)' }} className="text-[11px]">
                      {f.relative_path}:{f.line_number}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {symbolFacts.instantiates.length > 0 && (
              <div className="space-y-1.5">
                <span style={{ color: 'var(--text-secondary)' }} className="text-xs font-sans font-medium">
                  Instantiates ({symbolFacts.instantiates.length})
                </span>
                {symbolFacts.instantiates.map((f) => (
                  <div
                    key={f.id}
                    style={{ backgroundColor: 'var(--bg-inset)', borderColor: 'var(--border-subtle)' }}
                    className="p-2 border rounded flex items-center justify-between"
                  >
                    <span style={{ color: 'var(--status-warn)' }}>new {f.object_id}()</span>
                    <span style={{ color: 'var(--text-muted)' }} className="text-[11px]">
                      Line {f.line_number}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div style={{ color: 'var(--text-muted)' }} className="py-12 text-center text-xs">
            No relational facts found.
          </div>
        )}
      </div>
    </aside>
  );
};
