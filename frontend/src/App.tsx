import { useState, useEffect, useCallback } from 'react';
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
} from './services/api';
import { Header } from './components/layout/Header';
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
import { RepositoryDashboard } from './components/dashboard/RepositoryDashboard';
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

export function App() {
  // Navigation Screens: 'dashboard' (landing overview) vs 'graph' (interactive visual architecture canvas)
  const [activeScreen, setActiveScreen] = useState<'dashboard' | 'graph'>('dashboard');
  const [viewMode, setViewMode] = useState<ViewMode>('file');
  const [layoutDirection, setLayoutDirection] = useState<'TB' | 'LR'>('TB');
  const [graphData, setGraphData] = useState<GraphStructureResponse | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNodeData | null>(null);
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

  // Nous Ultimate Modals (Phases 8–11)
  const [isContextCompilerOpen, setIsContextCompilerOpen] = useState(false);
  const [isMemoryVaultOpen, setIsMemoryVaultOpen] = useState(false);
  const [isAnalystsHubOpen, setIsAnalystsHubOpen] = useState(false);
  const [isMCPConnectOpen, setIsMCPConnectOpen] = useState(false);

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

  const handleOpenArchaeology = (file?: string) => {
    setArchaeologyTargetFile(file);
    setIsArchaeologyOpen(true);
  };

  const [blastRadiusData, setBlastRadiusData] = useState<BlastRadiusResponse | null>(null);
  const [status, setStatus] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Load graph structure from backend
  const loadGraph = useCallback(async (mode: ViewMode = viewMode) => {
    setIsLoading(true);
    try {
      const statusRes = await fetchIngestStatus();
      setStatus((prev: any) => {
        if (prev?.current_repo_path && prev.current_repo_path !== statusRes?.current_repo_path) {
          setSelectedNode(null);
          setBlastRadiusData(null);
        }
        return statusRes;
      });
      if (statusRes && statusRes.is_loaded && statusRes.current_repo_path && statusRes.files_count > 0) {
        const data = await fetchGraphStructure(mode);
        setGraphData(data);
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
  }, [viewMode]);

  // Initial load
  useEffect(() => {
    loadGraph();
    fetchSamples()
      .then((res) => setSamples(res.samples))
      .catch((err) => console.error('Failed to load sample repos:', err));
  }, [loadGraph]);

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
  }, [hasEnteredProject]);

  const handleViewModeChange = (mode: ViewMode) => {
    setViewMode(mode);
    setBlastRadiusData(null);
    loadGraph(mode);
  };

  const handleNavigateToGraph = (mode: ViewMode) => {
    setViewMode(mode);
    setBlastRadiusData(null);
    loadGraph(mode);
    setActiveScreen('graph');
  };

  const handleNodeClick = (nodeData: GraphNodeData) => {
    setSelectedNode(nodeData);
  };

  const handleCalculateBlastRadius = async (targetId: string, targetType: 'symbol' | 'file' = 'file') => {
    try {
      const blast = await fetchBlastRadius(targetId, targetType);
      setBlastRadiusData(blast);
      setActiveScreen('graph');
    } catch (err) {
      console.error('Blast radius calculation failed:', err);
    }
  };

  const handleSelectSearchResult = (result: SearchResultItem) => {
    const normRel = (result.relative_path || '').replace(/\\/g, '/').toLowerCase();
    const node = graphData?.nodes.find((n) => {
      const nRel = ((n.data?.relativePath as string) || '').replace(/\\/g, '/').toLowerCase();
      return (
        n.id === result.node_id ||
        n.id === result.file_path ||
        n.data?.filePath === result.file_path ||
        (Boolean(normRel) && (nRel === normRel || nRel.endsWith('/' + normRel)))
      );
    });
    if (node) {
      setSelectedNode(node.data);
      setActiveScreen('graph');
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
          loadGraph();
        }}
        samples={samples}
        currentLoadedPath={status?.is_loaded ? status?.current_repo_path : null}
        onResumeSession={() => {
          setHasEnteredProject(true);
          loadGraph();
        }}
      />
    );
  }

  return (
    <div className="flex flex-col h-screen w-screen bg-slate-950 text-slate-100 overflow-hidden font-sans">
      {/* Top Navigation Bar */}
      <Header
        activeScreen={activeScreen}
        onNavigateScreen={setActiveScreen}
        currentViewMode={viewMode}
        onViewModeChange={handleViewModeChange}
        onOpenSearch={() => setIsSearchOpen(true)}
        onOpenSequence={() => {
          setSequenceTargetSymbol(undefined);
          setIsSequenceOpen(true);
        }}
        onOpenRules={() => setIsRulesOpen(true)}
        onOpenClones={() => setIsClonesOpen(true)}
        onOpenDatabase={() => setIsDatabaseOpen(true)}
        onOpenSecurity={() => setIsSecurityOpen(true)}
        onOpenFramework={() => setIsFrameworkOpen(true)}
        onOpenExport={() => setIsExportOpen(true)}
        onOpenExecutiveReport={() => setIsExecutiveReportOpen(true)}
        onOpenPlatformDocs={() => setIsPlatformDocsOpen(true)}
        onOpenArchitectAI={() => handleOpenArchitectAI()}
        onOpenRippleSimulator={() => handleOpenRippleSimulator()}
        onOpenArchaeology={handleOpenArchaeology}
        onOpenContextCompiler={() => setIsContextCompilerOpen(true)}
        onOpenMemoryVault={() => setIsMemoryVaultOpen(true)}
        onOpenAnalystsHub={() => setIsAnalystsHubOpen(true)}
        onOpenMCPConnect={() => setIsMCPConnectOpen(true)}
        onRefreshGraph={() => loadGraph()}
        currentRepoPath={status?.current_repo_path}
        onOpenGateway={() => setHasEnteredProject(false)}
      />

      {/* Main Workspace: Either Landing Ingest Portal OR Repository Dashboard OR Architecture Graph */}
      <main className="flex-1 relative flex overflow-hidden">
        {isLoading && !graphData && !status ? (
          <div className="flex-1 flex flex-col items-center justify-center bg-slate-950 text-slate-400 gap-3">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-400"></div>
            <span className="text-xs font-mono">Initializing software intelligence engine...</span>
          </div>
        ) : !status?.is_loaded || !status?.current_repo_path ? (
          <LandingIngestPortal
            onIngestSuccess={() => {
              setHasEnteredProject(true);
              loadGraph();
            }}
            samples={samples}
            currentLoadedPath={null}
          />
        ) : activeScreen === 'dashboard' ? (
          <RepositoryDashboard
            currentRepoPath={status?.current_repo_path}
            summary={graphData?.summary}
            onNavigateToGraph={handleNavigateToGraph}
            onOpenDatabase={() => setIsDatabaseOpen(true)}
            onOpenSecurity={() => setIsSecurityOpen(true)}
            onOpenFramework={() => setIsFrameworkOpen(true)}
            onOpenSequence={() => {
              setSequenceTargetSymbol(undefined);
              setIsSequenceOpen(true);
            }}
            onOpenRules={() => setIsRulesOpen(true)}
            onOpenClones={() => setIsClonesOpen(true)}
            onOpenSearch={() => setIsSearchOpen(true)}
            onOpenAnalytics={() => setIsAnalyticsOpen(true)}
            onOpenIngestModal={() => {
              setIngestModalTab('local');
              setIsIngestModalOpen(true);
            }}
            onOpenTimeline={() => setIsTimelineOpen(true)}
            onOpenApiFlow={() => setIsApiFlowOpen(true)}
            onOpenDependencies={() => setIsDependenciesOpen(true)}
            onOpenCompare={() => setIsCompareOpen(true)}
            onOpenReview={() => setIsReviewOpen(true)}
            onOpenDeadCode={() => setIsDeadCodeOpen(true)}
            onOpenImpact={() => setIsImpactOpen(true)}
            onOpenDataFlow={() => setIsDataFlowOpen(true)}
            onOpenApiMapper={() => setIsApiMapperOpen(true)}
            onOpenArchitectureStyle={() => setIsArchitectureStyleOpen(true)}
            onOpenDrift={() => setIsDriftOpen(true)}
            onOpenTechDebt={() => setIsTechDebtOpen(true)}
            onOpenModuleHealth={() => setIsModuleHealthOpen(true)}
            onOpenRefactoring={() => setIsRefactoringOpen(true)}
            onOpenDocs={() => setIsDocsOpen(true)}
            onOpenPRImpact={() => setIsPRImpactOpen(true)}
            onOpenTestAdvisor={() => setIsTestAdvisorOpen(true)}
            onOpenTimeMachine={() => setIsTimeMachineOpen(true)}
            onOpenPlayback={() => setIsPlaybackOpen(true)}
            onOpenKnowledgeGraph={() => setIsKnowledgeGraphOpen(true)}
            onOpenMigration={() => setIsMigrationOpen(true)}
            onOpenExecutiveReport={() => setIsExecutiveReportOpen(true)}
            onOpenPlatformDocs={() => setIsPlatformDocsOpen(true)}
            onOpenArchitectAI={() => handleOpenArchitectAI()}
            onOpenRippleSimulator={() => handleOpenRippleSimulator()}
            onOpenArchaeology={handleOpenArchaeology}
            onOpenContextCompiler={() => setIsContextCompilerOpen(true)}
            onOpenMemoryVault={() => setIsMemoryVaultOpen(true)}
            onOpenAnalystsHub={() => setIsAnalystsHubOpen(true)}
            onOpenMCPConnect={() => setIsMCPConnectOpen(true)}
          />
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
                <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 z-20 gap-3">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-cyan-400"></div>
                  <span className="text-xs font-mono text-slate-400">Building architecture topology...</span>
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
              onCalculateBlastRadius={(nodeId) => handleCalculateBlastRadius(nodeId, 'file')}
              onTraceSequence={handleTraceSequence}
              onAskArchitectAI={(nodeId, label) =>
                handleOpenArchitectAI(nodeId, `Explain the architectural role and dependencies of ${label}`)
              }
              onSimulateRipple={(nodeId, nodeType) => handleOpenRippleSimulator(nodeId, nodeType)}
            />
          </>
        )}

        {/* Analytics Left Drawer */}
        <AnalyticsDrawer
          isOpen={isAnalyticsOpen}
          onClose={() => setIsAnalyticsOpen(false)}
          onSelectSymbol={(symId) => {
            const node = graphData?.nodes.find((n) => n.id === symId);
            if (node) {
              setSelectedNode(node.data);
              setActiveScreen('graph');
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
          onNavigateScreen={setActiveScreen}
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
          onOpenContextCompiler={() => setIsContextCompilerOpen(true)}
          onOpenMemoryVault={() => setIsMemoryVaultOpen(true)}
          onOpenAnalystsHub={() => setIsAnalystsHubOpen(true)}
          onOpenMCPConnect={() => setIsMCPConnectOpen(true)}
        />

        {/* Sequence Diagram Modal */}
        <SequenceModal
          isOpen={isSequenceOpen}
          onClose={() => {
            setIsSequenceOpen(false);
            setSequenceTargetSymbol(undefined);
          }}
          targetSymbolId={sequenceTargetSymbol}
        />

        {/* Architecture Rules Linter Modal */}
        <RulesModal
          isOpen={isRulesOpen}
          onClose={() => setIsRulesOpen(false)}
        />

        {/* AST Duplicate Code & Clones Modal */}
        <ClonesModal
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
          isOpen={isDeadCodeOpen}
          onClose={() => setIsDeadCodeOpen(false)}
          onSelectSymbol={(symId) => {
            const node = graphData?.nodes.find((n) => n.id === symId);
            if (node) {
              setSelectedNode(node.data);
              setActiveScreen('graph');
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
          isOpen={isDataFlowOpen}
          onClose={() => setIsDataFlowOpen(false)}
          onSelectSymbol={(symId) => {
            const node = graphData?.nodes.find((n) => n.id === symId);
            if (node) {
              setSelectedNode(node.data);
              setActiveScreen('graph');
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
              setActiveScreen('graph');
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
              setActiveScreen('graph');
            }
          }}
        />

        {/* Ripple Effect & Failure Cascade Simulator Modal */}
        <RippleSimulatorModal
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
              setActiveScreen('graph');
            }
          }}
        />

        {/* Code Archaeology & Intent Forensics Modal */}
        <ArchaeologyModal
          isOpen={isArchaeologyOpen}
          onClose={() => {
            setIsArchaeologyOpen(false);
            setArchaeologyTargetFile(undefined);
          }}
          initialFile={archaeologyTargetFile}
        />

        {/* Nous Ultimate Modals (Phases 8–11) — keyed by repo path to guarantee fresh state on switch */}
        <ContextCompilerModal
          key={`cc-${status?.current_repo_path || 'none'}`}
          isOpen={isContextCompilerOpen}
          onClose={() => setIsContextCompilerOpen(false)}
        />
        <MemoryVaultModal
          key={`mem-${status?.current_repo_path || 'none'}`}
          isOpen={isMemoryVaultOpen}
          onClose={() => setIsMemoryVaultOpen(false)}
        />
        <AnalystsHubModal
          key={`an-${status?.current_repo_path || 'none'}`}
          isOpen={isAnalystsHubOpen}
          onClose={() => setIsAnalystsHubOpen(false)}
        />
        <MCPConnectModal
          key={`mcp-${status?.current_repo_path || 'none'}`}
          isOpen={isMCPConnectOpen}
          onClose={() => setIsMCPConnectOpen(false)}
        />

        {/* Ingest Modal */}
        <IngestModal
          isOpen={isIngestModalOpen}
          onClose={() => setIsIngestModalOpen(false)}
          onSuccess={() => {
            loadGraph();
          }}
          samples={samples}
          initialTab={ingestModalTab}
          currentRepoPath={status?.current_repo_path}
        />
      </main>
    </div>
  );
}

export default App;
