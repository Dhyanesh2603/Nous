import React, { useState, useEffect, useRef } from 'react';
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
  onOpenFile: (path: string) => void;
  onCalculateBlastRadius: (nodeId: string, nodeType?: 'symbol' | 'file') => void;
  onTraceSequence?: (symbolId: string) => void;
  onAskArchitectAI?: (nodeId: string, label: string) => void;
  onSimulateRipple?: (nodeId: string, nodeType: 'file' | 'symbol') => void;
}

export const NodeInspector: React.FC<NodeInspectorProps> = ({
  node,
  onClose,
  onOpenFile,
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

    // Load symbol facts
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

  const closeButton = useRef<HTMLButtonElement>(null);
  const nodeId = node?.id;
  useEffect(() => {
    if (nodeId && window.matchMedia('(width < 64rem)').matches) closeButton.current?.focus();
  }, [nodeId]);

  if (!node) return null;

  const isModule = node.id.startsWith('mod::') || node.fileCount !== undefined;
  const isSymbol = !isModule && (!!node.kind || node.id.includes('::'));
  const isFile = !isModule && !isSymbol;
  const moduleStats = [
    { label: 'Files', value: node.fileCount },
    { label: 'Instability', value: node.instability },
    { label: 'Incoming dependencies', value: node.afferentCoupling },
    { label: 'Outgoing dependencies', value: node.efferentCoupling },
  ];

  const handleCopy = async () => {
    const textToCopy = node.filePath || node.relativePath || node.name || node.label || '';
    const ok = await copyToClipboard(textToCopy);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <aside aria-label="Graph inspector" className="absolute inset-0 z-20 flex min-h-0 min-w-0 flex-col bg-[var(--bg-surface)] text-[var(--text-primary)] lg:static lg:w-[min(36vw,26rem)] lg:shrink-0 lg:border-l lg:border-[var(--border-subtle)]">
      {/* Header */}
      <div className="p-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3 bg-[var(--bg-inset)]">
        <div className="flex items-center gap-2.5 truncate">
          <div className="p-2 rounded-lg bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border border-[var(--border-strong)] flex-shrink-0">
            {isModule ? <Layers className="w-5 h-5" /> : isFile ? <FileCode className="w-5 h-5" /> : <Code2 className="w-5 h-5" />}
          </div>
          <div className="truncate">
            <h3 className="text-sm font-bold text-[var(--text-primary)] truncate font-mono">
              {node.name || node.label}
            </h3>
            <p className="text-[11px] text-[var(--text-secondary)] truncate font-mono">
              {node.relativePath || (isModule ? 'Architectural Module' : node.id)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={handleCopy}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition"
            title="Copy path"
          >
            {copied ? <Check className="w-4 h-4 text-[var(--status-pass)]" /> : <Copy className="w-4 h-4" />}
          </button>
          <button
            ref={closeButton}
            aria-label="Close graph inspector"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Action Bar */}
      <div className="p-3 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] flex flex-wrap items-center gap-2">
        <button
          onClick={() => onCalculateBlastRadius(node.id, isSymbol ? 'symbol' : 'file')}
          className="flex-1 py-2 px-3 rounded-lg bg-[var(--status-block-bg)] hover:brightness-110 border border-[var(--status-block)] text-[var(--status-block)] font-semibold text-xs transition flex items-center justify-center gap-2"
        >
          <Zap className="w-3.5 h-3.5 fill-current" />
          Blast Radius
        </button>

        {isSymbol && onTraceSequence && (
          <button
            onClick={() => onTraceSequence(node.id)}
            className="py-2 px-3 rounded-lg bg-[var(--accent-primary-soft)] hover:brightness-110 border border-[var(--border-strong)] text-[var(--accent-primary)] font-semibold text-xs transition flex items-center justify-center gap-2"
            title="Trace execution sequence"
          >
            <Workflow className="w-3.5 h-3.5" />
            Trace Flow
          </button>
        )}

        {onAskArchitectAI && (
          <button
            onClick={() => onAskArchitectAI(node.id, node.label || node.id)}
            className="py-2 px-3 rounded-lg bg-[var(--accent-primary-soft)] hover:bg-[var(--accent-primary-soft)] border border-[var(--border-strong)] text-[var(--accent-primary)] font-semibold text-xs transition flex items-center justify-center gap-1.5"
            title="Ask Architect AI to explain this component"
          >
            <Sparkles className="w-3.5 h-3.5 text-[var(--accent-primary)] animate-pulse" />
            Ask AI
          </button>
        )}

        {onSimulateRipple && (
          <button
            onClick={() => onSimulateRipple(node.id, isSymbol ? 'symbol' : 'file')}
            className="py-2 px-3 rounded-lg bg-[var(--status-block-bg)] hover:brightness-110 border border-[var(--status-block)] text-[var(--status-block)] font-semibold text-xs transition flex items-center justify-center gap-1.5"
            title="Simulate Ripple Effect & Failure Cascade"
          >
            <Activity className="w-3.5 h-3.5 text-[var(--status-block)] animate-pulse" />
            Ripple
          </button>
        )}
      </div>

      {/* Navigation Tabs */}
      <div className="px-4 border-b border-[var(--border-subtle)] flex items-center gap-4 text-xs font-semibold">
        <button
          onClick={() => setActiveTab('overview')}
          className={`py-3 border-b-2 transition ${
            activeTab === 'overview'
              ? 'border-[var(--border-strong)] text-[var(--accent-primary)]'
              : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          Overview
        </button>
        {!isModule && (
          <button
            onClick={() => setActiveTab('code')}
            className={`py-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'code'
                ? 'border-[var(--border-strong)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            Code
          </button>
        )}
        {!isModule && (
          <button
            onClick={() => setActiveTab('facts')}
            className={`py-3 border-b-2 transition flex items-center gap-1.5 ${
              activeTab === 'facts'
                ? 'border-[var(--border-strong)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            RipEx Facts {symbolFacts && `(${symbolFacts.total_facts})`}
          </button>
        )}
      </div>

      {/* Tab Content */}
      <div className="p-4 flex-1 overflow-y-auto space-y-4">
        {activeTab === 'overview' ? (
          <>
            {/* Quick Metrics */}
            <div className="grid grid-cols-2 gap-2 text-xs font-mono">
              {isModule && moduleStats.map(({ label, value }) => value !== undefined && (
                <div key={label} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2.5">
                  <span className="block text-xs text-[var(--text-secondary)]">{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
              {node.language && (
                <div className="p-2.5 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
                  <span className="text-[var(--text-secondary)] block text-[10px]">Language</span>
                  <span className="font-bold text-[var(--text-primary)] uppercase">{node.language}</span>
                </div>
              )}
              {node.lineCount !== undefined && (
                <div className="p-2.5 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
                  <span className="text-[var(--text-secondary)] block text-[10px]">Lines of Code</span>
                  <span className="font-bold text-[var(--text-primary)]">{node.lineCount} LOC</span>
                </div>
              )}
              {node.symbolCount !== undefined && (
                <div className="p-2.5 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
                  <span className="text-[var(--text-secondary)] block text-[10px]">AST Symbols</span>
                  <span className="font-bold text-[var(--text-primary)]">{node.symbolCount}</span>
                </div>
              )}
              {node.complexity !== undefined && (
                <div className="p-2.5 rounded-lg bg-[var(--bg-inset)] border border-[var(--border-subtle)]">
                  <span className="text-[var(--text-secondary)] block text-[10px]">Cyclomatic</span>
                  <span className={`font-bold ${node.complexity > 10 ? 'text-[var(--status-warn)]' : 'text-[var(--text-primary)]'}`}>
                    v(G) = {node.complexity}
                  </span>
                </div>
              )}
            </div>

            {/* Signature & Docstring */}
            {node.signature && (
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                  Signature
                </span>
                <div className="p-3 bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-lg text-xs font-mono text-[var(--accent-primary)] break-all">
                  {node.signature}
                </div>
              </div>
            )}

            {node.docstring && (
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                  Docstring / Description
                </span>
                <div className="p-3 bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded-lg text-xs text-[var(--text-secondary)] italic">
                  "{node.docstring}"
                </div>
              </div>
            )}

            {/* In-Module Files list if module */}
            {isModule && node.files && node.files.length > 0 && (
              <div className="space-y-2">
                <span className="text-[11px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider">
                  Contained Files ({node.files.length})
                </span>
                <div className="max-h-60 overflow-y-auto space-y-1 font-mono text-xs">
                  {node.files.map((file) => (
                    <button
                      key={file}
                      type="button"
                      onClick={() => onOpenFile(file)}
                      title={file}
                      className="flex w-full items-center gap-2 rounded border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-2 text-left text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
                    >
                      <FileCode className="size-3.5 shrink-0 text-[var(--accent-primary)]" />
                      <span className="truncate">{file}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </>
        ) : activeTab === 'code' ? (
          isLoadingFile ? (
            <div className="py-12 text-center text-[var(--text-secondary)] text-xs">Loading code slice...</div>
          ) : fileContent ? (
            <CodePreview
              content={fileContent.content}
              language={fileContent.language}
              startLine={fileContent.start_line}
              endLine={fileContent.end_line}
            />
          ) : (
            <div className="py-12 text-center text-[var(--text-muted)] text-xs">No code preview available.</div>
          )
        ) : (
          /* RipEx Facts Tab */
          isLoadingFacts ? (
            <div className="py-12 text-center text-[var(--text-secondary)] text-xs">Loading RipEx relational facts...</div>
          ) : symbolFacts ? (
            <div className="space-y-4 font-mono text-xs">
              <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 flex items-center justify-between">
                <span>RipEx Provenance Facts</span>
                <span className="font-bold">{symbolFacts.total_facts} Relations</span>
              </div>

              {symbolFacts.calls_made.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] text-[var(--text-secondary)] font-semibold uppercase">Calls Made ({symbolFacts.calls_made.length})</span>
                  {symbolFacts.calls_made.map((f) => (
                    <div key={f.id} className="p-2 bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded flex items-center justify-between">
                      <span className="text-[var(--accent-primary)]">{f.object_id}()</span>
                      <span className="text-[var(--text-muted)] text-[10px]">Line {f.line_number}</span>
                    </div>
                  ))}
                </div>
              )}

              {symbolFacts.called_by.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] text-[var(--text-secondary)] font-semibold uppercase">Called By ({symbolFacts.called_by.length})</span>
                  {symbolFacts.called_by.map((f) => (
                    <div key={f.id} className="p-2 bg-[var(--bg-inset)] border border-[var(--border-subtle)] rounded flex items-center justify-between">
                      <span className="text-[var(--status-pass)]">{f.subject_id.split('::').pop()}</span>
                      <span className="text-[var(--text-muted)] text-[10px]">{f.relative_path}:{f.line_number}</span>
                    </div>
                  ))}
                </div>
              )}

              {symbolFacts.instantiates.length > 0 && (
                <div className="space-y-1.5">
                  <span className="text-[11px] text-[var(--text-secondary)] font-semibold uppercase">Instantiates ({symbolFacts.instantiates.length})</span>
                  {symbolFacts.instantiates.map((f) => (
                    <div key={f.id} className="p-2 bg-[var(--bg-inset)] border border-[var(--status-warn)] rounded flex items-center justify-between">
                      <span className="text-[var(--status-warn)]">new {f.object_id}()</span>
                      <span className="text-[var(--text-muted)] text-[10px]">Line {f.line_number}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="py-12 text-center text-[var(--text-muted)] text-xs">No relational facts found.</div>
          )
        )}
      </div>
    </aside>
  );
};
