import { useState, useEffect, useCallback, useRef } from 'react';
import type {
  GraphStructureResponse,
  GraphNodeData,
  ViewMode,
  SearchResultItem,
  BlastRadiusResponse,
  SampleItem,
} from './types';
import {
  fetchGraphStructure,
  fetchBlastRadius,
  fetchIngestStatus,
  fetchSamples,
  fetchWatchStatus,
  toggleWatchMode,
} from './services/api';
import { useTheme } from './hooks/useTheme';
import { AppShell, type DeepToolId, type WorkspaceId } from './components/ui/AppShell';
import { PulseHome } from './components/dashboard/PulseHome';
import { AllToolsDirectory } from './components/dashboard/AllToolsDirectory';
import { FilterBar } from './components/layout/FilterBar';
import { ArchitectureCanvas } from './components/canvas/ArchitectureCanvas';
import { NodeInspector } from './components/inspector/NodeInspector';
import { SearchModal } from './components/search/SearchModal';
import { AnalyticsDrawer } from './components/analytics/AnalyticsDrawer';
import { SequenceModal } from './components/sequence/SequenceModal';
import { RulesModal } from './components/rules/RulesModal';
import { ClonesModal } from './components/clones/ClonesModal';
import { DatabaseModal } from './components/database/DatabaseModal';
import { SecurityModal } from './components/security/SecurityModal';
import { FrameworkModal } from './components/framework/FrameworkModal';
import { IngestModal } from './components/ingest/IngestModal';
import { LandingIngestPortal } from './components/ingest/LandingIngestPortal';
import { TimelineModal } from './components/timeline/TimelineModal';
import { ApiFlowModal } from './components/apiflow/ApiFlowModal';
import { DependencyModal } from './components/dependencies/DependencyModal';
import { CompareModal } from './components/compare/CompareModal';
import { CodeReviewModal } from './components/review/CodeReviewModal';
import { DeadCodeModal } from './components/deadcode/DeadCodeModal';
import { ImpactSimulatorModal } from './components/impact/ImpactSimulatorModal';
import { DataFlowModal } from './components/dataflow/DataFlowModal';
import { ApiMapperModal } from './components/apimapper/ApiMapperModal';
import { ArchitectureStyleModal } from './components/architecture/ArchitectureStyleModal';
import { ArchitectureDriftModal } from './components/drift/ArchitectureDriftModal';
import { TechDebtModal } from './components/techdebt/TechDebtModal';
import { ModuleHealthModal } from './components/modulehealth/ModuleHealthModal';
import { RefactoringModal } from './components/refactoring/RefactoringModal';
import { DocumentationModal } from './components/docs/DocumentationModal';
import { PRImpactModal } from './components/pr/PRImpactModal';
import { TestAdvisorModal } from './components/testadvisor/TestAdvisorModal';
import { TimeMachineModal } from './components/timemachine/TimeMachineModal';
import { ExecutionPlaybackModal } from './components/playback/ExecutionPlaybackModal';
import { KnowledgeGraphModal } from './components/knowledge/KnowledgeGraphModal';
import { MigrationPlannerModal } from './components/migration/MigrationPlannerModal';
import { ExportModal } from './components/export/ExportModal';
import { ExecutiveReportModal } from './components/report/ExecutiveReportModal';
import { PlatformDocumentationModal } from './components/docs/PlatformDocumentationModal';
import { ArchitectAIModal } from './components/ai/ArchitectAIModal';
import { RippleSimulatorModal } from './components/ripple/RippleSimulatorModal';
import { ArchaeologyModal } from './components/archaeology/ArchaeologyModal';
import { ContextCompilerModal } from './components/context/ContextCompilerModal';
import { MemoryVaultModal } from './components/memory/MemoryVaultModal';
import { AnalystsHubModal } from './components/analysts/AnalystsHubModal';
import { MCPConnectModal } from './components/mcp/MCPConnectModal';
import './App.css';

const WORKSPACE_ORDER: WorkspaceId[] = ['pulse', 'graph', 'context', 'memory', 'analysts', 'agents', 'tools'];
const VIEW_MODES: ViewMode[] = ['file', 'module', 'symbol', 'combined', 'frontend', 'backend'];

function readNavHash(): { workspace: WorkspaceId; mode?: ViewMode } | null {
  if (typeof window === 'undefined') return null;
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return null;
  const [wsPart, queryPart] = raw.split('?', 2);
  if (!WORKSPACE_ORDER.includes(wsPart as WorkspaceId)) return null;
  let mode: ViewMode | undefined;
  if (queryPart) {
    const params = new URLSearchParams(queryPart);
    const m = params.get('mode') as ViewMode | null;
    if (m && VIEW_MODES.includes(m)) mode = m;
  }
  return { workspace: wsPart as WorkspaceId, mode };
}

function writeNavHash(workspace: WorkspaceId, mode: ViewMode): void {
  if (typeof window === 'undefined') return;
  const next = workspace === 'graph' ? `#/graph?mode=${encodeURIComponent(mode)}` : `#/${workspace}`;
  if (window.location.hash !== next) {
    window.history.replaceState(null, '', next);
  }
}

export function App() {
  const initialHash = useRef(readNavHash());
  const { theme, toggleTheme } = useTheme();
  const [activeWorkspace, setActiveWorkspaceState] = useState<WorkspaceId>(initialHash.current?.workspace ?? 'pulse');
  const [workspaceHistory, setWorkspaceHistory] = useState<WorkspaceId[]>([]);
  const [isWatching, setIsWatching] = useState(false);
  const [watchToast, setWatchToast] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(initialHash.current?.mode ?? 'file');
  const [layoutDirection, setLayoutDirection] = useState<'TB' | 'LR'>('TB');
  const [graphData, setGraphData] = useState<GraphStructureResponse | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNodeData | null>(null);
  const [samples, setSamples] = useState<SampleItem[]>([]);
  const [ingestModalTab, setIngestModalTab] = useState<'local' | 'git' | 'upload'>('local');
  const [hasEnteredProject, setHasEnteredProject] = useState(false);
  const pendingFocusRef = useRef<{ nodeId?: string; filePath?: string; relativePath?: string } | null>(null);

  const navigateWorkspace = useCallback((next: WorkspaceId) => {
    setActiveWorkspaceState((prev) => {
      if (prev === next) return prev;
      setWorkspaceHistory((hist) => [...hist.slice(-19), prev]);
      return next;
    });
  }, []);

  const handleGoBack = useCallback(() => {
    setWorkspaceHistory((hist) => {
      if (hist.length === 0) return hist;
      const target = hist[hist.length - 1];
      setActiveWorkspaceState(target);
      return hist.slice(0, -1);
    });
  }, []);

  const setActiveWorkspace = navigateWorkspace;

  useEffect(() => {
    if (!hasEnteredProject) return;
    writeNavHash(activeWorkspace, viewMode);
  }, [hasEnteredProject, activeWorkspace, viewMode]);

  useEffect(() => {
    const onHashChange = () => {
      const parsed = readNavHash();
      if (!parsed) return;
      setActiveWorkspaceState(parsed.workspace);
      if (parsed.mode) setViewMode(parsed.mode);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  
  // Modals & Drawers
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isAnalyticsOpen, setIsAnalyticsOpen] = useState(false);
  const [isSequenceOpen, setIsSequenceOpen] = useState(false);
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const [isClonesOpen, setIsClonesOpen] = useState(false);
  const [isDatabaseOpen, setIsDatabaseOpen] = useState(false);
  const [isSecurityOpen, setIsSecurityOpen] = useState(false);
  const [isFrameworkOpen, setIsFrameworkOpen] = useState(false);
  const [isIngestModalOpen, setIsIngestModalOpen] = useState(false);
  const [isTimelineOpen, setIsTimelineOpen] = useState(false);
  const [isApiFlowOpen, setIsApiFlowOpen] = useState(false);
  const [isDependenciesOpen, setIsDependenciesOpen] = useState(false);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [isDeadCodeOpen, setIsDeadCodeOpen] = useState(false);
  const [isImpactOpen, setIsImpactOpen] = useState(false);
  const [isDataFlowOpen, setIsDataFlowOpen] = useState(false);
  const [isApiMapperOpen, setIsApiMapperOpen] = useState(false);
  const [isArchitectureStyleOpen, setIsArchitectureStyleOpen] = useState(false);
  const [isDriftOpen, setIsDriftOpen] = useState(false);
  const [isTechDebtOpen, setIsTechDebtOpen] = useState(false);
  const [isModuleHealthOpen, setIsModuleHealthOpen] = useState(false);
  const [isRefactoringOpen, setIsRefactoringOpen] = useState(false);
  const [isDocsOpen, setIsDocsOpen] = useState(false);
  const [isPRImpactOpen, setIsPRImpactOpen] = useState(false);
  const [isTestAdvisorOpen, setIsTestAdvisorOpen] = useState(false);
  const [isTimeMachineOpen, setIsTimeMachineOpen] = useState(false);
  const [isPlaybackOpen, setIsPlaybackOpen] = useState(false);
  const [isKnowledgeGraphOpen, setIsKnowledgeGraphOpen] = useState(false);
  const [isMigrationOpen, setIsMigrationOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isExecutiveReportOpen, setIsExecutiveReportOpen] = useState(false);
  const [isPlatformDocsOpen, setIsPlatformDocsOpen] = useState(false);
  const [isArchitectAIOpen, setIsArchitectAIOpen] = useState(false);
  const [architectAIFocusNodeId, setArchitectAIFocusNodeId] = useState<string | undefined>(undefined);
  const [architectAIInitialQuery, setArchitectAIInitialQuery] = useState<string | undefined>(undefined);
  
  const [isRippleOpen, setIsRippleOpen] = useState(false);
  const [rippleTargetId, setRippleTargetId] = useState<string | undefined>(undefined);
  const [rippleTargetType, setRippleTargetType] = useState<'file' | 'symbol'>('file');
  const [sequenceTargetSymbol, setSequenceTargetSymbol] = useState<string | undefined>(undefined);

  const [isArchaeologyOpen, setIsArchaeologyOpen] = useState(false);
  const [archaeologyTargetFile, setArchaeologyTargetFile] = useState<string | undefined>(undefined);

  const handleOpenArchitectAI = (focusNodeId?: string, query?: string) => {
    setArchitectAIFocusNodeId(focusNodeId);
    setArchitectAIInitialQuery(query);
    setIsArchitectAIOpen(true);
  };

  const handleOpenRippleSimulator = (targetId?: string, targetType: 'file' | 'symbol' = 'file') => {
    setRippleTargetId(targetId);
    setRippleTargetType(targetType);
    setIsRippleOpen(true);
  };

  const [blastRadiusData, setBlastRadiusData] = useState<BlastRadiusResponse | null>(null);
  const [status, setStatus] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const prevRepoPathRef = useRef<string | undefined>(undefined);

  // Load graph structure from backend
  const loadGraph = useCallback(async (mode: ViewMode) => {
    setIsLoading(true);
    try {
      const statusRes = await fetchIngestStatus();
      const nextRepoPath = statusRes?.current_repo_path;
      if (prevRepoPathRef.current && prevRepoPathRef.current !== nextRepoPath) {
        setSelectedNode(null);
        setBlastRadiusData(null);
        setWorkspaceHistory([]);
      }
      prevRepoPathRef.current = nextRepoPath;
      setStatus(statusRes);
      if (statusRes && statusRes.is_loaded && nextRepoPath && statusRes.files_count > 0) {
        if (initialHash.current) {
          setHasEnteredProject(true);
        }
        const data = await fetchGraphStructure(mode);
        setGraphData(data);
        const pending = pendingFocusRef.current;
        if (pending && data?.nodes) {
          const normRel = pending.relativePath?.replace(/\\/g, '/');
          const match = data.nodes.find(
            (n) =>
              (pending.nodeId && n.id === pending.nodeId) ||
              (pending.filePath && (n.id === pending.filePath || n.data.filePath === pending.filePath)) ||
              (normRel && (n.data.relativePath?.replace(/\\/g, '/') === normRel || n.data.filePath?.replace(/\\/g, '/').endsWith(`/${normRel}`)))
          );
          if (match) {
            setSelectedNode(match.data);
            pendingFocusRef.current = null;
          }
        }
      } else {
        setGraphData(null);
        setSelectedNode(null);
        setBlastRadiusData(null);
      }
    } catch (err) {
      console.error('Failed to load graph structure:', err);
      setGraphData(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  // Load graph when view mode changes (and on initial mount)
  useEffect(() => {
    loadGraph(viewMode);
  }, [loadGraph, viewMode]);

  // Initial samples load (once on mount)
  useEffect(() => {
    fetchSamples()
      .then((res) => setSamples(res.samples))
      .catch((err) => console.error('Failed to load sample repos:', err));
  }, []);

  // Auto-dismiss watch error toast
  useEffect(() => {
    if (!watchToast) return;
    const t = window.setTimeout(() => setWatchToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [watchToast]);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const hasOpenNativeDialog = Boolean(document.querySelector('dialog[open]'));
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!hasEnteredProject || hasOpenNativeDialog) return;
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        if (!hasEnteredProject || hasOpenNativeDialog) return;
        e.preventDefault();
        setIsArchitectAIOpen((prev) => !prev);
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && hasEnteredProject && !hasOpenNativeDialog) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleGoBack();
          return;
        }
        const digit = Number(e.key);
        if (digit >= 1 && digit <= WORKSPACE_ORDER.length) {
          e.preventDefault();
          navigateWorkspace(WORKSPACE_ORDER[digit - 1]);
          return;
        }
      }
      if (e.key === 'Escape') {
        setIsSearchOpen(false);
        setIsAnalyticsOpen(false);
        setIsSequenceOpen(false);
        setIsRulesOpen(false);
        setIsClonesOpen(false);
        setIsDatabaseOpen(false);
        setIsSecurityOpen(false);
        setIsFrameworkOpen(false);
        setIsIngestModalOpen(false);
        setIsTimelineOpen(false);
        setIsApiFlowOpen(false);
        setIsDependenciesOpen(false);
        setIsCompareOpen(false);
        setIsReviewOpen(false);
        setIsDeadCodeOpen(false);
        setIsImpactOpen(false);
        setIsDataFlowOpen(false);
        setIsApiMapperOpen(false);
        setIsArchitectureStyleOpen(false);
        setIsDriftOpen(false);
        setIsTechDebtOpen(false);
        setIsModuleHealthOpen(false);
        setIsRefactoringOpen(false);
        setIsDocsOpen(false);
        setIsPRImpactOpen(false);
        setIsTestAdvisorOpen(false);
        setIsTimeMachineOpen(false);
        setIsPlaybackOpen(false);
        setIsKnowledgeGraphOpen(false);
        setIsMigrationOpen(false);
        setIsExportOpen(false);
        setIsExecutiveReportOpen(false);
        setIsPlatformDocsOpen(false);
        setIsArchitectAIOpen(false);
        setIsRippleOpen(false);
        setIsArchaeologyOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [hasEnteredProject, handleGoBack, navigateWorkspace]);

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    setBlastRadiusData(null);
  };

  const handleNodeClick = (nodeData: GraphNodeData) => {
    setSelectedNode(nodeData);
  };

  const handleCalculateBlastRadius = async (targetId: string, targetType: 'symbol' | 'file' = 'file') => {
    try {
      const blast = await fetchBlastRadius(targetId, targetType);
      setBlastRadiusData(blast);
      setActiveWorkspace('graph');
    } catch (err) {
      console.error('Blast radius calculation failed:', err);
    }
  };

  const handleSelectSearchResult = (result: SearchResultItem) => {
    const normRel = result.relative_path?.replace(/\\/g, '/').replace(/^\.\//, '');
    const node = graphData?.nodes.find(
      (n) =>
        n.id === result.node_id ||
        n.id === result.file_path ||
        n.data.filePath === result.file_path ||
        (normRel && (n.data.relativePath?.replace(/\\/g, '/') === normRel || n.data.filePath?.replace(/\\/g, '/').endsWith(`/${normRel}`)))
    );
    if (node) {
      setSelectedNode(node.data);
    } else {
      pendingFocusRef.current = {
        nodeId: result.node_id,
        filePath: result.file_path,
        relativePath: normRel,
      };
      if (viewMode !== 'file') {
        setViewMode('file');
      }
    }
    setActiveWorkspace('graph');
  };

  const handleFocusFileInGraph = (relativePath: string) => {
    const norm = relativePath.replace(/\\/g, '/').replace(/^\.\//, '');
    const node = graphData?.nodes.find(
      (n) =>
        n.data.relativePath?.replace(/\\/g, '/') === norm ||
        n.data.filePath?.replace(/\\/g, '/') === norm ||
        n.data.filePath?.replace(/\\/g, '/').endsWith(`/${norm}`) ||
        n.id === relativePath
    );
    if (node) {
      setSelectedNode(node.data);
    } else {
      pendingFocusRef.current = { relativePath: norm };
      if (viewMode !== 'file') {
        setViewMode('file');
      }
    }
    setActiveWorkspace('graph');
  };

  const handleToggleWatch = async () => {
    try {
      const res = await toggleWatchMode();
      setIsWatching(res.is_watching);
      setWatchToast(null);
    } catch (err: any) {
      const detail = err?.response?.data?.detail || 'Unable to toggle watch mode for this session.';
      setWatchToast(String(detail));
    }
  };

  useEffect(() => {
    if (!hasEnteredProject) return;
    fetchWatchStatus()
      .then((res) => setIsWatching(res.is_watching))
      .catch(() => {});
  }, [hasEnteredProject, status?.current_repo_path]);

  const handleOpenDeepTool = (tool: DeepToolId) => {
    switch (tool) {
      case 'graph_file':
        handleViewModeChange('file');
        setActiveWorkspace('graph');
        break;
      case 'graph_frontend':
        handleViewModeChange('frontend');
        setActiveWorkspace('graph');
        break;
      case 'graph_backend':
        handleViewModeChange('backend');
        setActiveWorkspace('graph');
        break;
      case 'graph_module':
        handleViewModeChange('module');
        setActiveWorkspace('graph');
        break;
      case 'graph_symbol':
        handleViewModeChange('symbol');
        setActiveWorkspace('graph');
        break;
      case 'architect_ai':
        handleOpenArchitectAI();
        break;
      case 'ripple':
        handleOpenRippleSimulator();
        break;
      case 'impact':
        setIsImpactOpen(true);
        break;
      case 'sequence':
        setSequenceTargetSymbol(undefined);
        setIsSequenceOpen(true);
        break;
      case 'drift':
        setIsDriftOpen(true);
        break;
      case 'arch_style':
        setIsArchitectureStyleOpen(true);
        break;
      case 'rules':
        setIsRulesOpen(true);
        break;
      case 'compare':
        setIsCompareOpen(true);
        break;
      case 'archaeology':
        setArchaeologyTargetFile(undefined);
        setIsArchaeologyOpen(true);
        break;
      case 'analytics':
        setIsAnalyticsOpen(true);
        break;
      case 'history':
        setIsTimeMachineOpen(true);
        break;
      case 'playback':
        setIsPlaybackOpen(true);
        break;
      case 'timeline':
        setIsTimelineOpen(true);
        break;
      case 'executive_report':
        setIsExecutiveReportOpen(true);
        break;
      case 'tech_debt':
        setIsTechDebtOpen(true);
        break;
      case 'dead_code':
        setIsDeadCodeOpen(true);
        break;
      case 'clones':
        setIsClonesOpen(true);
        break;
      case 'refactoring':
        setIsRefactoringOpen(true);
        break;
      case 'test_advisor':
        setIsTestAdvisorOpen(true);
        break;
      case 'module_health':
        setIsModuleHealthOpen(true);
        break;
      case 'security':
        setIsSecurityOpen(true);
        break;
      case 'data_flow':
        setIsDataFlowOpen(true);
        break;
      case 'data':
        setIsDatabaseOpen(true);
        break;
      case 'api_flow':
        setIsApiFlowOpen(true);
        break;
      case 'api_mapper':
        setIsApiMapperOpen(true);
        break;
      case 'dependencies':
        setIsDependenciesOpen(true);
        break;
      case 'knowledge_graph':
        setIsKnowledgeGraphOpen(true);
        break;
      case 'framework':
        setIsFrameworkOpen(true);
        break;
      case 'pr_docs':
        setIsPRImpactOpen(true);
        break;
      case 'code_review':
        setIsReviewOpen(true);
        break;
      case 'migration':
        setIsMigrationOpen(true);
        break;
      case 'docs':
        setIsDocsOpen(true);
        break;
      case 'platform_docs':
        setIsPlatformDocsOpen(true);
        break;
    }
  };

  const handleTraceSequence = (symbolId: string) => {
    setSequenceTargetSymbol(symbolId);
    setIsSequenceOpen(true);
  };

  // 1. Initial Opening View: Ingestion Gateway (User selects Git, Local, or Upload mode first)
  if (!hasEnteredProject) {
    return (
      <LandingIngestPortal
        onIngestSuccess={() => {
          setHasEnteredProject(true);
          setActiveWorkspace('pulse');
          loadGraph(viewMode);
        }}
        samples={samples}
        currentLoadedPath={status?.is_loaded ? status?.current_repo_path : null}
        onResumeSession={() => {
          setHasEnteredProject(true);
          setActiveWorkspace('pulse');
          loadGraph(viewMode);
        }}
        theme={theme}
        onToggleTheme={toggleTheme}
      />
    );
  }

  return (
    <AppShell
      repoPath={status?.current_repo_path}
      activeWorkspace={activeWorkspace}
      onSelectWorkspace={setActiveWorkspace}
      onOpenDeepTool={handleOpenDeepTool}
      onOpenCommandPalette={() => setIsSearchOpen(true)}
      onOpenSwitchRepo={() => {
        setIngestModalTab('local');
        setIsIngestModalOpen(true);
      }}
      onOpenExport={() => setIsExportOpen(true)}
      onOpenArchitectAI={() => handleOpenArchitectAI()}
      canGoBack={workspaceHistory.length > 0}
      onGoBack={handleGoBack}
      isWatching={isWatching}
      onToggleWatch={handleToggleWatch}
      theme={theme}
      onToggleTheme={toggleTheme}
    >
      {watchToast && (
        <div
          role="alert"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--status-warn)',
            color: 'var(--text-primary)',
          }}
          className="fixed top-16 right-4 z-50 px-3.5 py-2 rounded-lg border text-xs font-mono shadow-lg flex items-center gap-3"
        >
          <span>{watchToast}</span>
          <button
            type="button"
            onClick={() => setWatchToast(null)}
            style={{ color: 'var(--text-muted)' }}
            className="hover:text-[var(--text-primary)] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}
      {/* Main Workspace Canvas */}
      <div className="flex-1 min-h-0 relative flex overflow-hidden">
        {isLoading && !graphData && !status ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3" style={{ color: 'var(--text-secondary)' }}>
            <div className="animate-spin rounded-full h-7 w-7 border-b-2" style={{ borderColor: 'var(--accent-primary)' }} />
            <span className="text-xs font-mono">Initializing software intelligence engine...</span>
          </div>
        ) : !status?.is_loaded || !status?.current_repo_path ? (
          <LandingIngestPortal
            onIngestSuccess={() => {
              setHasEnteredProject(true);
              setActiveWorkspace('pulse');
              loadGraph(viewMode);
            }}
            samples={samples}
            currentLoadedPath={null}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
        ) : activeWorkspace === 'pulse' ? (
          <PulseHome
            currentRepoPath={status?.current_repo_path}
            summary={graphData?.summary}
            onSelectWorkspace={setActiveWorkspace}
            onOpenDeepTool={handleOpenDeepTool}
            onFocusFileInGraph={handleFocusFileInGraph}
            onOpenSearch={() => setIsSearchOpen(true)}
          />
        ) : activeWorkspace === 'context' ? (
          <ContextCompilerModal
            key={`ctx-${status?.current_repo_path || 'none'}`}
            inline
            isOpen
            onClose={() => setActiveWorkspace('pulse')}
          />
        ) : activeWorkspace === 'memory' ? (
          <MemoryVaultModal
            key={`mem-${status?.current_repo_path || 'none'}`}
            inline
            isOpen
            onClose={() => setActiveWorkspace('pulse')}
          />
        ) : activeWorkspace === 'analysts' ? (
          <AnalystsHubModal
            key={`ana-${status?.current_repo_path || 'none'}`}
            inline
            isOpen
            onClose={() => setActiveWorkspace('pulse')}
          />
        ) : activeWorkspace === 'agents' ? (
          <MCPConnectModal
            key={`mcp-ws-${status?.current_repo_path || 'none'}`}
            inline
            isOpen
            onClose={() => setActiveWorkspace('pulse')}
          />
        ) : activeWorkspace === 'tools' ? (
          <AllToolsDirectory onOpenTool={handleOpenDeepTool} />
        ) : (
          <>
            {/* Left Filter & Controls Toolbar */}
            <FilterBar
              summary={graphData?.summary}
              layoutDirection={layoutDirection}
              onToggleLayoutDirection={() =>
                setLayoutDirection((prev) => (prev === 'TB' ? 'LR' : 'TB'))
              }
              isBlastRadiusActive={!!blastRadiusData}
              onResetBlastRadius={() => setBlastRadiusData(null)}
              currentViewMode={viewMode}
              onViewModeChange={handleViewModeChange}
              onOpenExport={() => setIsExportOpen(true)}
            />

            {/* Central Graph Canvas */}
            <div className="flex-1 relative h-full">
              {isLoading ? (
                <div
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                  className="absolute inset-0 flex flex-col items-center justify-center opacity-90 z-20 gap-3"
                >
                  <div className="animate-spin rounded-full h-7 w-7 border-b-2" style={{ borderColor: 'var(--accent-primary)' }} />
                  <span className="text-xs font-mono" style={{ color: 'var(--text-secondary)' }}>
                    Building architecture topology...
                  </span>
                </div>
              ) : null}

              <ArchitectureCanvas
                nodes={blastRadiusData ? blastRadiusData.subgraph_nodes : (graphData?.nodes || [])}
                edges={blastRadiusData ? blastRadiusData.subgraph_edges : (graphData?.edges || [])}
                onSelectNode={handleNodeClick}
                layoutDirection={layoutDirection}
                isBlastRadiusActive={!!blastRadiusData}
              />
            </div>

            {/* Right Inspector Drawer */}
            <NodeInspector
              node={selectedNode}
              onClose={() => setSelectedNode(null)}
              onCalculateBlastRadius={(nodeId, nodeType = 'file') => handleCalculateBlastRadius(nodeId, nodeType)}
              onTraceSequence={handleTraceSequence}
              onAskArchitectAI={(nodeId, label) =>
                handleOpenArchitectAI(nodeId, `Explain the architectural role and dependencies of ${label}`)
              }
              onSimulateRipple={(nodeId, nodeType) => handleOpenRippleSimulator(nodeId, nodeType)}
            />
          </>
        )}
      </div>

      {/* Overlay Modals & Drawers (Mounted outside workspace flex row so they can never crush layout) */}
      <>

        {/* Analytics Left Drawer */}
        <AnalyticsDrawer
          key={`analytics-${status?.current_repo_path || 'none'}`}
          isOpen={isAnalyticsOpen}
          onClose={() => setIsAnalyticsOpen(false)}
          onSelectSymbol={(symId) => {
            const node = graphData?.nodes.find((n) => n.id === symId);
            if (node) {
              setSelectedNode(node.data);
              setActiveWorkspace('graph');
            }
          }}
          onHighlightCycle={(_cycleFiles) => {
            setIsAnalyticsOpen(false);
          }}
        />

        {/* Command Palette Search Modal */}
        <SearchModal
          key={`search-${status?.current_repo_path || 'none'}`}
          isOpen={isSearchOpen}
          onClose={() => setIsSearchOpen(false)}
          onSelectResult={handleSelectSearchResult}
          onCalculateBlastRadius={(nodeId) => handleCalculateBlastRadius(nodeId, 'file')}
          onNavigateScreen={(screen) => setActiveWorkspace(screen === 'graph' ? 'graph' : 'pulse')}
          onViewModeChange={handleViewModeChange}
          onOpenSecurity={() => setIsSecurityOpen(true)}
          onOpenDatabase={() => setIsDatabaseOpen(true)}
          onOpenExport={() => setIsExportOpen(true)}
          onOpenExecutiveReport={() => setIsExecutiveReportOpen(true)}
          onOpenPlatformDocs={() => setIsPlatformDocsOpen(true)}
          onOpenArchitectAI={() => handleOpenArchitectAI()}
          onOpenRippleSimulator={() => handleOpenRippleSimulator()}
          onOpenTimeMachine={() => setIsTimeMachineOpen(true)}
          onOpenPRImpact={() => setIsPRImpactOpen(true)}
          onOpenRules={() => setIsRulesOpen(true)}
          onOpenIngest={() => {
            setIngestModalTab('local');
            setIsIngestModalOpen(true);
          }}
          onOpenContextCompiler={() => setActiveWorkspace('context')}
          onOpenMemoryVault={() => setActiveWorkspace('memory')}
          onOpenAnalystsHub={() => setActiveWorkspace('analysts')}
          onOpenMCPConnect={() => setActiveWorkspace('agents')}
        />

        {/* Sequence Diagram Modal */}
        <SequenceModal
          key={`seq-${status?.current_repo_path || 'none'}`}
          isOpen={isSequenceOpen}
          onClose={() => {
            setIsSequenceOpen(false);
            setSequenceTargetSymbol(undefined);
          }}
          targetSymbolId={sequenceTargetSymbol}
        />

        {/* Architecture Rules Linter Modal */}
        <RulesModal
          key={`rules-${status?.current_repo_path || 'none'}`}
          isOpen={isRulesOpen}
          onClose={() => setIsRulesOpen(false)}
        />

        {/* AST Duplicate Code & Clones Modal */}
        <ClonesModal
          key={`clones-${status?.current_repo_path || 'none'}`}
          isOpen={isClonesOpen}
          onClose={() => setIsClonesOpen(false)}
        />

        {/* Database ERD Modal */}
        <DatabaseModal
          isOpen={isDatabaseOpen}
          onClose={() => setIsDatabaseOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Security Audit Modal */}
        <SecurityModal
          isOpen={isSecurityOpen}
          onClose={() => setIsSecurityOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Framework & Layers Modal */}
        <FrameworkModal
          isOpen={isFrameworkOpen}
          onClose={() => setIsFrameworkOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Timeline Replay Modal */}
        <TimelineModal
          isOpen={isTimelineOpen}
          onClose={() => setIsTimelineOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* API Flow & Lifecycle Modal */}
        <ApiFlowModal
          isOpen={isApiFlowOpen}
          onClose={() => setIsApiFlowOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Supply Chain & Dependencies Modal */}
        <DependencyModal
          isOpen={isDependenciesOpen}
          onClose={() => setIsDependenciesOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Architecture Diff & Comparison Modal */}
        <CompareModal
          isOpen={isCompareOpen}
          onClose={() => setIsCompareOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Automated Code Review Modal */}
        <CodeReviewModal
          isOpen={isReviewOpen}
          onClose={() => setIsReviewOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Dead Code & Unused Logic Modal */}
        <DeadCodeModal
          key={`deadcode-${status?.current_repo_path || 'none'}`}
          isOpen={isDeadCodeOpen}
          onClose={() => setIsDeadCodeOpen(false)}
          onSelectSymbol={(symId) => {
            const node = graphData?.nodes.find((n) => n.id === symId);
            if (node) {
              setSelectedNode(node.data);
              setActiveWorkspace('graph');
              setIsDeadCodeOpen(false);
            }
          }}
        />

        {/* Change Impact Simulator Modal */}
        <ImpactSimulatorModal
          isOpen={isImpactOpen}
          onClose={() => setIsImpactOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Data Flow Analysis Modal */}
        <DataFlowModal
          key={`dataflow-${status?.current_repo_path || 'none'}`}
          isOpen={isDataFlowOpen}
          onClose={() => setIsDataFlowOpen(false)}
          onSelectSymbol={(symId) => {
            const node = graphData?.nodes.find((n) => n.id === symId);
            if (node) {
              setSelectedNode(node.data);
              setActiveWorkspace('graph');
              setIsDataFlowOpen(false);
            }
          }}
        />

        {/* API Dependency & Protocol Mapper Modal */}
        <ApiMapperModal
          isOpen={isApiMapperOpen}
          onClose={() => setIsApiMapperOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Automatic Architecture Style Detection Modal */}
        <ArchitectureStyleModal
          isOpen={isArchitectureStyleOpen}
          onClose={() => setIsArchitectureStyleOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Architecture Drift Timeline Modal */}
        <ArchitectureDriftModal
          isOpen={isDriftOpen}
          onClose={() => setIsDriftOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Technical Debt Engine Modal */}
        <TechDebtModal
          isOpen={isTechDebtOpen}
          onClose={() => setIsTechDebtOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Module Health Dashboard Modal */}
        <ModuleHealthModal
          isOpen={isModuleHealthOpen}
          onClose={() => setIsModuleHealthOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Intelligent Refactoring Advisor Modal */}
        <RefactoringModal
          isOpen={isRefactoringOpen}
          onClose={() => setIsRefactoringOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Automatic Documentation Generator Modal */}
        <DocumentationModal
          isOpen={isDocsOpen}
          onClose={() => setIsDocsOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* PR Blast Radius & Impact Analyzer Modal */}
        <PRImpactModal
          isOpen={isPRImpactOpen}
          onClose={() => setIsPRImpactOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Intelligent Test Advisor Modal */}
        <TestAdvisorModal
          isOpen={isTestAdvisorOpen}
          onClose={() => setIsTestAdvisorOpen(false)}
          currentRepoPath={status?.current_repo_path}
          onSelectSymbol={(symId) => {
            const node = graphData?.nodes.find((n) => n.id === symId);
            if (node) {
              setSelectedNode(node.data);
              setActiveWorkspace('graph');
              setIsTestAdvisorOpen(false);
            }
          }}
        />

        {/* Repository Time Machine Modal */}
        <TimeMachineModal
          isOpen={isTimeMachineOpen}
          onClose={() => setIsTimeMachineOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Interactive Execution Playback Modal */}
        <ExecutionPlaybackModal
          isOpen={isPlaybackOpen}
          onClose={() => setIsPlaybackOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Unified Repository Knowledge Graph Modal */}
        <KnowledgeGraphModal
          isOpen={isKnowledgeGraphOpen}
          onClose={() => setIsKnowledgeGraphOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* AI Refactoring & Migration Planner Modal */}
        <MigrationPlannerModal
          isOpen={isMigrationOpen}
          onClose={() => setIsMigrationOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Export Architecture Modal */}
        <ExportModal
          isOpen={isExportOpen}
          onClose={() => setIsExportOpen(false)}
          nodes={blastRadiusData ? blastRadiusData.subgraph_nodes : (graphData?.nodes || [])}
          edges={blastRadiusData ? blastRadiusData.subgraph_edges : (graphData?.edges || [])}
          summary={graphData?.summary}
          layoutDirection={layoutDirection}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Executive Architecture Audit Report Modal */}
        <ExecutiveReportModal
          isOpen={isExecutiveReportOpen}
          onClose={() => setIsExecutiveReportOpen(false)}
          currentRepoPath={status?.current_repo_path}
        />

        {/* Platform Documentation & User Manual Modal */}
        <PlatformDocumentationModal
          isOpen={isPlatformDocsOpen}
          onClose={() => setIsPlatformDocsOpen(false)}
        />

        {/* Architect AI (Graph-RAG Engine) Assistant Modal */}
        <ArchitectAIModal
          key={`architect-${status?.current_repo_path || 'none'}`}
          isOpen={isArchitectAIOpen}
          onClose={() => {
            setIsArchitectAIOpen(false);
            setArchitectAIFocusNodeId(undefined);
            setArchitectAIInitialQuery(undefined);
          }}
          initialQuery={architectAIInitialQuery}
          focusNodeId={architectAIFocusNodeId}
          onSelectNode={(nodeId) => {
            setIsArchitectAIOpen(false);
            const targetNode = graphData?.nodes.find((n) => n.id === nodeId || n.data?.filePath === nodeId);
            if (targetNode) {
              setSelectedNode(targetNode.data);
              setActiveWorkspace('graph');
            }
          }}
        />

        {/* Ripple Effect & Failure Cascade Simulator Modal */}
        <RippleSimulatorModal
          key={`ripple-${status?.current_repo_path || 'none'}`}
          isOpen={isRippleOpen}
          onClose={() => {
            setIsRippleOpen(false);
            setRippleTargetId(undefined);
          }}
          initialTargetId={rippleTargetId}
          initialTargetType={rippleTargetType}
          onSelectNode={(nodeId) => {
            setIsRippleOpen(false);
            const targetNode = graphData?.nodes.find((n) => n.id === nodeId || n.data?.filePath === nodeId);
            if (targetNode) {
              setSelectedNode(targetNode.data);
              setActiveWorkspace('graph');
            }
          }}
        />

        {/* Code Archaeology & Intent Forensics Modal */}
        <ArchaeologyModal
          key={`arch-${status?.current_repo_path || 'none'}`}
          isOpen={isArchaeologyOpen}
          onClose={() => {
            setIsArchaeologyOpen(false);
            setArchaeologyTargetFile(undefined);
          }}
          initialFile={archaeologyTargetFile}
        />

        {/* Ingest Modal */}
        <IngestModal
          isOpen={isIngestModalOpen}
          onClose={() => setIsIngestModalOpen(false)}
          onSuccess={() => {
            loadGraph(viewMode);
          }}
          samples={samples}
          initialTab={ingestModalTab}
          currentRepoPath={status?.current_repo_path}
        />
      </>
    </AppShell>
  );
}

export default App;
