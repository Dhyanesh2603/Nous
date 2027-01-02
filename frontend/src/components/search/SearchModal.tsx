import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  X,
  Code2,
  Zap,
  Sparkles,
  Layers,
  LayoutDashboard,
  Boxes,
  Network,
  ShieldAlert,
  Database,
  FileCheck2,
  Share2,
  Clock,
  GitPullRequest,
  ShieldCheck,
  FolderOpen,
  ArrowRight,
  Terminal,
  BookOpen,
  Activity,
  Search,
  MessageSquareCode,
  RefreshCw,
  Cpu,
  AlertTriangle,
  FileCode2,
  CheckCircle2,
} from 'lucide-react';
import type {
  SearchResultItem,
  ViewMode,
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
  onNavigateScreen?: (screen: 'dashboard' | 'graph') => void;
  onViewModeChange?: (mode: ViewMode) => void;
  onOpenSecurity?: () => void;
  onOpenDatabase?: () => void;
  onOpenExport?: () => void;
  onOpenExecutiveReport?: () => void;
  onOpenPlatformDocs?: () => void;
  onOpenArchitectAI?: () => void;
  onOpenRippleSimulator?: () => void;
  onOpenTimeMachine?: () => void;
  onOpenPRImpact?: () => void;
  onOpenRules?: () => void;
  onOpenIngest?: () => void;
  onOpenContextCompiler?: () => void;
  onOpenMemoryVault?: () => void;
  onOpenAnalystsHub?: () => void;
  onOpenMCPConnect?: () => void;
}

interface CommandAction {
  id: string;
  category:
    | 'Navigation'
    | 'Diagnostics'
    | 'Export'
    | 'Repository'
    | 'Documentation'
    | 'AI Intelligence';
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  iconColor: string;
  action: () => void;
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
  onNavigateScreen,
  onViewModeChange,
  onOpenSecurity,
  onOpenDatabase,
  onOpenExport,
  onOpenExecutiveReport,
  onOpenPlatformDocs,
  onOpenArchitectAI,
  onOpenRippleSimulator,
  onOpenTimeMachine,
  onOpenPRImpact,
  onOpenRules,
  onOpenIngest,
  onOpenContextCompiler,
  onOpenMemoryVault,
  onOpenAnalystsHub,
  onOpenMCPConnect,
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

  const commandActions: CommandAction[] = [
    ...(onOpenContextCompiler
      ? [
          {
            id: 'open_context_compiler',
            category: 'AI Intelligence' as const,
            title: 'Context Compiler Studio',
            subtitle: 'Compile token-budgeted AI agent context packs (80k -> 8k tokens)',
            icon: Layers,
            iconBg: 'bg-cyan-500/15',
            iconColor: 'text-cyan-300',
            action: () => {
              onOpenContextCompiler();
              onClose();
            },
          },
        ]
      : []),
    ...(onOpenMemoryVault
      ? [
          {
            id: 'open_memory_vault',
            category: 'AI Intelligence' as const,
            title: 'Repository Memory Vault',
            subtitle: 'Browse & auto-mine Architecture, ADR, Bug & Hotspot memories',
            icon: BookOpen,
            iconBg: 'bg-amber-500/15',
            iconColor: 'text-amber-300',
            action: () => {
              onOpenMemoryVault();
              onClose();
            },
          },
        ]
      : []),
    ...(onOpenMCPConnect
      ? [
          {
            id: 'open_mcp_connect',
            category: 'AI Intelligence' as const,
            title: 'MCP Agent Connect & Live Playground',
            subtitle: 'Connect Claude Code, Cursor, VS Code & Gemini CLI via 7 MCP tools',
            icon: Terminal,
            iconBg: 'bg-violet-500/15',
            iconColor: 'text-violet-300',
            action: () => {
              onOpenMCPConnect();
              onClose();
            },
          },
        ]
      : []),
    ...(onOpenAnalystsHub
      ? [
          {
            id: 'open_analysts_hub',
            category: 'Diagnostics' as const,
            title: 'Autonomous Software Analysts Hub',
            subtitle: 'Run all 5 specialist analysts for a PASS/WARN/BLOCK verdict',
            icon: ShieldCheck,
            iconBg: 'bg-emerald-500/15',
            iconColor: 'text-emerald-300',
            action: () => {
              onOpenAnalystsHub();
              onClose();
            },
          },
        ]
      : []),
    {
      id: 'view_dashboard',
      category: 'Navigation',
      title: 'Switch to Repository Dashboard',
      subtitle: 'Overview telemetry and diagnostic matrix',
      icon: LayoutDashboard,
      iconBg: 'bg-cyan-500/10',
      iconColor: 'text-cyan-400',
      action: () => {
        onNavigateScreen?.('dashboard');
        onClose();
      },
    },
    {
      id: 'view_frontend',
      category: 'Navigation',
      title: 'Switch to Frontend Architecture Lens',
      subtitle: 'Isolate React/Vue/Svelte UI components and routes',
      icon: Layers,
      iconBg: 'bg-purple-500/10',
      iconColor: 'text-purple-400',
      action: () => {
        onNavigateScreen?.('graph');
        onViewModeChange?.('frontend');
        onClose();
      },
    },
    {
      id: 'view_backend',
      category: 'Navigation',
      title: 'Switch to Backend Architecture Lens',
      subtitle: 'Isolate controllers, routes, services & repositories',
      icon: Network,
      iconBg: 'bg-indigo-500/10',
      iconColor: 'text-indigo-400',
      action: () => {
        onNavigateScreen?.('graph');
        onViewModeChange?.('backend');
        onClose();
      },
    },
    {
      id: 'view_modules',
      category: 'Navigation',
      title: 'Switch to Module Community View',
      subtitle: 'Clustered architectural subsystem boundaries',
      icon: Boxes,
      iconBg: 'bg-emerald-500/10',
      iconColor: 'text-emerald-400',
      action: () => {
        onNavigateScreen?.('graph');
        onViewModeChange?.('module');
        onClose();
      },
    },
    {
      id: 'view_callgraph',
      category: 'Navigation',
      title: 'Switch to Symbol Call Graph',
      subtitle: 'Function and method cross-invocation hierarchy',
      icon: Code2,
      iconBg: 'bg-amber-500/10',
      iconColor: 'text-amber-400',
      action: () => {
        onNavigateScreen?.('graph');
        onViewModeChange?.('symbol');
        onClose();
      },
    },
    {
      id: 'action_architect_ai',
      category: 'AI Intelligence',
      title: 'Open Architect AI Assistant',
      subtitle: 'Graph-RAG architectural explainer, Q&A, and sequence diagrams',
      icon: Sparkles,
      iconBg: 'bg-cyan-500/10',
      iconColor: 'text-cyan-400',
      action: () => {
        onOpenArchitectAI?.();
        onClose();
      },
    },
    {
      id: 'action_ripple_simulator',
      category: 'AI Intelligence',
      title: 'Open Ripple Effect Simulator',
      subtitle: 'Multi-tier failure cascade and contract breaking risk analysis',
      icon: Activity,
      iconBg: 'bg-rose-500/10',
      iconColor: 'text-rose-400',
      action: () => {
        onOpenRippleSimulator?.();
        onClose();
      },
    },
    {
      id: 'action_audit_report',
      category: 'Diagnostics',
      title: 'Open Executive Architecture Audit Report',
      subtitle: 'Health scorecard, SAST security & technical debt summary',
      icon: FileCheck2,
      iconBg: 'bg-emerald-500/10',
      iconColor: 'text-emerald-400',
      action: () => {
        onOpenExecutiveReport?.();
        onClose();
      },
    },
    {
      id: 'action_docs',
      category: 'Documentation',
      title: 'Open Platform Documentation & User Manual',
      subtitle: 'Complete architecture guide, 20 tools walkthrough & API reference',
      icon: BookOpen,
      iconBg: 'bg-indigo-500/10',
      iconColor: 'text-indigo-400',
      action: () => {
        onOpenPlatformDocs?.();
        onClose();
      },
    },
    {
      id: 'action_export',
      category: 'Export',
      title: 'Export Architecture Diagram & Code',
      subtitle: 'Generate high-res PNG, SVG, or Mermaid.js markdown',
      icon: Share2,
      iconBg: 'bg-cyan-500/10',
      iconColor: 'text-cyan-400',
      action: () => {
        onOpenExport?.();
        onClose();
      },
    },
    {
      id: 'action_security',
      category: 'Diagnostics',
      title: 'Open Security & SAST Audit',
      subtitle: 'Static vulnerability scanner and secret leak audit',
      icon: ShieldAlert,
      iconBg: 'bg-rose-500/10',
      iconColor: 'text-rose-400',
      action: () => {
        onOpenSecurity?.();
        onClose();
      },
    },
    {
      id: 'action_database',
      category: 'Diagnostics',
      title: 'Open Database Schema & ERD',
      subtitle: 'Relational entity models and table diagram',
      icon: Database,
      iconBg: 'bg-blue-500/10',
      iconColor: 'text-blue-400',
      action: () => {
        onOpenDatabase?.();
        onClose();
      },
    },
    {
      id: 'action_timemachine',
      category: 'Diagnostics',
      title: 'Launch Repository Time Machine',
      subtitle: 'Commit-by-commit architectural evolution playback',
      icon: Clock,
      iconBg: 'bg-purple-500/10',
      iconColor: 'text-purple-400',
      action: () => {
        onOpenTimeMachine?.();
        onClose();
      },
    },
    {
      id: 'action_pr_impact',
      category: 'Diagnostics',
      title: 'Run PR Blast Radius Impact Simulator',
      subtitle: 'Predict downstream breakage of proposed changes',
      icon: GitPullRequest,
      iconBg: 'bg-rose-500/10',
      iconColor: 'text-rose-400',
      action: () => {
        onOpenPRImpact?.();
        onClose();
      },
    },
    {
      id: 'action_rules',
      category: 'Diagnostics',
      title: 'Open Architecture Boundary Rules',
      subtitle: 'Enforce clean architecture layer constraints',
      icon: ShieldCheck,
      iconBg: 'bg-emerald-500/10',
      iconColor: 'text-emerald-400',
      action: () => {
        onOpenRules?.();
        onClose();
      },
    },
    {
      id: 'action_ingest',
      category: 'Repository',
      title: 'Open / Switch Repository...',
      subtitle: 'Load local folder, clone Git URL, or upload ZIP',
      icon: FolderOpen,
      iconBg: 'bg-cyan-500/10',
      iconColor: 'text-cyan-400',
      action: () => {
        onOpenIngest?.();
        onClose();
      },
    },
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

  const filteredCommands = cleanCmdQuery
    ? commandActions.filter(
        (c) =>
          c.title.toLowerCase().includes(cleanCmdQuery) ||
          c.subtitle.toLowerCase().includes(cleanCmdQuery) ||
          c.category.toLowerCase().includes(cleanCmdQuery)
      )
    : commandActions;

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

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (activeTab === 'qa') return;
    // Do not hijack Enter/Arrow keys when the user explicitly tabbed onto a button
    const isFocusedButton = e.target instanceof HTMLButtonElement;

    if (e.key === 'ArrowDown' && !isFocusedButton) {
      e.preventDefault();
      setSelectedIndex((prev) => (prev < currentResultCount - 1 ? prev + 1 : prev));
    } else if (e.key === 'ArrowUp' && !isFocusedButton) {
      e.preventDefault();
      setSelectedIndex((prev) => (prev > 0 ? prev - 1 : prev));
    } else if (e.key === 'Enter' && !isFocusedButton) {
      e.preventDefault();
      if (effectiveCommandMode) {
        filteredCommands[selectedIndex]?.action();
      } else if (smartResponse && smartResponse.results[selectedIndex]) {
        const raw = smartResponse.results[selectedIndex];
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
    <div
      style={{ backgroundColor: 'var(--backdrop-color)' }}
      className="fixed inset-0 z-50 backdrop-blur-sm flex items-start justify-center pt-10 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Nous Search, Code DSL and Agentic Q&A"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-default)',
          color: 'var(--text-primary)',
        }}
        className="border rounded-xl w-full max-w-3xl shadow-2xl overflow-hidden flex flex-col font-sans"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Top Mode Switcher + Index Telemetry Strip */}
        <div
          style={{
            backgroundColor: 'var(--bg-shell)',
            borderColor: 'var(--border-subtle)',
          }}
          className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveTab('search');
                if (query.startsWith('>')) setQuery('');
              }}
              style={{
                backgroundColor:
                  activeTab === 'search' && !query.startsWith('>')
                    ? 'var(--accent-primary-soft)'
                    : 'transparent',
                borderColor:
                  activeTab === 'search' && !query.startsWith('>')
                    ? 'var(--accent-primary)'
                    : 'transparent',
                color:
                  activeTab === 'search' && !query.startsWith('>')
                    ? 'var(--accent-primary)'
                    : 'var(--text-secondary)',
              }}
              className="px-3 py-1 rounded-md text-xs font-medium border flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              Smart Search
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('qa')}
              style={{
                backgroundColor: activeTab === 'qa' ? 'var(--accent-primary-soft)' : 'transparent',
                borderColor: activeTab === 'qa' ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === 'qa' ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
              className="px-3 py-1 rounded-md text-xs font-medium border flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <MessageSquareCode className="w-3.5 h-3.5" />
              Agentic Q&amp;A
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('commands')}
              style={{
                backgroundColor:
                  activeTab === 'commands' || query.startsWith('>')
                    ? 'var(--accent-primary-soft)'
                    : 'transparent',
                borderColor:
                  activeTab === 'commands' || query.startsWith('>')
                    ? 'var(--accent-primary)'
                    : 'transparent',
                color:
                  activeTab === 'commands' || query.startsWith('>')
                    ? 'var(--accent-primary)'
                    : 'var(--text-secondary)',
              }}
              className="px-3 py-1 rounded-md text-xs font-medium border flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Terminal className="w-3.5 h-3.5" />
              Commands (&gt;)
            </button>
          </div>

          {/* Live Index Status + Action Buttons */}
          <div className="flex items-center gap-2 text-[11px] font-mono">
            {indexStatus && (
              <span style={{ color: 'var(--text-muted)' }} className="hidden sm:inline tabular-nums">
                {indexStatus.live_doc_count} docs · {indexStatus.term_count} terms ·{' '}
                {indexStatus.has_semantic_index ? (
                  <span style={{ color: 'var(--status-pass)' }}>
                    {indexStatus.semantic_vectors} HNSW vecs
                  </span>
                ) : (
                  <span>HNSW off</span>
                )}
              </span>
            )}
            <button
              type="button"
              onClick={handleUpdateIndex}
              disabled={isUpdatingIndex}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-secondary)',
              }}
              className="px-2 py-0.5 rounded border hover:text-[var(--text-primary)] flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
              title="Run Phase 2 Incremental Index Update"
            >
              <RefreshCw className={`w-3 h-3 ${isUpdatingIndex ? 'animate-spin' : ''}`} />
              Update
            </button>
            <button
              type="button"
              onClick={handleBuildHnsw}
              disabled={isBuildingHnsw}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                color: 'var(--accent-primary)',
              }}
              className="px-2 py-0.5 rounded border flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
              title="Build Phase 3 Custom HNSW Semantic Index"
            >
              <Cpu className="w-3 h-3" />
              {isBuildingHnsw ? 'Building...' : 'Build HNSW'}
            </button>
          </div>
        </div>

        {indexBanner && (
          <div
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent-primary)',
            }}
            className="px-4 py-1.5 border-b text-[11px] font-mono flex items-center justify-between"
          >
            <span>{indexBanner}</span>
            <button
              type="button"
              onClick={() => setIndexBanner(null)}
              className="cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* ==================== TAB 1 & 3: SMART SEARCH / COMMANDS ==================== */}
        {activeTab !== 'qa' ? (
          <>
            {/* Omni-Search Input */}
            <div
              style={{
                backgroundColor: 'var(--bg-inset)',
                borderColor: 'var(--border-subtle)',
              }}
              className="p-4 border-b flex items-center gap-3"
            >
              {effectiveCommandMode ? (
                <Terminal className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              ) : (
                <Search className="w-4 h-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              )}
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuery(val);
                  if (val.startsWith('>') && activeTab !== 'commands') {
                    setActiveTab('commands');
                  }
                  setSelectedIndex(0);
                }}
                placeholder={
                  effectiveCommandMode
                    ? "Filter commands (e.g. 'export', 'audit', 'ripple')..."
                    : "Hybrid search or DSL (e.g. 'calls:decode_token lang:py', 'verify session', or '>' for commands)..."
                }
                style={{ color: 'var(--text-primary)' }}
                className="flex-1 bg-transparent text-sm outline-none font-mono"
              />
              {query && (
                <button
                  onClick={() => setQuery('')}
                  className="p-1 rounded text-slate-400 hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <kbd
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-muted)',
                }}
                className="px-2 py-0.5 rounded border text-[10px] font-mono"
              >
                ESC
              </kbd>
            </div>

            {effectiveCommandMode ? (
              <div className="max-h-[26rem] overflow-y-auto p-2 space-y-1">
                <div className="px-3 py-1.5 text-[11px] font-mono font-bold text-slate-500 uppercase tracking-wider">
                  Quick Actions &amp; Navigation ({filteredCommands.length})
                </div>
                {filteredCommands.map((cmd, idx) => {
                  const Icon = cmd.icon;
                  const isSelected = idx === selectedIndex;
                  return (
                    <div
                      key={cmd.id}
                      onClick={cmd.action}
                      className={`p-2.5 rounded-xl cursor-pointer transition border flex items-center justify-between gap-3 ${
                        isSelected
                          ? 'bg-slate-800/90 border-cyan-500/50 text-slate-100 shadow-md'
                          : 'bg-slate-900/40 border-transparent text-slate-300 hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`p-2 rounded-xl ${cmd.iconBg} ${cmd.iconColor} border border-slate-700/50 flex-shrink-0`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-xs text-slate-100">{cmd.title}</span>
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700/60">
                              {cmd.category}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 truncate">{cmd.subtitle}</p>
                        </div>
                      </div>
                      <ArrowRight
                        className={`w-4 h-4 flex-shrink-0 transition ${
                          isSelected ? 'text-cyan-400 translate-x-0.5' : 'text-slate-600'
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <>
                {/* Fusion Method + Kind + Quick DSL Filter Chips */}
                <div
                  style={{
                    backgroundColor: 'var(--bg-shell)',
                    borderColor: 'var(--border-subtle)',
                  }}
                  className="px-4 py-2 border-b space-y-2 text-[11px] font-mono"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span style={{ color: 'var(--text-muted)' }}>Fusion:</span>
                      {(['rrf', 'linear', 'lexical'] as FusionMethod[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => setFusionMethod(m)}
                          style={{
                            backgroundColor:
                              fusionMethod === m ? 'var(--accent-primary-soft)' : 'transparent',
                            borderColor:
                              fusionMethod === m ? 'var(--accent-primary)' : 'transparent',
                            color:
                              fusionMethod === m ? 'var(--accent-primary)' : 'var(--text-secondary)',
                          }}
                          className="px-2 py-0.5 rounded uppercase border font-medium transition-colors cursor-pointer"
                        >
                          {m}
                        </button>
                      ))}
                      <span style={{ color: 'var(--border-default)' }} className="mx-1">|</span>
                      <span style={{ color: 'var(--text-muted)' }}>Kind:</span>
                      {['all', 'function', 'class', 'method'].map((kind) => {
                        const active = (kind === 'all' && !selectedKind) || selectedKind === kind;
                        return (
                          <button
                            key={kind}
                            type="button"
                            onClick={() => setSelectedKind(kind === 'all' ? undefined : kind)}
                            style={{
                              backgroundColor: active ? 'var(--accent-primary-soft)' : 'transparent',
                              borderColor: active ? 'var(--accent-primary)' : 'transparent',
                              color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            }}
                            className="px-2 py-0.5 rounded capitalize border font-medium transition-colors cursor-pointer"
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
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                          }`}
                        >
                          {smartResponse.mode === 'dsl'
                            ? 'DSL Query'
                            : `Hybrid (${smartResponse.fusion_method})`}
                        </span>
                        <span className="text-slate-500">
                          {smartResponse.elapsed_ms.toFixed(1)} ms
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Quick DSL Chips */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span style={{ color: 'var(--text-muted)' }}>DSL:</span>
                    {DSL_CHIPS.map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => appendDslChip(chip)}
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-secondary)',
                        }}
                        className="px-2 py-0.5 rounded border hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Inline DSL Syntax Error Banner */}
                {searchError && (
                  <div
                    style={{
                      backgroundColor: 'var(--status-block-bg)',
                      borderColor: 'var(--status-block)',
                      color: 'var(--status-block)',
                    }}
                    className="mx-4 mt-3 p-3 rounded-lg border text-xs font-mono flex items-start gap-2.5"
                  >
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">
                        {searchError.position !== undefined
                          ? `DSL Syntax Error (pos ${searchError.position})`
                          : 'Search Error'}
                      </div>
                      <div className="mt-0.5">{searchError.detail}</div>
                    </div>
                  </div>
                )}

                {/* Search Results List */}
                <div className="max-h-[24rem] overflow-y-auto p-2 space-y-1.5">
                  {!query.trim() ? (
                    <div className="p-8 text-center text-xs font-mono space-y-2">
                      <p style={{ color: 'var(--text-primary)' }} className="font-sans text-sm font-medium">
                        Hybrid Fusion (BM25 + HNSW + Graph) &amp; Code Query DSL
                      </p>
                      <p style={{ color: 'var(--text-secondary)' }}>
                        Try natural language (<span style={{ color: 'var(--accent-primary)' }}>verify user session</span>) or structured DSL (
                        <span style={{ color: 'var(--accent-primary)' }}>calls:decode_token lang:py</span>).
                      </p>
                    </div>
                  ) : isLoading ? (
                    <div className="p-8 text-center text-slate-500 text-xs font-mono">
                      Querying persistent inverted index, HNSW graph &amp; call graph...
                    </div>
                  ) : !smartResponse || smartResponse.results.length === 0 ? (
                    !searchError && (
                      <div className="p-8 text-center text-slate-500 text-xs font-mono">
                        No matching AST chunks found for &quot;{query}&quot;.
                      </div>
                    )
                  ) : smartResponse.mode === 'dsl' ? (
                    smartResponse.results.map((item, idx) => {
                      const isSelected = idx === selectedIndex;
                      const mapped = dslToSearchResult(item);
                      return (
                        <div
                          key={`${item.doc_id}-${idx}`}
                          onClick={() => {
                            onSelectResult(mapped);
                            onClose();
                          }}
                          className={`p-3 rounded-xl cursor-pointer transition border flex items-start justify-between gap-3 ${
                            isSelected
                              ? 'bg-slate-800/90 border-emerald-500/50 text-slate-100 shadow-md'
                              : 'bg-slate-900/40 border-slate-800/60 text-slate-300 hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <div className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[10px] font-mono font-bold border border-emerald-500/30 mt-0.5">
                              #{idx + 1}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-xs text-slate-100 font-mono truncate">
                                  {item.symbol_name || item.relative_path}
                                </span>
                                {item.symbol_kind && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-mono uppercase bg-slate-800 text-cyan-400 border border-slate-700">
                                    {item.symbol_kind}
                                  </span>
                                )}
                                <span className="text-[10px] font-mono text-slate-400">
                                  score {item.score.toFixed(3)}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 font-mono truncate mt-0.5">
                                {item.relative_path}:{item.start_line}-{item.end_line}
                              </p>
                              {item.matched_constraints.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1.5">
                                  {item.matched_constraints.map((c, ci) => (
                                    <span
                                      key={ci}
                                      className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-emerald-500/10 text-emerald-300 border border-emerald-500/30"
                                    >
                                      {c}
                                    </span>
                                  ))}
                                </div>
                              )}
                              {item.snippet && (
                                <pre className="mt-1.5 p-2 bg-slate-950 rounded text-[11px] text-slate-300 font-mono overflow-x-auto border border-slate-800/60 max-h-20">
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
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/20 transition border border-rose-500/30 flex-shrink-0"
                            title="Calculate Blast Radius"
                          >
                            <Zap className="w-3.5 h-3.5 fill-current" />
                          </button>
                        </div>
                      );
                    })
                  ) : (
                    smartResponse.results.map((item, idx) => {
                      const isSelected = idx === selectedIndex;
                      const mapped = fusedToSearchResult(item);
                      const sig = item.signals;
                      return (
                        <div
                          key={`${item.doc_id}-${idx}`}
                          onClick={() => {
                            onSelectResult(mapped);
                            onClose();
                          }}
                          className={`p-3 rounded-xl cursor-pointer transition border flex items-start justify-between gap-3 ${
                            isSelected
                              ? 'bg-slate-800/90 border-cyan-500/50 text-slate-100 shadow-md'
                              : 'bg-slate-900/40 border-slate-800/60 text-slate-300 hover:bg-slate-800/50'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <div className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 text-[10px] font-mono font-bold border border-cyan-500/30 mt-0.5">
                              #{idx + 1}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-xs text-slate-100 font-mono truncate">
                                  {item.symbol_name || item.relative_path}
                                </span>
                                {item.symbol_kind && (
                                  <span className="px-1.5 py-0.2 rounded text-[10px] font-mono uppercase bg-slate-800 text-cyan-400 border border-slate-700">
                                    {item.symbol_kind}
                                  </span>
                                )}
                                <span className="text-[10px] font-mono text-slate-400">
                                  {item.fusion_method.toUpperCase()} {item.final_score.toFixed(4)}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 font-mono truncate mt-0.5">
                                {item.relative_path}:{item.start_line}-{item.end_line}
                              </p>

                              {/* Signal Breakdown Badges */}
                              <div className="flex flex-wrap gap-1.5 mt-1.5 text-[10px] font-mono">
                                {sig.lexical_rank !== null && (
                                  <span className="px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-300 border border-amber-500/30">
                                    BM25 #{sig.lexical_rank} ({sig.lexical_score.toFixed(2)})
                                  </span>
                                )}
                                {sig.semantic_rank !== null && (
                                  <span className="px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/30">
                                    HNSW #{sig.semantic_rank} (cos {sig.semantic_score.toFixed(2)})
                                  </span>
                                )}
                                {sig.graph_distance !== null && (
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/30">
                                    Graph {sig.graph_distance}-hop ({sig.graph_score.toFixed(2)})
                                  </span>
                                )}
                              </div>

                              {item.explanation && (
                                <p className="text-[11px] text-slate-400 mt-1">{item.explanation}</p>
                              )}
                              {item.snippet && (
                                <pre className="mt-1.5 p-2 bg-slate-950 rounded text-[11px] text-slate-300 font-mono overflow-x-auto border border-slate-800/60 max-h-20">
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
                            className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-500/20 transition border border-rose-500/30 flex-shrink-0"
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
              className="p-4 border-b border-slate-800 flex items-center gap-3 bg-slate-950/50"
            >
              <MessageSquareCode className="w-5 h-5 text-purple-400 flex-shrink-0" />
              <input
                ref={qaInputRef}
                type="text"
                value={qaQuestion}
                onChange={(e) => setQaQuestion(e.target.value)}
                placeholder="Ask a codebase question (e.g. 'What would break if I change decode_token?')..."
                className="flex-1 bg-transparent text-sm text-slate-100 placeholder-slate-500 outline-none font-mono"
              />
              <button
                type="button"
                onClick={() => setQaUseLlm((v) => !v)}
                className={`px-2 py-1 rounded text-[10px] font-mono border transition ${
                  qaUseLlm
                    ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                    : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
                title="Toggle LLM synthesis vs fast deterministic grounded synthesis"
              >
                {qaUseLlm ? 'LLM: ON' : 'Fast Grounded'}
              </button>
              <button
                type="submit"
                disabled={qaLoading || !qaQuestion.trim()}
                className="px-3 py-1.5 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-200 border border-purple-500/40 text-xs font-mono font-semibold transition disabled:opacity-50"
              >
                {qaLoading ? 'Tracing...' : 'Ask'}
              </button>
            </form>

            {/* Starter Chips */}
            <div className="px-4 py-2 border-b border-slate-800/80 bg-slate-950/20 flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
              <span className="text-slate-500">Examples:</span>
              {QA_STARTERS.map((s) => (
                <button
                  key={s}
                  onClick={() => handleRunQA(s)}
                  className="px-2 py-0.5 rounded bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700/60 transition"
                >
                  {s}
                </button>
              ))}
            </div>

            <div className="max-h-[26rem] overflow-y-auto p-4 space-y-4">
              {qaError && (
                <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-xs font-mono text-rose-300">
                  {qaError}
                </div>
              )}

              {qaLoading && (
                <div className="p-8 text-center text-slate-400 text-xs font-mono">
                  Running multi-step Retrieve → Reason → Respond loop...
                </div>
              )}

              {!qaLoading && !qaResponse && !qaError && (
                <div className="p-8 text-center text-slate-500 text-xs font-mono">
                  Ask an impact, architecture flow, or dependency question to inspect the live multi-step retrieval trace and grounded citations.
                </div>
              )}

              {!qaLoading && qaResponse && (
                <>
                  {/* Multi-Step Retrieval Trace */}
                  <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-3 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="font-bold text-purple-300 uppercase tracking-wider">
                        Retrieval Trace ({qaResponse.total_retrieval_calls} steps · intent:{' '}
                        {qaResponse.intent})
                      </span>
                      <span className="text-slate-500">{qaResponse.elapsed_ms.toFixed(1)} ms</span>
                    </div>
                    <div className="space-y-1.5">
                      {qaResponse.trace.map((step) => (
                        <div
                          key={step.step_num}
                          className="p-2 rounded-lg bg-slate-900/80 border border-slate-800/80 text-[11px] font-mono"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="px-1.5 py-0.5 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 font-semibold">
                                Step {step.step_num} · {step.tool}
                              </span>
                              <span className="text-slate-200 truncate max-w-md">
                                {step.query}
                              </span>
                            </div>
                            <span className="text-slate-500">
                              {step.num_hits} hits · {step.elapsed_ms.toFixed(2)} ms
                            </span>
                          </div>
                          <div className="text-slate-400 mt-1">{step.reason}</div>
                          {step.top_hits.length > 0 && (
                            <div className="text-cyan-300/90 mt-0.5 truncate">
                              Top: {step.top_hits.slice(0, 4).join(', ')}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Grounded Answer */}
                  <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="font-bold text-emerald-300 uppercase tracking-wider flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Grounded Answer
                      </span>
                      <span className="text-slate-500">
                        {qaResponse.provider}/{qaResponse.model}
                      </span>
                    </div>
                    <pre className="whitespace-pre-wrap text-xs text-slate-200 font-sans leading-relaxed">
                      {qaResponse.answer}
                    </pre>
                  </div>

                  {/* Clickable Citations */}
                  {qaResponse.citations.length > 0 && (
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-mono font-bold text-slate-400 uppercase tracking-wider">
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
                            className="p-2 rounded-lg bg-slate-950/70 hover:bg-slate-800/80 border border-slate-800 hover:border-cyan-500/40 text-left transition flex items-start gap-2"
                          >
                            <FileCode2 className="w-3.5 h-3.5 text-cyan-400 mt-0.5 flex-shrink-0" />
                            <div className="min-w-0 font-mono">
                              <div className="text-xs font-semibold text-slate-100 truncate">
                                [{idx + 1}] {c.symbol_name || c.relative_path}
                              </div>
                              <div className="text-[10px] text-slate-400 truncate">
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

        {/* Footer shortcuts */}
        <div
          style={{
            backgroundColor: 'var(--bg-shell)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
          className="px-4 py-2.5 border-t text-[11px] font-mono flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <span>↑↓ Navigate</span>
            <span>↵ Execute / Inspect</span>
            <span>ESC Close</span>
          </div>
          <div style={{ color: 'var(--text-secondary)' }} className="hidden sm:flex items-center gap-1.5">
            <span>Nous Retrieval · DSL · Agentic Q&amp;A</span>
          </div>
        </div>
      </div>
    </div>
  );
};
