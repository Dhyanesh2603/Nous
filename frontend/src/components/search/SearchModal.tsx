import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Zap,
  FolderOpen,
  ArrowRight,
  Terminal,
  Search,
  MessageSquareCode,
  RefreshCw,
  Cpu,
  AlertTriangle,
  FileCode2,
  CheckCircle2,
} from 'lucide-react';
import { DialogShell } from '../ui/DialogShell';
import type { DeepToolId, WorkspaceId } from '../ui/AppShell';
import { TOOL_CATEGORIES, TOOLS_CATALOG } from '../../toolsCatalog';
import type {
  SearchResultItem,
  FusionMethod,
  FusedResult,
  DSLResultItem,
  SmartQueryResponse,
  AgentQAResponse,
  CitedChunk,
  RetrievalIndexStatus,
} from '../../types';
import {
  smartSearch,
  askCodebaseQA,
  getRetrievalIndexStatus,
  triggerIncrementalIndexUpdate,
  buildSemanticIndex,
} from '../../services/api';

interface SearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelectResult: (result: SearchResultItem) => void;
  onCalculateBlastRadius: (nodeId: string) => void;
  onSelectWorkspace: (workspace: WorkspaceId) => void;
  onOpenTool: (tool: DeepToolId) => void;
  onOpenExport: () => void;
  onOpenIngest: () => void;
}

type ModalTab = 'search' | 'qa' | 'commands';

const DSL_CHIPS = [
  'func:',
  'lang:python',
  'calls:',
  'called_by:',
  'path:',
  'kind:class',
  'imports:',
];

const QA_STARTERS = [
  'What would break if I change decode_token?',
  'How does authentication flow in this codebase?',
  'Which modules import jwt_utils?',
];

function fusedToSearchResult(item: FusedResult): SearchResultItem {
  return {
    id: item.chunk_id || String(item.doc_id),
    symbol_name: item.symbol_name ?? undefined,
    symbol_kind: item.symbol_kind ?? undefined,
    file_path: item.file_path,
    relative_path: item.relative_path,
    start_line: item.start_line,
    end_line: item.end_line,
    matched_snippet: item.snippet,
    context_header: item.context_header,
    score: item.final_score,
    match_type: item.fusion_method,
    node_id: item.symbol_id || item.file_path || item.chunk_id,
  };
}

function dslToSearchResult(item: DSLResultItem): SearchResultItem {
  return {
    id: item.chunk_id || String(item.doc_id),
    symbol_name: item.symbol_name ?? undefined,
    symbol_kind: item.symbol_kind ?? undefined,
    file_path: item.file_path,
    relative_path: item.relative_path,
    start_line: item.start_line,
    end_line: item.end_line,
    matched_snippet: item.snippet,
    context_header: item.context_header,
    score: item.score,
    match_type: 'dsl',
    node_id: item.symbol_id || item.file_path || item.chunk_id,
  };
}

function citationToSearchResult(c: CitedChunk): SearchResultItem {
  return {
    id: `citation-${c.doc_id}`,
    symbol_name: c.symbol_name ?? undefined,
    symbol_kind: c.symbol_kind ?? undefined,
    file_path: c.relative_path,
    relative_path: c.relative_path,
    start_line: c.start_line,
    end_line: c.end_line,
    matched_snippet: c.snippet,
    context_header: `${c.relative_path}:${c.start_line}-${c.end_line}`,
    score: c.score,
    match_type: c.source_tool,
    node_id: c.relative_path,
  };
}

export const SearchModal: React.FC<SearchModalProps> = ({
  isOpen,
  onClose,
  onSelectResult,
  onCalculateBlastRadius,
  onSelectWorkspace,
  onOpenTool,
  onOpenExport,
  onOpenIngest,
}) => {
  const [activeTab, setActiveTab] = useState<ModalTab>('search');
  const [query, setQuery] = useState('');
  const [fusionMethod, setFusionMethod] = useState<FusionMethod>('rrf');
  const [selectedKind, setSelectedKind] = useState<string | undefined>(undefined);
  const [smartResponse, setSmartResponse] = useState<SmartQueryResponse | null>(null);
  const [searchError, setSearchError] = useState<{ detail: string; position?: number } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  // Index telemetry & maintenance actions
  const [indexStatus, setIndexStatus] = useState<RetrievalIndexStatus | null>(null);
  const [isUpdatingIndex, setIsUpdatingIndex] = useState(false);
  const [isBuildingHnsw, setIsBuildingHnsw] = useState(false);
  const [indexBanner, setIndexBanner] = useState<string | null>(null);

  // Agentic Q&A state
  const [qaQuestion, setQaQuestion] = useState('');
  const [qaUseLlm, setQaUseLlm] = useState(false);
  const [qaLoading, setQaLoading] = useState(false);
  const [qaResponse, setQaResponse] = useState<AgentQAResponse | null>(null);
  const [qaError, setQaError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const qaInputRef = useRef<HTMLInputElement>(null);

  const workspaceCommands: { id: WorkspaceId; title: string }[] = [
    { id: 'pulse', title: 'Overview' },
    { id: 'graph', title: 'Graph' },
    { id: 'context', title: 'Context Compiler' },
    { id: 'memory', title: 'Repository Memory' },
    { id: 'analysts', title: 'Analysts' },
    { id: 'agents', title: 'MCP' },
    { id: 'tools', title: 'All Tools' },
  ];
  const commandActions = [
    ...workspaceCommands.map(({ id, title }) => ({
      id, title, subtitle: 'Open workspace', aliases: '', icon: FolderOpen,
      action: () => onSelectWorkspace(id),
    })),
    { id: 'switch', title: 'Switch repository', subtitle: '', aliases: 'load ingest', icon: FolderOpen, action: onOpenIngest },
    { id: 'export', title: 'Export graph and report', subtitle: '', aliases: 'png svg json', icon: FolderOpen, action: onOpenExport },
    ...TOOLS_CATALOG.map((tool) => ({
      id: tool.id,
      title: tool.name,
      subtitle: TOOL_CATEGORIES.find((category) => category.id === tool.category)?.label || '',
      aliases: tool.aliases + ' ' + tool.desc,
      icon: tool.icon,
      action: () => onOpenTool(tool.id),
    })),
  ];

  const refreshIndexStatus = useCallback(async () => {
    try {
      const status = await getRetrievalIndexStatus();
      setIndexStatus(status);
    } catch {
      setIndexStatus(null);
    }
  }, []);

  const searchReqIdRef = useRef(0);

  useEffect(() => {
    if (isOpen) {
      refreshIndexStatus();
    } else {
      setActiveTab('search');
      setQuery('');
      setSmartResponse(null);
      setSearchError(null);
      setSelectedIndex(0);
      setIndexBanner(null);
    }
  }, [isOpen, refreshIndexStatus]);

  useEffect(() => {
    if (!isOpen) return;
    const t = setTimeout(() => {
      if (activeTab === 'qa') {
        qaInputRef.current?.focus();
      } else {
        inputRef.current?.focus();
      }
    }, 50);
    return () => clearTimeout(t);
  }, [isOpen, activeTab]);

  const effectiveCommandMode = activeTab === 'commands' || query.startsWith('>');
  const cleanCmdQuery = query.startsWith('>')
    ? query.slice(1).trim().toLowerCase()
    : activeTab === 'commands'
      ? query.trim().toLowerCase()
      : '';

  const filteredCommands = commandActions.filter((command) =>
    [command.title, command.subtitle, command.aliases].some((text) => text.toLowerCase().includes(cleanCmdQuery)),
  );

  // Debounced smart query (Hybrid + DSL auto-routing) with stale-response guard
  useEffect(() => {
    const reqId = ++searchReqIdRef.current;
    if (activeTab !== 'search' || !query.trim() || query.startsWith('>')) {
      setSmartResponse(null);
      setSearchError(null);
      setIsLoading(false);
      return;
    }

    const timer = setTimeout(() => {
      setIsLoading(true);
      setSearchError(null);
      smartSearch(query, {
        method: fusionMethod,
        limit: 15,
        kind: selectedKind,
      })
        .then((res) => {
          if (reqId !== searchReqIdRef.current) return;
          setSmartResponse(res);
          setSelectedIndex(0);
        })
        .catch((err: any) => {
          if (reqId !== searchReqIdRef.current) return;
          const status = err?.response?.status;
          const data = err?.response?.data;
          if (status === 422 && data) {
            const detail =
              typeof data.detail === 'string'
                ? data.detail
                : data.detail?.detail || 'Invalid DSL syntax';
            const pos =
              typeof data.position === 'number'
                ? data.position
                : data.detail?.position;
            setSearchError({ detail, position: pos });
          } else {
            setSearchError({
              detail: data?.detail || 'Search failed — ensure a repository is loaded.',
            });
          }
          setSmartResponse(null);
        })
        .finally(() => {
          if (reqId === searchReqIdRef.current) {
            setIsLoading(false);
          }
        });
    }, 180);

    return () => clearTimeout(timer);
  }, [activeTab, query, fusionMethod, selectedKind]);

  const handleUpdateIndex = async () => {
    setIsUpdatingIndex(true);
    setIndexBanner(null);
    try {
      const rep = await triggerIncrementalIndexUpdate('auto', true);
      setIndexBanner(
        `Incremental update (${rep.mode}): +${rep.files_added.length} / ~${rep.files_modified.length} / -${rep.files_deleted.length} files, ${rep.terms_touched} terms touched (${rep.elapsed_ms.toFixed(1)} ms)`
      );
      await refreshIndexStatus();
    } catch (err: any) {
      setIndexBanner(err?.response?.data?.detail || 'Incremental update failed.');
    } finally {
      setIsUpdatingIndex(false);
    }
  };

  const handleBuildHnsw = async () => {
    setIsBuildingHnsw(true);
    setIndexBanner(null);
    try {
      const res = await buildSemanticIndex('auto');
      setIndexBanner(
        `HNSW built: ${res.live_count} vectors x ${res.dim}d (${res.provider}) in ${res.elapsed_ms.toFixed(0)} ms`
      );
      await refreshIndexStatus();
    } catch (err: any) {
      setIndexBanner(err?.response?.data?.detail || 'Semantic index build failed.');
    } finally {
      setIsBuildingHnsw(false);
    }
  };

  const handleRunQA = async (questionOverride?: string) => {
    const q = (questionOverride ?? qaQuestion).trim();
    if (!q) return;
    if (questionOverride !== undefined) setQaQuestion(q);
    setQaLoading(true);
    setQaError(null);
    try {
      const res = await askCodebaseQA(q, { max_steps: 5, use_llm: qaUseLlm });
      setQaResponse(res);
    } catch (err: any) {
      setQaError(err?.response?.data?.detail || 'Agentic Q&A failed — ensure a repository is loaded.');
    } finally {
      setQaLoading(false);
    }
  };

  const currentResultCount = effectiveCommandMode
    ? filteredCommands.length
    : smartResponse
      ? smartResponse.results.length
      : 0;

  const activeResultIndex = Math.min(selectedIndex, currentResultCount - 1);
  const activeOptionId = activeResultIndex >= 0 ? 'nous-search-option-' + activeResultIndex : undefined;

  useEffect(() => {
    if (isOpen && activeOptionId && document.activeElement === inputRef.current) {
      document.getElementById(activeOptionId)?.scrollIntoView({ block: 'nearest' });
    }
  }, [isOpen, activeOptionId]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      onClose();
      return;
    }
    if (activeTab === 'qa') return;
    // Do not hijack Enter/Arrow keys when the user explicitly tabbed onto a button
    const isSearchInput = e.target === inputRef.current;

    if (e.key === 'ArrowDown' && isSearchInput) {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < currentResultCount - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp' && isSearchInput) {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : prev));
    } else if (e.key === 'Enter' && isSearchInput) {
      e.preventDefault();
      if (effectiveCommandMode) {
        const command = filteredCommands[activeResultIndex];
        if (command) {
          onClose();
          command.action();
        }
      } else if (smartResponse && smartResponse.results[activeResultIndex]) {
        const raw = smartResponse.results[activeResultIndex];
        const mapped =
          smartResponse.mode === 'dsl'
            ? dslToSearchResult(raw as DSLResultItem)
            : fusedToSearchResult(raw as FusedResult);
        onSelectResult(mapped);
        onClose();
      }
    }
  };

  const appendDslChip = (chip: string) => {
    setActiveTab('search');
    const trimmed = query.trim();
    const next = trimmed ? `${trimmed} ${chip}` : chip;
    setQuery(next);
    setTimeout(() => inputRef.current?.focus(), 20);
  };

  if (!isOpen) return null;

  return (
    <DialogShell
      isOpen={isOpen}
      onClose={onClose}
      title="Search Nous"
      initialFocusRef={inputRef}
      maxWidthClass="w-[min(94vw,48rem)]"
    >
      <div onKeyDown={handleKeyDown}>
        {activeTab !== 'qa' && (
            <div className="p-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center gap-3 bg-[var(--bg-inset)]">
              {effectiveCommandMode ? (
                <Terminal className="w-5 h-5 text-[var(--status-warn)] flex-shrink-0" />
              ) : (
                <Search className="w-5 h-5 text-[var(--accent-primary)] flex-shrink-0" />
              )}
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-label={effectiveCommandMode ? 'Filter commands' : 'Search code'}
                aria-autocomplete="list"
                aria-expanded={currentResultCount > 0}
                aria-controls={currentResultCount > 0 ? 'nous-search-results' : undefined}
                aria-activedescendant={activeOptionId}
                value={query}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuery(val);
                  if (val.startsWith('>') && activeTab !== 'commands') {
                    setActiveTab('commands');
                  }
                  setSelectedIndex(0);
                }}
                placeholder={effectiveCommandMode ? 'Find a tool or workspace' : 'Search code or type a DSL query'}
                className="nous-input min-w-0 flex-1"
              />
              {query && (
                <button
                  aria-label="Clear search"
                  onClick={() => { setQuery(''); setSelectedIndex(0); inputRef.current?.focus(); }}
                  className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
        )}
        {/* Search modes */}
        <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              aria-pressed={!effectiveCommandMode && activeTab === 'search'}
              onClick={() => {
                setActiveTab('search');
                if (query.startsWith('>')) setQuery('');
              }}
              className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === 'search' && !query.startsWith('>')
                  ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border border-[var(--border-strong)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              Smart Search
            </button>
            <button
              aria-pressed={activeTab === 'qa'}
              onClick={() => setActiveTab('qa')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === 'qa'
                  ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border border-[var(--border-strong)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
              }`}
            >
              <MessageSquareCode className="w-3.5 h-3.5" />
              Agentic Q&amp;A
            </button>
            <button
              aria-pressed={effectiveCommandMode && activeTab !== 'qa'}
              onClick={() => { setSelectedIndex(0); setActiveTab('commands'); }}
              className={`px-3 py-1 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition ${
                activeTab === 'commands' || query.startsWith('>')
                  ? 'bg-amber-500/20 text-[var(--status-warn)] border border-amber-500/40'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              Commands (&gt;)
            </button>
          </div>
        </div>

        {indexBanner && (
          <div className="px-4 py-1.5 bg-[var(--accent-primary-soft)] border-b border-[var(--border-strong)] text-[11px] font-mono text-[var(--accent-primary)] flex items-center justify-between">
            <span>{indexBanner}</span>
            <button
              onClick={() => setIndexBanner(null)}
              className="text-[var(--accent-primary)] hover:text-[var(--accent-primary)]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ==================== TAB 1 & 3: SMART SEARCH / COMMANDS ==================== */}
        {activeTab !== 'qa' ? (
          <>
            {effectiveCommandMode ? (
              <div className="max-h-[26rem] overflow-y-auto p-2 space-y-1" role={filteredCommands.length ? "listbox" : undefined} id="nous-search-results" aria-label="Commands">
                {!filteredCommands.length && <p role="status" className="p-3 text-sm">No matching tools or workspaces.</p>}
                {filteredCommands.map((cmd, idx) => {
                  const Icon = cmd.icon;
                  const isSelected = idx === activeResultIndex;
                  return (
                    <div
                      key={cmd.id}
                      id={'nous-search-option-' + idx}
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => { onClose(); cmd.action(); }}
                      className={`p-2.5 rounded-xl cursor-pointer transition border flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-[var(--bg-surface-hover)] border-[var(--border-strong)] text-[var(--text-primary)] shadow-md'
                          : 'bg-[var(--bg-surface)] border-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className="p-1 text-[var(--accent-primary)] shrink-0"
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-[var(--text-primary)]">{cmd.title}</span>
                          </div>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate">{cmd.subtitle}</p>
                        </div>
                      </div>
                      <ArrowRight
                        className={`w-4 h-4 flex-shrink-0 transition ${
                          isSelected ? 'text-[var(--accent-primary)] translate-x-0.5' : 'text-[var(--text-muted)]'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <>
                <details className="border-b border-[var(--border-subtle)] px-4 py-2">
                  <summary className="cursor-pointer text-sm text-[var(--text-secondary)]">Search settings</summary>
                  <div className="pt-2">
          {/* Live Index Status + Action Buttons */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {indexStatus && (
              <span className="text-[var(--text-secondary)] hidden sm:inline">
                {indexStatus.live_doc_count} docs · {indexStatus.term_count} terms ·{' '}
                {indexStatus.has_semantic_index ? (
                  <span className="text-[var(--status-pass)]">
                    {indexStatus.semantic_vectors} HNSW vecs
                  </span>
                ) : (
                  <span className="text-[var(--text-muted)]">HNSW off</span>
                )}
              </span>
            )}
            <button
              onClick={handleUpdateIndex}
              disabled={isUpdatingIndex}
              className="px-2 py-0.5 rounded bg-[var(--bg-surface-hover)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] border border-[var(--border-default)] flex items-center gap-1 transition disabled:opacity-50"
              title="Run Phase 2 Incremental Index Update"
            >
              <RefreshCw className={`w-3 h-3 ${isUpdatingIndex ? 'animate-spin' : ''}`} />
              Update
            </button>
            <button
              onClick={handleBuildHnsw}
              disabled={isBuildingHnsw}
              className="px-2 py-0.5 rounded bg-[var(--bg-surface-hover)] hover:bg-[var(--bg-surface-hover)] text-[var(--accent-primary)] border border-[var(--border-strong)] flex items-center gap-1 transition disabled:opacity-50"
              title="Build Phase 3 Custom HNSW Semantic Index"
            >
              <Cpu className={`w-3 h-3 ${isBuildingHnsw ? 'animate-pulse' : ''}`} />
              {isBuildingHnsw ? 'Building...' : 'Build HNSW'}
            </button>
          </div>
                {/* Fusion Method + Kind + Quick DSL Filter Chips */}
                <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] space-y-2 text-[11px] font-mono">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[var(--text-muted)]">Fusion:</span>
                      {(['rrf', 'linear', 'lexical'] as FusionMethod[]).map((m) => (
                        <button
                          key={m}
                          onClick={() => setFusionMethod(m)}
                          className={`px-2 py-0.5 rounded uppercase transition ${
                            fusionMethod === m
                              ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border border-[var(--border-strong)] font-semibold'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                      <span className="text-[var(--text-muted)] mx-1">|</span>
                      <span className="text-[var(--text-muted)]">Kind:</span>
                      {['all', 'function', 'class', 'method'].map((kind) => {
                        const active = (kind === 'all' && !selectedKind) || selectedKind === kind;
                        return (
                          <button
                            key={kind}
                            onClick={() => setSelectedKind(kind === 'all' ? undefined : kind)}
                            className={`px-2 py-0.5 rounded capitalize transition ${
                              active
                                ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border border-[var(--border-strong)] font-semibold'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent'
                            }`}
                          >
                            {kind}
                          </button>
                        );
                      })}
                    </div>

                    {smartResponse && (
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase ${
                            smartResponse.mode === 'dsl'
                              ? 'bg-emerald-500/20 text-[var(--status-pass)] border border-emerald-500/30'
                              : 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border border-[var(--border-strong)]'
                          }`}
                        >
                          {smartResponse.mode === 'dsl'
                            ? 'DSL Query'
                            : `Hybrid (${smartResponse.fusion_method})`}
                        </span>
                        <span className="text-[var(--text-muted)]">
                          {smartResponse.elapsed_ms.toFixed(1)} ms
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Quick DSL Chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[var(--text-muted)]">DSL:</span>
                    {DSL_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        onClick={() => appendDslChip(chip)}
                        className="px-2 py-0.5 rounded bg-[var(--bg-surface-hover)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] border border-[var(--border-default)] transition"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>

                  </div>
                </details>

                {/* Inline DSL Syntax Error Banner */}
                {searchError && (
                  <div className="mx-4 mt-3 p-3 rounded-xl bg-[var(--status-block-bg)] border border-[var(--status-block)] text-xs font-mono text-[var(--status-block)] flex items-start gap-2.5">
                    <AlertTriangle className="w-4 h-4 text-[var(--status-block)] flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">
                        {searchError.position !== undefined
                          ? `DSL Syntax Error (pos ${searchError.position})`
                          : 'Search Error'}
                      </div>
                      <div className="text-[var(--status-block)] mt-0.5">{searchError.detail}</div>
                    </div>
                  </div>
                )}

                {/* Search Results List */}
                <div className="max-h-[24rem] overflow-y-auto p-2 space-y-1.5" role={currentResultCount ? "listbox" : undefined} id="nous-search-results" aria-label="Code results">
                  {!query.trim() ? (
                    <div className="p-8 text-center text-[var(--text-secondary)] text-xs font-mono space-y-2">
                      <p>Try <code>func:load_repository</code> or a phrase such as <q>load a repository</q>.</p>
                    </div>
                  ) : isLoading ? (
                    <div className="p-8 text-center text-[var(--text-muted)] text-xs font-mono">
                      Querying persistent inverted index, HNSW graph &amp; call graph...
                    </div>
                  ) : !smartResponse || smartResponse.results.length === 0 ? (
                    !searchError && (
                      <div className="p-8 text-center text-[var(--text-muted)] text-xs font-mono">
                        No matching AST chunks found for &quot;{query}&quot;.
                      </div>
                    )
                  ) : smartResponse.mode === 'dsl' ? (
                    smartResponse.results.map((item, idx) => {
                      const isSelected = idx === activeResultIndex;
                      const mapped = dslToSearchResult(item);
                      return (
                        <div
                          key={`${item.doc_id}-${idx}`}
                          id={'nous-search-option-' + idx}
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            onSelectResult(mapped);
                            onClose();
                          }}
                          className={`p-3 rounded-xl cursor-pointer transition border flex items-start justify-between gap-3 ${
                            isSelected
                              ? 'bg-[var(--bg-surface-hover)] border-emerald-500/50 text-[var(--text-primary)] shadow-md'
                              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <div className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-[var(--status-pass)] text-[10px] font-mono font-bold border border-emerald-500/30 mt-0.5">
                              #{idx + 1}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-xs text-[var(--text-primary)] font-mono truncate">
                                  {item.symbol_name || item.relative_path}
                                </span>
                                {item.symbol_kind && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-mono uppercase bg-[var(--bg-surface-hover)] text-[var(--accent-primary)] border border-[var(--border-default)]">
                                    {item.symbol_kind}
                                  </span>
                                )}
                                <span className="text-[10px] font-mono text-[var(--text-secondary)]">
                                  score {item.score.toFixed(3)}
                                </span>
                              </div>
                              <p className="text-[11px] text-[var(--text-secondary)] font-mono truncate mt-0.5">
                                {item.relative_path}:{item.start_line}-{item.end_line}
                              </p>
                              {item.matched_constraints.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1.5">
                                  {item.matched_constraints.map((c, ci) => (
                                    <span
                                      key={ci}
                                      className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-[var(--status-pass)] border border-emerald-500/30"
                                    >
                                      {c}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {item.snippet && (
                                <pre className="mt-1.5 p-2 bg-[var(--bg-inset)] rounded text-[11px] text-[var(--text-secondary)] font-mono overflow-x-auto border border-[var(--border-subtle)] max-h-20">
                                  <code>{item.snippet}</code>
                                </pre>
                              )}
                            </div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onCalculateBlastRadius(mapped.node_id);
                              onClose();
                            }}
                            className="p-1.5 rounded-lg text-[var(--status-block)] hover:bg-rose-500/20 transition border border-[var(--status-block)] flex-shrink-0"
                            title="Calculate Blast Radius"
                          >
                            <Zap className="w-3.5 h-3.5 fill-current" />
                          </button>
                        </div>
                      );
                    })
                  ) : (
                    smartResponse.results.map((item, idx) => {
                      const isSelected = idx === activeResultIndex;
                      const mapped = fusedToSearchResult(item);
                      const sig = item.signals;
                      return (
                        <div
                          key={`${item.doc_id}-${idx}`}
                          id={'nous-search-option-' + idx}
                          role="option"
                          aria-selected={isSelected}
                          onClick={() => {
                            onSelectResult(mapped);
                            onClose();
                          }}
                          className={`p-3 rounded-xl cursor-pointer transition border flex items-start justify-between gap-3 ${
                            isSelected
                              ? 'bg-[var(--bg-surface-hover)] border-[var(--border-strong)] text-[var(--text-primary)] shadow-md'
                              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <div className="px-1.5 py-0.5 rounded bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] text-[10px] font-mono font-bold border border-[var(--border-strong)] mt-0.5">
                              #{idx + 1}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-xs text-[var(--text-primary)] font-mono truncate">
                                  {item.symbol_name || item.relative_path}
                                </span>
                                {item.symbol_kind && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-mono uppercase bg-[var(--bg-surface-hover)] text-[var(--accent-primary)] border border-[var(--border-default)]">
                                    {item.symbol_kind}
                                  </span>
                                )}
                                <span className="text-[10px] font-mono text-[var(--text-secondary)]">
                                  {item.fusion_method.toUpperCase()} {item.final_score.toFixed(4)}
                                </span>
                              </div>
                              <p className="text-[11px] text-[var(--text-secondary)] font-mono truncate mt-0.5">
                                {item.relative_path}:{item.start_line}-{item.end_line}
                              </p>

                              {/* Signal Breakdown Badges */}
                              <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px] font-mono">
                                {sig.lexical_rank !== null && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-[var(--status-warn)] border border-amber-500/30">
                                    BM25 #{sig.lexical_rank} ({sig.lexical_score.toFixed(2)})
                                  </span>
                                )}
                                {sig.semantic_rank !== null && (
                                  <span className="px-1.5 py-0.5 rounded bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border border-[var(--border-strong)]">
                                    HNSW #{sig.semantic_rank} (cos {sig.semantic_score.toFixed(2)})
                                  </span>
                                )}
                                {sig.graph_distance !== null && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-[var(--status-pass)] border border-emerald-500/30">
                                    Graph {sig.graph_distance}-hop ({sig.graph_score.toFixed(2)})
                                  </span>
                                )}
                              </div>

                              {item.explanation && (
                                <p className="text-[11px] text-[var(--text-secondary)] mt-1">{item.explanation}</p>
                              )}
                              {item.snippet && (
                                <pre className="mt-1.5 p-2 bg-[var(--bg-inset)] rounded text-[11px] text-[var(--text-secondary)] font-mono overflow-x-auto border border-[var(--border-subtle)] max-h-20">
                                  <code>{item.snippet}</code>
                                </pre>
                              )}
                            </div>
                          </div>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              onCalculateBlastRadius(mapped.node_id);
                              onClose();
                            }}
                            className="p-1.5 rounded-lg text-[var(--status-block)] hover:bg-rose-500/20 transition border border-[var(--status-block)] flex-shrink-0"
                            title="Calculate Blast Radius"
                          >
                            <Zap className="w-3.5 h-3.5 fill-current" />
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </>
        ) : (
          /* ==================== TAB 2: AGENTIC Q&A ==================== */
          <div className="flex flex-col">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleRunQA();
              }}
              className="p-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center gap-3 bg-[var(--bg-inset)]"
            >
              <MessageSquareCode className="w-5 h-5 text-[var(--accent-primary)] flex-shrink-0" />
              <input
                ref={qaInputRef}
                aria-label="Ask about the codebase"
                type="text"
                value={qaQuestion}
                onChange={(e) => setQaQuestion(e.target.value)}
                placeholder="Ask a codebase question (e.g. 'What would break if I change decode_token?')..."
                className="nous-input min-w-0 flex-1"
              />
              <button
                type="button"
                onClick={() => setQaUseLlm((v) => !v)}
                className={`px-2 py-1 rounded text-[10px] font-mono border transition ${
                  qaUseLlm
                    ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border-[var(--border-strong)]'
                    : 'bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] border-[var(--border-default)]'
                }`}
                title="Toggle LLM synthesis vs fast deterministic grounded synthesis"
              >
                {qaUseLlm ? 'LLM: ON' : 'Fast Grounded'}
              </button>
              <button
                type="submit"
                disabled={qaLoading || !qaQuestion.trim()}
                className="nous-button nous-button-primary"
              >
                {qaLoading ? 'Tracing...' : 'Ask'}
              </button>
            </form>

            {/* Starter Chips */}
            <div className="px-4 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)] flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
              <span className="text-[var(--text-muted)]">Examples:</span>
              {QA_STARTERS.map((s) => (
                <button
                  key={s}
                  onClick={() => handleRunQA(s)}
                  className="px-2 py-0.5 rounded bg-[var(--bg-surface-hover)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] border border-[var(--border-default)] transition"
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="max-h-[26rem] overflow-y-auto p-4 space-y-4">
              {qaError && (
                <div className="p-3 rounded-xl bg-[var(--status-block-bg)] border border-[var(--status-block)] text-xs font-mono text-[var(--status-block)]">
                  {qaError}
                </div>
              )}

              {qaLoading && (
                <div className="p-8 text-center text-[var(--text-secondary)] text-xs font-mono">
                  Running multi-step Retrieve → Reason → Respond loop...
                </div>
              )}

              {!qaLoading && !qaResponse && !qaError && (
                <div className="p-8 text-center text-[var(--text-muted)] text-xs font-mono">
                  Ask an impact, architecture flow, or dependency question to inspect the live multi-step retrieval trace and grounded citations.
                </div>
              )}

              {!qaLoading && qaResponse && (
                <>
                  {/* Multi-Step Retrieval Trace */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-inset)] p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="font-bold text-[var(--accent-primary)] uppercase tracking-wider">
                        Retrieval Trace ({qaResponse.total_retrieval_calls} steps · intent:{' '}
                        {qaResponse.intent})
                      </span>
                      <span className="text-[var(--text-muted)]">{qaResponse.elapsed_ms.toFixed(1)} ms</span>
                    </div>
                    <div className="space-y-1.5">
                      {qaResponse.trace.map((step) => (
                        <div
                          key={step.step_num}
                          className="p-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] font-mono"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-1.5 py-0.5 rounded bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] border border-[var(--border-strong)] font-semibold">
                                Step {step.step_num} · {step.tool}
                              </span>
                              <span className="text-[var(--text-primary)] truncate max-w-md">
                                {step.query}
                              </span>
                            </div>
                            <span className="text-[var(--text-muted)]">
                              {step.num_hits} hits · {step.elapsed_ms.toFixed(2)} ms
                            </span>
                          </div>
                          <div className="text-[var(--text-secondary)] mt-1">{step.reason}</div>
                          {step.top_hits.length > 0 && (
                            <div className="text-[var(--accent-primary)]/90 mt-0.5 truncate">
                              Top: {step.top_hits.slice(0, 4).join(', ')}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Grounded Answer */}
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="font-bold text-[var(--status-pass)] uppercase tracking-wider flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Grounded Answer
                      </span>
                      <span className="text-[var(--text-muted)]">
                        {qaResponse.provider}/{qaResponse.model}
                      </span>
                    </div>
                    <pre className="whitespace-pre-wrap text-xs text-[var(--text-primary)] font-sans leading-relaxed">
                      {qaResponse.answer}
                    </pre>
                  </div>

                  {/* Clickable Citations */}
                  {qaResponse.citations.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-mono font-bold text-[var(--text-secondary)] uppercase tracking-wider">
                        Citations ({qaResponse.citations.length}) — click to inspect
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {qaResponse.citations.map((c, idx) => (
                          <button
                            key={`${c.doc_id}-${idx}`}
                            onClick={() => {
                              onSelectResult(citationToSearchResult(c));
                              onClose();
                            }}
                            className="p-2 rounded-lg bg-[var(--bg-inset)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-left transition flex items-start gap-2"
                          >
                            <FileCode2 className="w-3.5 h-3.5 text-[var(--accent-primary)] mt-0.5 flex-shrink-0" />
                            <div className="min-w-0 font-mono">
                              <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                                [{idx + 1}] {c.symbol_name || c.relative_path}
                              </div>
                              <div className="text-[10px] text-[var(--text-secondary)] truncate">
                                {c.relative_path}:{c.start_line}-{c.end_line} · {c.source_tool}
                              </div>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}

        <p className="border-t border-[var(--border-subtle)] p-3 text-xs text-[var(--text-secondary)]">
          ↑↓ Navigate · Enter Open · Esc Close
        </p>
      </div>
    </DialogShell>
  );
};
