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
import { useRepositoryAudit } from './hooks/useRepositoryAudit';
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

interface GraphTarget {
  nodeId?: string;
  paths: string[];
}

const EMPTY_NODES: GraphStructureResponse['nodes'] = [];
const EMPTY_EDGES: GraphStructureResponse['edges'] = [];

function graphPathKey(path: string) {
  return path.replace(/\\/g, '/');
}

export function App() {
  const { theme, toggleTheme } = useTheme();
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>('pulse');
  const [isWatching, setIsWatching] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode | 'auto'>('auto');
  const [layoutDirection, setLayoutDirection] = useState<'TB' | 'LR'>('TB');
  const [graphData, setGraphData] = useState<GraphStructureResponse | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNodeData | null>(null);
  const [graphTarget, setGraphTarget] = useState<GraphTarget | null>(null);
  const [graphFocusId, setGraphFocusId] = useState<string>();
  const [graphMessage, setGraphMessage] = useState('');
  const graphRequest = useRef(0);
  const [samples, setSamples] = useState<SampleItem[]>([]);
  const [ingestModalTab, setIngestModalTab] = useState<'local' | 'git' | 'upload'>('local');
  const [hasEnteredProject, setHasEnteredProject] = useState(false);
  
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
  const [ingestRevision, setIngestRevision] = useState(0);
  const repoPath: string | undefined = status?.current_repo_path;
  const repositoryKey = hasEnteredProject && status?.is_loaded && repoPath ? repoPath + ':' + ingestRevision : undefined;
  const audit = useRepositoryAudit(repositoryKey);
  const [isLoading, setIsLoading] = useState(true);
  const prevRepoPathRef = useRef<string | undefined>(undefined);

  // Load graph structure from backend
  const loadGraph = useCallback(async (mode: ViewMode | 'auto') => {
    const requestId = ++graphRequest.current;
    setIsLoading(true);
    try {
      const statusRes = await fetchIngestStatus();
      if (requestId !== graphRequest.current) return;
      const nextRepoPath = statusRes?.current_repo_path;
      if (prevRepoPathRef.current && prevRepoPathRef.current !== nextRepoPath) {
        setSelectedNode(null);
        setBlastRadiusData(null);
        setGraphTarget(null);
        setGraphFocusId(undefined);
        setGraphMessage('');
      }
      prevRepoPathRef.current = nextRepoPath;
      setStatus(statusRes);
      if (statusRes && statusRes.is_loaded && nextRepoPath && statusRes.files_count > 0) {
        const lens = mode === 'auto' ? (statusRes.files_count > 100 ? 'module' : 'file') : mode;
        const data = await fetchGraphStructure(lens);
        if (requestId === graphRequest.current) setGraphData(data);
      } else {
        setGraphData(null);
        setSelectedNode(null);
        setBlastRadiusData(null);
      }
    } catch (err) {
      if (requestId === graphRequest.current) {
        console.error('Failed to load graph structure:', err);
        setGraphData(null);
      }
    } finally {
      if (requestId === graphRequest.current) setIsLoading(false);
    }
  }, []);

  // Load graph when view mode changes (and on initial mount)
  useEffect(() => {
    loadGraph(viewMode);
  }, [loadGraph, viewMode, ingestRevision]);

  // Initial samples load (once on mount)
  useEffect(() => {
    fetchSamples()
      .then((res) => setSamples(res.samples))
      .catch((err) => console.error('Failed to load sample repos:', err));
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const hasOpenNativeDialog = Boolean(document.querySelector('dialog[open]'));
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (!hasEnteredProject) return;
        if (hasOpenNativeDialog && !isSearchOpen) return;
        e.preventDefault();
        setIsSearchOpen((prev) => !prev);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'j') {
        if (!hasEnteredProject || hasOpenNativeDialog) return;
        e.preventDefault();
        setIsArchitectAIOpen((prev) => !prev);
      }
      if (e.key === 'Escape' && !hasOpenNativeDialog) {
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
  }, [hasEnteredProject, isSearchOpen]);

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    setBlastRadiusData(null);
    setGraphTarget(null);
    setGraphFocusId(undefined);
    setGraphMessage('');
    setSelectedNode(null);
  };

  const handleNodeClick = (nodeData: GraphNodeData) => {
    setSelectedNode(nodeData);
    setGraphFocusId(undefined);
    setGraphMessage('');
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

  const openGraphTarget = (target: GraphTarget) => {
    setBlastRadiusData(null);
    setSelectedNode(null);
    setGraphMessage('');
    setGraphFocusId(undefined);
    setGraphTarget(target);
    setActiveWorkspace('graph');
  };

  const handleSelectSearchResult = (result: SearchResultItem) => {
    openGraphTarget({
      nodeId: result.node_id,
      paths: [result.file_path, result.relative_path].filter(Boolean).map(graphPathKey),
    });
  };

  const handleFocusFileInGraph = (path: string) => {
    openGraphTarget({ paths: [graphPathKey(path)] });
  };

  useEffect(() => {
    if (!graphTarget || isLoading || (graphData && viewMode !== 'auto' && graphData.view_mode !== viewMode)) return;
    const matchesPath = (value?: string) => value && graphTarget.paths.includes(graphPathKey(value));
    const node = graphData?.nodes.find((item) => item.id === graphTarget.nodeId) ??
      graphData?.nodes.find((item) => item.type === 'fileNode' &&
        (matchesPath(item.data.relativePath) || matchesPath(item.data.filePath) || matchesPath(item.id)));
    if (node) {
      setSelectedNode(node.data);
      setGraphFocusId(node.id);
    } else if (graphData && graphData.view_mode !== 'file') {
      setViewMode('file');
      return;
    } else {
      setGraphMessage('The requested file could not be found in the graph.');
    }
    setGraphTarget(null);
  }, [graphTarget, graphData, isLoading, viewMode]);

  const handleToggleWatch = async () => {
    try {
      const res = await toggleWatchMode();
      setIsWatching(res.is_watching);
    } catch {
      // ignore watch toggle errors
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

  const refreshAfterIngest = () => {
    setStatus(null);
    setGraphData(null);
    setSelectedNode(null);
    setGraphTarget(null);
    setGraphFocusId(undefined);
    setGraphMessage('');
    setBlastRadiusData(null);
    setIsLoading(true);
    setViewMode('auto');
    setIngestRevision((revision) => revision + 1);
  };

  const enterAfterIngest = () => {
    setHasEnteredProject(true);
    setActiveWorkspace('pulse');
    refreshAfterIngest();
  };

  // 1. Initial Opening View: Ingestion Gateway (User selects Git, Local, or Upload mode first)
  if (!hasEnteredProject) {
    return (
      <LandingIngestPortal
        onIngestSuccess={enterAfterIngest}
        samples={samples}
        currentLoadedPath={status?.is_loaded ? status?.current_repo_path : null}
        onResumeSession={() => {
          setHasEnteredProject(true);
          setActiveWorkspace('pulse');
          if (!graphData && !isLoading) void loadGraph(viewMode);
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
      isWatching={isWatching}
      onToggleWatch={handleToggleWatch}
      theme={theme}
      onToggleTheme={toggleTheme}
    >
      {/* Main Workspace Canvas */}
      <div className="flex-1 min-h-0 relative flex overflow-hidden">
        {isLoading && !graphData && !status ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3" style={{ color: 'var(--text-secondary)' }}>
            <div className="animate-spin rounded-full h-7 w-7 border-b-2" style={{ borderColor: 'var(--accent-primary)' }} />
            <span className="text-xs font-mono">Initializing software intelligence engine...</span>
          </div>
        ) : !status?.is_loaded || !status?.current_repo_path ? (
          <LandingIngestPortal
            onIngestSuccess={enterAfterIngest}
            samples={samples}
            currentLoadedPath={null}
            theme={theme}
            onToggleTheme={toggleTheme}
          />
        ) : activeWorkspace === 'pulse' ? (
          <PulseHome
            key={repositoryKey}
            currentRepoPath={repoPath}
            summary={graphData?.summary}
            audit={audit.overview}
            onRetryAudit={() => void audit.run()}
            onSelectWorkspace={setActiveWorkspace}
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
            key={repositoryKey}
            audit={audit.detail}
            onRunAudit={audit.run}
            onFocusFileInGraph={handleFocusFileInGraph}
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
            <div className={'flex min-w-0 flex-1 flex-col ' + (selectedNode ? 'invisible lg:visible' : '')}>
              <FilterBar
                summary={graphData?.summary}
                layoutDirection={layoutDirection}
                onToggleLayoutDirection={() => setLayoutDirection((prev) => (prev === 'TB' ? 'LR' : 'TB'))}
                isBlastRadiusActive={!!blastRadiusData}
                onResetBlastRadius={() => setBlastRadiusData(null)}
                currentViewMode={graphData?.view_mode ?? 'file'}
                onViewModeChange={handleViewModeChange}
                files={graphData?.nodes ?? EMPTY_NODES}
                onFocusFile={handleFocusFileInGraph}
              />
              {graphMessage && <p role="status" className="px-4 py-2 text-sm text-[var(--status-warn)]">{graphMessage}</p>}
              <div className="relative min-h-0 flex-1">
                {isLoading && (
                  <div role="status" className="absolute inset-0 z-20 grid place-items-center bg-[var(--bg-canvas)] text-sm text-[var(--text-secondary)]">
                    Building architecture graph…
                  </div>
                )}
                {!isLoading && !graphData && (
                  <div role="status" className="absolute inset-0 z-20 grid place-items-center bg-[var(--bg-canvas)]">
                    <button type="button" className="nous-button" onClick={() => loadGraph(viewMode)}>Retry loading graph</button>
                  </div>
                )}
                <ArchitectureCanvas
                  nodes={blastRadiusData?.subgraph_nodes ?? graphData?.nodes ?? EMPTY_NODES}
                  edges={blastRadiusData?.subgraph_edges ?? graphData?.edges ?? EMPTY_EDGES}
                  onSelectNode={handleNodeClick}
                  focusNodeId={graphFocusId}
                  layoutDirection={layoutDirection}
                  isBlastRadiusActive={!!blastRadiusData}
                />
              </div>
            </div>
            <NodeInspector
              key={selectedNode?.id}
              node={selectedNode}
              onOpenFile={handleFocusFileInGraph}
              onClose={() => {
                setSelectedNode(null);
                setGraphFocusId(undefined);
                if (window.matchMedia('(width < 64rem)').matches) {
                  requestAnimationFrame(() => document.getElementById('graph-lens')?.focus());
                }
              }}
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
          onSelectWorkspace={setActiveWorkspace}
          onOpenTool={handleOpenDeepTool}
          onOpenExport={() => setIsExportOpen(true)}
          onOpenIngest={() => {
            setIngestModalTab('local');
            setIsIngestModalOpen(true);
          }}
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
          onSuccess={refreshAfterIngest}
          samples={samples}
          initialTab={ingestModalTab}
          currentRepoPath={status?.current_repo_path}
        />
      </>
    </AppShell>
  );
}

export default App;
