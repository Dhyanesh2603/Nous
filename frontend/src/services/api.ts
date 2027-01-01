import axios from 'axios';
import type {
  GraphStructureResponse,
  BlastRadiusResponse,
  SearchResponse,
  ArchitectureMetricsResponse,
  FileContentResponse,
  SampleItem,
  GitChurnReport,
  CloneReport,
  ArchitectureRule,
  RuleEvaluationReport,
  SequenceDiagramResponse,
  ArchitecturalSummary,
  FactSummary,
  FactQueryResponse,
  RouteFact,
  SymbolFactsResponse,
  DatabaseSchemaReport,
  SecurityAuditReport,
  PerformanceReport,
  FrameworkOverviewReport,
  RepositoryHealthScorecard,
  ArchaeologyResponse,
  LegacyFlagItem,
  CleanArchitectureReport,
  CleanArchitectureViolation,
  ArchitectureSynthesisResponse,
  SynthesizedBlueprint,
  ArchitectureFixPromptResponse,
  FusionMethod,
  FusionResponse,
  DSLSearchResponse,
  SmartQueryResponse,
  AgentQAResponse,
  RetrievalIndexStatus,
  IncrementalUpdateReport,
  SemanticIndexBuildResponse,
  MemoryType,
  MemoryRecord,
  MemoryListResponse,
  MemorySearchResponse,
  MemoryMineReport,
  ContextTaskType,
  CompiledContextPackage,
  AnalystName,
  AnalystsHubReport,
  MCPToolsListResponse,
  MCPConfigResponse,
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000, // 60s for git clones and large repos
});

export const fetchGraphStructure = async (
  viewMode: string = 'file',
  moduleId?: string
): Promise<GraphStructureResponse> => {
  const params: Record<string, string> = { view_mode: viewMode };
  if (moduleId) {
    params.module_id = moduleId;
  }
  const res = await api.get<GraphStructureResponse>('/graph/structure', { params });
  return res.data;
};

export const fetchBlastRadius = async (
  targetId: string,
  targetType: 'symbol' | 'file' = 'file',
  maxDepth: number = 3
): Promise<BlastRadiusResponse> => {
  const res = await api.get<BlastRadiusResponse>('/graph/blast-radius', {
    params: {
      target_id: targetId,
      target_type: targetType,
      max_depth: maxDepth,
    },
  });
  return res.data;
};

export const searchSymbols = async (
  query: string,
  limit: number = 20,
  kind?: string
): Promise<SearchResponse> => {
  const params: Record<string, any> = { q: query, limit };
  if (kind) params.kind = kind;
  const res = await api.get<SearchResponse>('/search', { params });
  return res.data;
};

export const fetchArchitectureMetrics = async (): Promise<ArchitectureMetricsResponse> => {
  const res = await api.get<ArchitectureMetricsResponse>('/analysis/metrics');
  return res.data;
};

export const fetchGitChurnReport = async (): Promise<GitChurnReport> => {
  const res = await api.get<GitChurnReport>('/analysis/git-churn');
  return res.data;
};

export const fetchCloneReport = async (
  minTokens: number = 15,
  similarityThreshold: number = 0.8
): Promise<CloneReport> => {
  const res = await api.get<CloneReport>('/analysis/clones', {
    params: { min_tokens: minTokens, similarity_threshold: similarityThreshold },
  });
  return res.data;
};

export const fetchArchitectureRules = async (preset?: string): Promise<RuleEvaluationReport> => {
  const params: Record<string, string> = {};
  if (preset) params.preset = preset;
  const res = await api.get<RuleEvaluationReport>('/analysis/rules', { params });
  return res.data;
};

export const evaluateCustomRules = async (rules: ArchitectureRule[]): Promise<RuleEvaluationReport> => {
  const res = await api.post<RuleEvaluationReport>('/analysis/rules/evaluate', rules);
  return res.data;
};

export const fetchSequenceDiagram = async (symbolId: string, maxDepth: number = 5): Promise<SequenceDiagramResponse> => {
  const res = await api.get<SequenceDiagramResponse>('/analysis/sequence', {
    params: { symbol_id: symbolId, max_depth: maxDepth },
  });
  return res.data;
};

export const fetchDesignPatterns = async (): Promise<ArchitecturalSummary> => {
  const res = await api.get<ArchitecturalSummary>('/analysis/patterns');
  return res.data;
};

export const fetchFileContent = async (
  filePath: string,
  startLine?: number,
  endLine?: number
): Promise<FileContentResponse> => {
  const params: Record<string, any> = { file_path: filePath };
  if (startLine !== undefined) params.start_line = startLine;
  if (endLine !== undefined) params.end_line = endLine;
  const res = await api.get<FileContentResponse>('/files/content', { params });
  return res.data;
};

const INGEST_TIMEOUT_MS = 300000; // 5 min for large remote git clones & AST indexing

export const ingestRepository = async (path: string): Promise<any> => {
  const res = await api.post('/ingest', { path }, { timeout: INGEST_TIMEOUT_MS });
  return res.data;
};

export const ingestGitRepository = async (gitUrl: string, branch?: string): Promise<any> => {
  const res = await api.post('/ingest', { git_url: gitUrl, branch }, { timeout: INGEST_TIMEOUT_MS });
  return res.data;
};

export const uploadFileForIngest = async (file: File): Promise<any> => {
  const formData = new FormData();
  formData.append('file', file);
  const res = await api.post('/ingest/file-upload', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    timeout: INGEST_TIMEOUT_MS,
  });
  return res.data;
};

export const uploadZipForIngest = async (file: File): Promise<any> => {
  const formData = new FormData();
  formData.append('file', file);
  const res = await api.post('/ingest/zip', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
    timeout: INGEST_TIMEOUT_MS,
  });
  return res.data;
};

export const ingestSample = async (sampleName: string): Promise<any> => {
  const res = await api.post('/ingest/sample', { sample_id: sampleName });
  return res.data;
};

export const fetchSamples = async (): Promise<{ samples: SampleItem[] }> => {
  const res = await api.get<{ samples: SampleItem[] }>('/ingest/samples');
  return res.data;
};

export const fetchIngestStatus = async (): Promise<any> => {
  const res = await api.get('/ingest/status');
  return res.data;
};

export const resetRepository = async (): Promise<{ status: string; message: string }> => {
  const res = await api.post('/ingest/reset');
  return res.data;
};

// RipEx Facts API Calls
export const fetchFactSummary = async (): Promise<FactSummary> => {
  const res = await api.get<FactSummary>('/facts/summary');
  return res.data;
};

export const queryFacts = async (params: {
  subject?: string;
  predicate?: string;
  object?: string;
  kind?: string;
  file_path?: string;
  limit?: number;
}): Promise<FactQueryResponse> => {
  const res = await api.get<FactQueryResponse>('/facts/query', { params });
  return res.data;
};

export const fetchApiRoutes = async (): Promise<RouteFact[]> => {
  const res = await api.get<RouteFact[]>('/facts/routes');
  return res.data;
};

export const fetchSymbolFacts = async (symbolId: string): Promise<SymbolFactsResponse> => {
  const res = await api.get<SymbolFactsResponse>(`/facts/symbol/${encodeURIComponent(symbolId)}`);
  return res.data;
};

// Database Schema & ERD
export const fetchDatabaseSchema = async (): Promise<DatabaseSchemaReport> => {
  const res = await api.get<DatabaseSchemaReport>('/database/schema');
  return res.data;
};

// Security Audit
export const fetchSecurityAudit = async (): Promise<SecurityAuditReport> => {
  const res = await api.get<SecurityAuditReport>('/security/audit');
  return res.data;
};

// Performance Insights
export const fetchPerformanceInsights = async (): Promise<PerformanceReport> => {
  const res = await api.get<PerformanceReport>('/performance/insights');
  return res.data;
};

// Framework Overview
export const fetchFrameworkOverview = async (): Promise<FrameworkOverviewReport> => {
  const res = await api.get<FrameworkOverviewReport>('/framework/overview');
  return res.data;
};

// Health Scorecard
export const fetchHealthScorecard = async (): Promise<RepositoryHealthScorecard> => {
  const res = await api.get<RepositoryHealthScorecard>('/analysis/health-scorecard');
  return res.data;
};

// Timeline & Evolution
export const fetchTimelineEvolution = async (maxCommits: number = 40): Promise<any> => {
  const res = await api.get('/timeline/evolution', { params: { max_commits: maxCommits } });
  return res.data;
};

// API Lifecycle & Flow
export const fetchApiFlowCatalog = async (): Promise<any> => {
  const res = await api.get('/api-flow/catalog');
  return res.data;
};

// Supply Chain & Dependencies
export const fetchSupplyChain = async (): Promise<any> => {
  const res = await api.get('/dependencies/supply-chain');
  return res.data;
};

// Architecture Comparison & Diff
export const compareRepositoryDiff = async (baseRef: string = 'HEAD~1', targetRef: string = 'HEAD'): Promise<any> => {
  const res = await api.post('/compare/diff', { base_ref: baseRef, target_ref: targetRef });
  return res.data;
};

// Automated Code Review
export const fetchCodeReview = async (): Promise<any> => {
  const res = await api.get('/review/audit');
  return res.data;
};

// Watch Mode
export const toggleWatchMode = async (): Promise<{ is_watching: boolean; watched_path: string | null }> => {
  const res = await api.post('/ingest/watch/toggle');
  return res.data;
};

export const fetchWatchStatus = async (): Promise<{ is_watching: boolean; watched_path: string | null }> => {
  const res = await api.get('/ingest/watch/status');
  return res.data;
};

// ==========================================
// PHASE 1 — ADVANCED CODE INTELLIGENCE APIs
// ==========================================

// 1. Enhanced Dead Code Detection
export const fetchDeadCodeReport = async (): Promise<any> => {
  const res = await api.get('/analysis/dead-code-report');
  return res.data;
};

// 2. Change Impact Simulator
export const fetchSimulationTargets = async (): Promise<any> => {
  const res = await api.get('/analysis/impact-simulate/targets');
  return res.data;
};

export const simulateChangeImpact = async (
  targetId: string,
  simulationType: string,
  newNameOrPath?: string
): Promise<any> => {
  const res = await api.post('/analysis/impact-simulate', {
    target_id: targetId,
    simulation_type: simulationType,
    new_name_or_path: newNameOrPath,
  });
  return res.data;
};

// 3. Data Flow Analysis
export const fetchDataFlowChains = async (): Promise<any> => {
  const res = await api.get('/analysis/data-flow/chains');
  return res.data;
};

export const traceSymbolDataFlow = async (entrySymbol: string): Promise<any> => {
  const res = await api.get('/analysis/data-flow/trace', { params: { entry_symbol: entrySymbol } });
  return res.data;
};

// 4. API Dependency Mapping
export const fetchApiDependencies = async (): Promise<any> => {
  const res = await api.get('/analysis/api-dependencies');
  return res.data;
};

// ==========================================
// PHASE 2 — ARCHITECTURE INTELLIGENCE APIs
// ==========================================

// 6. Automatic Architecture Detection
export const fetchArchitectureStyle = async (): Promise<any> => {
  const res = await api.get('/analysis/architecture-style');
  return res.data;
};

// 7. Architecture Drift Timeline
export const fetchArchitectureDrift = async (maxSamples: number = 12): Promise<any> => {
  const res = await api.get('/analysis/architecture-drift', { params: { max_samples: maxSamples } });
  return res.data;
};

// 8. Technical Debt Engine
export const fetchTechnicalDebt = async (): Promise<any> => {
  const res = await api.get('/analysis/tech-debt');
  return res.data;
};

// 9. Module Health Dashboard
export const fetchModuleHealth = async (): Promise<any> => {
  const res = await api.get('/analysis/module-health');
  return res.data;
};

// 10. Intelligent Refactoring Advisor
export const fetchRefactoringSuggestions = async (): Promise<any> => {
  const res = await api.get('/analysis/refactoring-suggestions');
  return res.data;
};

// ==========================================
// PHASE 3 — AI ENGINEERING ASSISTANT APIs
// ==========================================

// 12. Automatic Documentation Generator
export const fetchGeneratedDocs = async (): Promise<any> => {
  const res = await api.get('/analysis/generate-docs');
  return res.data;
};

export const fetchPlatformDocs = async (): Promise<{ title: string; markdown: string }> => {
  const res = await api.get<{ title: string; markdown: string }>('/analysis/platform-docs');
  return res.data;
};

// 13. PR Impact Analyzer
export const fetchPRImpactReport = async (diffTarget: string = 'HEAD~1'): Promise<any> => {
  const res = await api.get('/analysis/pr-impact', { params: { diff_target: diffTarget } });
  return res.data;
};

// 15. Intelligent Test Advisor
export const fetchTestAdvice = async (): Promise<any> => {
  const res = await api.get('/analysis/test-advice');
  return res.data;
};

// ==========================================
// PHASE 4 — ENTERPRISE & WOW FEATURES APIs
// ==========================================

// 16. Repository Time Machine
export const fetchTimeMachineFrames = async (maxFrames: number = 30): Promise<any> => {
  const res = await api.get('/analysis/time-machine/frames', { params: { max_frames: maxFrames } });
  return res.data;
};

// 17. Interactive Execution Playback
export const fetchPlaybackCandidates = async (): Promise<any> => {
  const res = await api.get('/analysis/execution-playback/candidates');
  return res.data;
};

export const tracePlaybackExecution = async (entryIdOrName: string): Promise<any> => {
  const res = await api.post('/analysis/execution-playback/trace', { entry_id_or_name: entryIdOrName });
  return res.data;
};

// 18. Unified Repository Knowledge Graph
export const fetchUnifiedKnowledgeGraph = async (): Promise<any> => {
  const res = await api.get('/analysis/knowledge-graph');
  return res.data;
};

// 20. AI Refactoring & Migration Planner
export const fetchMigrationPlans = async (): Promise<any> => {
  const res = await api.get('/analysis/migration-plans');
  return res.data;
};

// 21. Executive Architecture & Security Audit Report
export const fetchExecutiveReport = async (): Promise<any> => {
  const res = await api.get('/analysis/executive-report');
  return res.data;
};

// 22. Architect AI (Graph-RAG Engine)
export const fetchArchitectAIQuery = async (
  query: string,
  provider?: string,
  model?: string,
  focusNodeId?: string,
  apiKey?: string
): Promise<any> => {
  const res = await api.post('/ai/architect-query', {
    query,
    provider: provider || undefined,
    model: model || undefined,
    focus_node_id: focusNodeId || undefined,
    api_key: apiKey || undefined,
  });
  return res.data;
};

export const setAIProviderKey = async (
  provider: string,
  apiKey: string,
  model?: string
): Promise<any> => {
  const res = await api.post('/ai/set-key', {
    provider,
    api_key: apiKey,
    model: model || undefined,
  });
  return res.data;
};

export const fetchAIStatus = async (): Promise<any> => {
  const res = await api.get('/ai/status');
  return res.data;
};

export const fetchSuggestedAIQuestions = async (): Promise<{ questions: string[] }> => {
  const res = await api.get<{ questions: string[] }>('/ai/suggested-questions');
  return res.data;
};

// 23. Interactive Ripple Effect Simulator
export const fetchRippleTargets = async (): Promise<{ targets: any[] }> => {
  const res = await api.get<{ targets: any[] }>('/analysis/ripple/targets');
  return res.data;
};

export const fetchRippleSimulation = async (
  targetId: string,
  targetType: string = 'file',
  changeType: string = 'breaking'
): Promise<any> => {
  const res = await api.post('/analysis/ripple/simulate', {
    target_id: targetId,
    target_type: targetType,
    change_type: changeType,
  });
  return res.data;
};

// 24. Code Archaeology & Legacy Flags Forensics
export const fetchArchaeology = async (
  file?: string,
  symbol?: string
): Promise<ArchaeologyResponse> => {
  const params: Record<string, string> = {};
  if (file) params.file = file;
  if (symbol) params.symbol = symbol;
  const res = await api.get<ArchaeologyResponse>('/archaeology', { params });
  return res.data;
};

export const fetchArchaeologyFiles = async (): Promise<{ files: string[] }> => {
  const res = await api.get<{ files: string[] }>('/archaeology/files');
  return res.data;
};

export const fetchLegacyFlags = async (
  filePath?: string
): Promise<LegacyFlagItem[]> => {
  const params: Record<string, string> = {};
  if (filePath) params.file_path = filePath;
  const res = await api.get<LegacyFlagItem[]>('/archaeology/legacy-flags', { params });
  return res.data;
};

// 25. Clean Architecture 4-Tier Blueprint & Drift Fix Prompt
export const fetchCleanArchitectureDrift = async (): Promise<CleanArchitectureReport> => {
  const res = await api.get<CleanArchitectureReport>('/analysis/clean-architecture');
  return res.data;
};

export const generateDriftFixPrompt = async (
  violationId: string
): Promise<{ prompt: string; violation: CleanArchitectureViolation }> => {
  const res = await api.post<{ prompt: string; violation: CleanArchitectureViolation }>(
    '/analysis/drift-fix-prompt',
    { violation_id: violationId }
  );
  return res.data;
};

export const fetchSynthesizedArchitecture = async (): Promise<ArchitectureSynthesisResponse> => {
  const res = await api.get<ArchitectureSynthesisResponse>('/analysis/drift/synthesize');
  return res.data;
};

export const generateBlueprintFixPrompt = async (
  blueprint: SynthesizedBlueprint
): Promise<ArchitectureFixPromptResponse> => {
  const res = await api.post<ArchitectureFixPromptResponse>('/analysis/drift/fix-prompt', {
    blueprint,
  });
  return res.data;
};

// ==========================================
// PHASE 7 — HYBRID RETRIEVAL, DSL & AGENTIC Q&A APIs
// ==========================================

export const smartSearch = async (
  query: string,
  options?: {
    method?: FusionMethod;
    limit?: number;
    context_file?: string;
    context_symbol?: string;
    kind?: string;
  }
): Promise<SmartQueryResponse> => {
  const res = await api.post<SmartQueryResponse>('/search/query', {
    query,
    method: options?.method ?? 'rrf',
    limit: options?.limit ?? 10,
    context_file: options?.context_file ?? undefined,
    context_symbol: options?.context_symbol ?? undefined,
    kind: options?.kind ?? undefined,
  });
  return res.data;
};

export const hybridSearch = async (
  query: string,
  options?: {
    method?: FusionMethod;
    limit?: number;
    context_file?: string;
    context_symbol?: string;
    kind?: string;
  }
): Promise<FusionResponse> => {
  const res = await api.post<FusionResponse>('/search/hybrid', {
    query,
    method: options?.method ?? 'rrf',
    limit: options?.limit ?? 10,
    context_file: options?.context_file ?? undefined,
    context_symbol: options?.context_symbol ?? undefined,
    kind: options?.kind ?? undefined,
  });
  return res.data;
};

export const dslSearch = async (
  query: string,
  limit: number = 20
): Promise<DSLSearchResponse> => {
  const res = await api.post<DSLSearchResponse>('/search/dsl', {
    query,
    limit,
  });
  return res.data;
};

export const askCodebaseQA = async (
  question: string,
  options?: { max_steps?: number; use_llm?: boolean }
): Promise<AgentQAResponse> => {
  const res = await api.post<AgentQAResponse>('/search/ask', {
    question,
    max_steps: options?.max_steps ?? 5,
    use_llm: options?.use_llm ?? true,
  });
  return res.data;
};

export const getRetrievalIndexStatus = async (): Promise<RetrievalIndexStatus> => {
  const res = await api.get<RetrievalIndexStatus>('/search/index/status');
  return res.data;
};

export const triggerIncrementalIndexUpdate = async (
  mode: 'auto' | 'fs' | 'git' = 'auto',
  autoCompact: boolean = true
): Promise<IncrementalUpdateReport> => {
  const res = await api.post<IncrementalUpdateReport>('/search/index/update', {
    mode,
    auto_compact: autoCompact,
  });
  return res.data;
};

export const buildSemanticIndex = async (
  provider: 'auto' | 'fastembed' | 'hashing' | 'api' = 'auto'
): Promise<SemanticIndexBuildResponse> => {
  const res = await api.post<SemanticIndexBuildResponse>('/search/index/embed', {
    provider,
  });
  return res.data;
};

export const explainRippleImpact = async (
  targetId: string,
  changeType: string = 'breaking',
  useLlm: boolean = false
): Promise<AgentQAResponse> => {
  const res = await api.post<AgentQAResponse>('/analysis/ripple/explain', {
    target_id: targetId,
    change_type: changeType,
    use_llm: useLlm,
  });
  return res.data;
};

// ==========================================
// NOUS ULTIMATE (PHASES 8–11) — MEMORY, CONTEXT COMPILER, MCP & ANALYSTS
// ==========================================

export const fetchMemories = async (params?: {
  memory_type?: MemoryType;
  file?: string;
  symbol?: string;
}): Promise<MemoryListResponse> => {
  const res = await api.get<MemoryListResponse>('/memory', { params });
  return res.data;
};

export const createMemory = async (payload: {
  memory_type: MemoryType;
  title: string;
  content: string;
  rationale?: string;
  alternatives?: string[];
  tradeoffs?: string[];
  root_cause?: string;
  fix_summary?: string;
  linked_files?: string[];
  linked_symbols?: string[];
  tags?: string[];
}): Promise<MemoryRecord> => {
  const res = await api.post<MemoryRecord>('/memory', payload);
  return res.data;
};

export const deleteMemory = async (memoryId: string): Promise<{ deleted: boolean; id: string }> => {
  const res = await api.delete<{ deleted: boolean; id: string }>(`/memory/${encodeURIComponent(memoryId)}`);
  return res.data;
};

export const searchMemories = async (
  query: string,
  options?: { memory_type?: MemoryType; files?: string[]; symbols?: string[]; limit?: number }
): Promise<MemorySearchResponse> => {
  const res = await api.post<MemorySearchResponse>('/memory/search', {
    query,
    memory_type: options?.memory_type,
    files: options?.files ?? [],
    symbols: options?.symbols ?? [],
    limit: options?.limit ?? 15,
  });
  return res.data;
};

export const mineRepositoryMemories = async (): Promise<MemoryMineReport> => {
  const res = await api.post<MemoryMineReport>('/memory/mine');
  return res.data;
};

export const compileContextPackage = async (payload: {
  task: string;
  task_type: ContextTaskType;
  token_budget: number;
  focus_files?: string[];
  focus_symbols?: string[];
  fusion_method?: FusionMethod;
}): Promise<CompiledContextPackage> => {
  const res = await api.post<CompiledContextPackage>('/context/compile', {
    task: payload.task,
    task_type: payload.task_type,
    token_budget: payload.token_budget,
    focus_files: payload.focus_files ?? [],
    focus_symbols: payload.focus_symbols ?? [],
    fusion_method: payload.fusion_method ?? 'rrf',
  });
  return res.data;
};

export const runAutonomousAnalysts = async (options?: {
  analysts?: AnalystName[];
  scope_files?: string[];
  record_to_memory?: boolean;
}): Promise<AnalystsHubReport> => {
  const res = await api.post<AnalystsHubReport>('/analysts/run', {
    analysts: options?.analysts,
    scope_files: options?.scope_files ?? [],
    record_to_memory: options?.record_to_memory ?? false,
  });
  return res.data;
};

export const fetchMCPTools = async (): Promise<MCPToolsListResponse> => {
  const res = await api.get<MCPToolsListResponse>('/mcp/tools');
  return res.data;
};

export const fetchMCPConfigs = async (): Promise<MCPConfigResponse> => {
  const res = await api.get<MCPConfigResponse>('/mcp/config');
  return res.data;
};

export const callMCPTool = async (
  name: string,
  args: Record<string, any> = {}
): Promise<{ content: Array<{ type: string; text: string }>; structuredContent?: any; isError?: boolean }> => {
  const res = await api.post('/mcp/call', { name, arguments: args });
  return res.data;
};

// Aliases for compatibility
export const getGraphStructure = fetchGraphStructure;
export const getBlastRadius = fetchBlastRadius;
export const searchCodebase = searchSymbols;
export const getMetrics = fetchArchitectureMetrics;
export const getGitChurn = fetchGitChurnReport;
export const getCodeClones = fetchCloneReport;
export const getArchitectureRules = fetchArchitectureRules;
export const getSequenceDiagram = fetchSequenceDiagram;
export const getDesignPatterns = fetchDesignPatterns;
export const getFileContent = fetchFileContent;
export const getSamples = fetchSamples;
export const getIngestStatus = fetchIngestStatus;

export default api;


