import React, { useState, useEffect } from 'react';
import {
  Sparkles,
  X,
  Send,
  Workflow,
  Copy,
  Check,
  Code2,
  Cpu,
  Layers,
  HelpCircle,
  Key,
} from 'lucide-react';
import type { ArchitectAIResponse, AIProviderStatus } from '../../types';
import {
  fetchArchitectAIQuery,
  fetchAIStatus,
  fetchSuggestedAIQuestions,
  setAIProviderKey,
} from '../../services/api';
import { copyToClipboard } from '../../utils/clipboard';

interface ArchitectAIModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialQuery?: string;
  focusNodeId?: string;
  onSelectNode?: (nodeId: string) => void;
}

export const ArchitectAIModal: React.FC<ArchitectAIModalProps> = ({
  isOpen,
  onClose,
  initialQuery,
  focusNodeId,
  onSelectNode,
}) => {
  const [query, setQuery] = useState(initialQuery || '');
  const [response, setResponse] = useState<ArchitectAIResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [suggestedQuestions, setSuggestedQuestions] = useState<string[]>([]);
  const [aiStatus, setAiStatus] = useState<AIProviderStatus | null>(null);
  const [selectedProvider, setSelectedProvider] = useState<string>('nvidia');
  const [selectedModel, setSelectedModel] = useState<string>('deepseek-ai/deepseek-v4-flash');
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [showKeyConfig, setShowKeyConfig] = useState<boolean>(false);
  const [isSavingKey, setIsSavingKey] = useState<boolean>(false);
  const [keySavedMessage, setKeySavedMessage] = useState<string>('');

  const handleExecuteQuery = async (
    queryText: string,
    nodeFocus?: string,
    overrideProvider?: string,
    overrideModel?: string
  ) => {
    if (!queryText.trim()) return;
    const providerToUse = overrideProvider ?? selectedProvider;
    const modelToUse = overrideModel ?? selectedModel;
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await fetchArchitectAIQuery(
        queryText.trim(),
        providerToUse || undefined,
        modelToUse || undefined,
        nodeFocus || focusNodeId,
        apiKeyInput.trim() || undefined
      );
      setResponse(res);
    } catch (err: any) {
      console.error('Failed to execute Architect AI query:', err);
      setErrorMsg(err?.response?.data?.detail || err?.message || 'Failed to execute Architect AI query.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;

    const init = async () => {
      let resolvedProvider = selectedProvider;
      let resolvedModel = selectedModel;
      try {
        const res = await fetchAIStatus();
        if (cancelled) return;
        setAiStatus(res);
        if (res.providers?.nvidia?.available) {
          resolvedProvider = 'nvidia';
          resolvedModel = res.providers.nvidia.default_model || 'deepseek-ai/deepseek-v4-flash';
        } else {
          resolvedProvider = res.active_default || 'offline';
          resolvedModel = res.providers?.[resolvedProvider]?.default_model || '';
        }
        setSelectedProvider(resolvedProvider);
        setSelectedModel(resolvedModel);
      } catch (err) {
        if (!cancelled) console.error('Failed to fetch AI status:', err);
      }

      fetchSuggestedAIQuestions()
        .then((res) => {
          if (!cancelled) setSuggestedQuestions(res.questions || []);
        })
        .catch((err) => {
          if (!cancelled) console.error('Failed to fetch suggested questions:', err);
        });

      if (cancelled) return;
      if (initialQuery) {
        setQuery(initialQuery);
        await handleExecuteQuery(initialQuery, focusNodeId, resolvedProvider, resolvedModel);
      } else if (focusNodeId) {
        const defaultQ = `Explain the architecture role and dependencies of ${focusNodeId}`;
        setQuery(defaultQ);
        await handleExecuteQuery(defaultQ, focusNodeId, resolvedProvider, resolvedModel);
      }
    };

    init();
    return () => {
      cancelled = true;
    };
  }, [isOpen, initialQuery, focusNodeId]);

  const handleSaveKey = async () => {
    if (!apiKeyInput.trim()) return;
    setIsSavingKey(true);
    try {
      const targetProvider = selectedProvider && selectedProvider !== 'offline' ? selectedProvider : 'nvidia';
      const res = await setAIProviderKey(targetProvider, apiKeyInput.trim(), selectedModel || undefined);
      setAiStatus(res.active_status);
      setKeySavedMessage('API Key saved & active!');
      setTimeout(() => setKeySavedMessage(''), 3500);
      setShowKeyConfig(false);
    } catch (err: any) {
      console.error('Failed to save API key:', err);
      setKeySavedMessage(err?.response?.data?.detail || 'Failed to save API key.');
      setTimeout(() => setKeySavedMessage(''), 3500);
    } finally {
      setIsSavingKey(false);
    }
  };

  const handleCopyMermaid = async () => {
    if (response?.sequence_diagram) {
      const ok = await copyToClipboard(response.sequence_diagram);
      if (ok) {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-6xl h-[90vh] flex flex-col shadow-2xl overflow-hidden font-sans">
        {/* Top Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/70">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
              <Sparkles className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-slate-100">Architect AI</h2>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/30">
                  Graph-RAG Engine
                </span>
                {response?.is_fallback ? (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-400 border border-slate-700">
                    Deterministic AST Engine
                  </span>
                ) : response?.provider ? (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/30">
                    {response.provider.toUpperCase()} ({response.model})
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-slate-400">
                Grounded cross-file architecture intelligence, verified execution pathways, and live sequence flow.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Provider Selector Dropdown */}
            {aiStatus && (
              <div className="flex items-center gap-1.5 bg-slate-950 px-2.5 py-1.5 rounded-lg border border-slate-800 text-xs font-mono text-slate-300">
                <Cpu className="w-3.5 h-3.5 text-cyan-400" />
                <select
                  value={selectedProvider}
                  onChange={(e) => {
                    const nextProvider = e.target.value;
                    setSelectedProvider(nextProvider);
                    const nextDefault = aiStatus.providers?.[nextProvider]?.default_model || '';
                    setSelectedModel(
                      nextProvider === 'nvidia'
                        ? nextDefault || 'deepseek-ai/deepseek-v4-flash'
                        : nextDefault
                    );
                  }}
                  className="bg-transparent text-xs text-slate-200 focus:outline-none cursor-pointer"
                >
                  <option value="nvidia" className="bg-slate-900 text-emerald-400 font-semibold">
                    ⚡ NVIDIA NIM (DeepSeek V4 Flash) {aiStatus.providers?.nvidia?.available ? '● Ready' : '○ Key Needed'}
                  </option>
                  <option value="offline" className="bg-slate-900 text-slate-200">
                    Deterministic AST Engine (Offline)
                  </option>
                  {aiStatus.providers?.openai?.available && (
                    <option value="openai" className="bg-slate-900 text-slate-200">
                      OpenAI (GPT-4o-mini)
                    </option>
                  )}
                  {aiStatus.providers?.anthropic?.available && (
                    <option value="anthropic" className="bg-slate-900 text-slate-200">
                      Anthropic (Claude 3.5)
                    </option>
                  )}
                  {aiStatus.providers?.gemini?.available && (
                    <option value="gemini" className="bg-slate-900 text-slate-200">
                      Google Gemini (1.5 Flash)
                    </option>
                  )}
                  {aiStatus.providers?.ollama?.available && (
                    <option value="ollama" className="bg-slate-900 text-slate-200">
                      Local Ollama (llama3.2)
                    </option>
                  )}
                </select>
              </div>
            )}

            {/* Model Selector for NVIDIA */}
            {selectedProvider === 'nvidia' && (
              <div className="hidden sm:flex items-center gap-1 bg-slate-950 px-2 py-1.5 rounded-lg border border-emerald-500/30 text-xs font-mono text-emerald-300">
                <select
                  value={selectedModel}
                  onChange={(e) => setSelectedModel(e.target.value)}
                  className="bg-transparent text-xs text-emerald-300 focus:outline-none cursor-pointer"
                >
                  <option value="deepseek-ai/deepseek-v4-flash" className="bg-slate-900 text-slate-200">
                    deepseek-v4-flash
                  </option>
                  <option value="deepseek-ai/deepseek-r1" className="bg-slate-900 text-slate-200">
                    deepseek-r1 (Reasoning)
                  </option>
                  <option value="deepseek-ai/deepseek-v3" className="bg-slate-900 text-slate-200">
                    deepseek-v3
                  </option>
                  <option value="meta/llama-3.3-70b-instruct" className="bg-slate-900 text-slate-200">
                    llama-3.3-70b
                  </option>
                </select>
              </div>
            )}

            {/* NVIDIA API Key Button */}
            {selectedProvider === 'nvidia' && (
              <button
                onClick={() => setShowKeyConfig((prev) => !prev)}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-mono transition ${
                  aiStatus?.providers?.nvidia?.available
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                    : 'bg-amber-500/10 border-amber-500/30 text-amber-300 hover:bg-amber-500/20 animate-pulse'
                }`}
                title="Configure NVIDIA API Key"
              >
                <Key className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">
                  {aiStatus?.providers?.nvidia?.available ? 'Key Active' : 'Enter Key'}
                </span>
              </button>
            )}

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Query Input Section */}
        <div className="p-4 border-b border-slate-800 bg-slate-950/40 space-y-3">
          {/* Key Configuration Drawer */}
          {(showKeyConfig || (selectedProvider === 'nvidia' && !aiStatus?.providers?.nvidia?.available)) && (
            <div className="p-3 bg-slate-950 border border-emerald-500/40 rounded-xl space-y-2 text-xs font-sans animate-in fade-in duration-150 shadow-lg">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-400 font-mono font-semibold">
                  <Key className="w-4 h-4" />
                  <span>NVIDIA NIM API Key Configuration</span>
                </div>
                {keySavedMessage && (
                  <span className="text-xs text-emerald-400 font-mono font-semibold">{keySavedMessage}</span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 font-sans">
                Paste your NVIDIA API key (<code className="text-emerald-300 font-mono">nvapi-...</code>) to connect directly to NVIDIA NIM DeepSeek V4 Flash. Key is saved locally to your <code className="text-slate-300 font-mono">.env</code> file.
              </p>
              <div className="flex items-center gap-2">
                <input
                  type="password"
                  placeholder="nvapi-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  className="flex-1 px-3 py-1.5 bg-slate-900 border border-slate-700 rounded-lg text-xs text-slate-100 font-mono focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleSaveKey}
                  disabled={isSavingKey || !apiKeyInput.trim()}
                  className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white rounded-lg text-xs font-semibold flex items-center gap-1.5 transition font-mono flex-shrink-0"
                >
                  {isSavingKey ? (
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>Save Key</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowKeyConfig(false)}
                  className="px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition text-xs font-mono"
                >
                  Close
                </button>
              </div>
            </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleExecuteQuery(query);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Ask anything about this architecture (e.g., 'How does user login work?', 'Trace API route to database')..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full pl-4 pr-10 py-2.5 bg-slate-900 border border-slate-700/80 rounded-xl text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-cyan-500 font-sans shadow-inner"
              />
            </div>
            <button
              type="submit"
              disabled={loading || !query.trim()}
              className="px-4 py-2.5 bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition shadow-lg shadow-cyan-900/20 flex-shrink-0 font-mono"
            >
              {loading ? (
                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              ) : (
                <Send className="w-3.5 h-3.5" />
              )}
              <span>Analyze</span>
            </button>
          </form>

          {errorMsg && (
            <div className="p-2.5 bg-rose-500/10 border border-rose-500/30 rounded-lg text-rose-300 text-xs font-mono">
              {errorMsg}
            </div>
          )}

          {/* Suggested Question Prompt Pills */}
          {suggestedQuestions.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-[11px] font-sans">
              <span className="text-slate-500 flex items-center gap-1 flex-shrink-0 mr-1 font-mono text-[10px]">
                <HelpCircle className="w-3 h-3 text-cyan-400" />
                Suggestions:
              </span>
              {suggestedQuestions.map((q, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setQuery(q);
                    handleExecuteQuery(q);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-cyan-500/20 hover:text-cyan-300 text-slate-300 border border-slate-700/60 hover:border-cyan-500/40 transition whitespace-nowrap flex-shrink-0"
                >
                  {q}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Main Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {loading ? (
            <div className="h-full flex flex-col items-center justify-center gap-4 py-16">
              <div className="relative">
                <div className="w-12 h-12 border-4 border-cyan-500/20 border-t-cyan-400 rounded-full animate-spin"></div>
                <Sparkles className="w-5 h-5 text-cyan-400 absolute inset-0 m-auto animate-pulse" />
              </div>
              <div className="text-center space-y-1">
                <p className="text-xs font-bold text-slate-200 font-mono">
                  Traversing AST Symbol Tables & Call Hierarchy...
                </p>
                <p className="text-[11px] text-slate-500 font-sans">
                  Extracting grounded cross-file graph context and synthesizing sequence pathways.
                </p>
              </div>
            </div>
          ) : !response ? (
            <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto py-12 space-y-3">
              <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800 text-cyan-400">
                <Workflow className="w-8 h-8" />
              </div>
              <h3 className="text-sm font-bold text-slate-200 font-sans">
                Ask Architect AI About This Repository
              </h3>
              <p className="text-xs text-slate-400 leading-relaxed font-sans">
                Type a question above or click any suggestion to extract deterministic call flows, execution pathways, and architecture diagrams directly from AST syntax trees.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 font-sans">
              {/* Left Column: Narrative, Execution Steps & Observations (7 Cols) */}
              <div className="lg:col-span-7 space-y-6">
                {/* Executive Summary Card */}
                <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                    <span className="text-xs font-bold font-mono text-cyan-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5" />
                      Architectural Explanation
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">
                      100% Grounded in AST
                    </span>
                  </div>
                  <div className="text-xs text-slate-300 leading-relaxed whitespace-pre-wrap font-sans space-y-2">
                    {response.summary}
                  </div>
                </div>

                {/* Step-by-Step Execution Flow Cards */}
                {response.execution_steps.length > 0 && (
                  <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                    <span className="text-xs font-bold font-mono text-slate-200 uppercase tracking-wider block">
                      Step-by-Step Call Pipeline
                    </span>
                    <div className="space-y-2">
                      {response.execution_steps.map((step, idx) => (
                        <div
                          key={idx}
                          className="flex items-start gap-3 p-2.5 rounded-xl bg-slate-900/80 border border-slate-800/80 text-xs text-slate-300"
                        >
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/30 text-[10px] font-mono font-bold flex-shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <span className="leading-relaxed font-sans">{step}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Architectural Observations */}
                {response.architectural_observations.length > 0 && (
                  <div className="p-4 rounded-xl bg-indigo-950/20 border border-indigo-500/30 space-y-2">
                    <span className="text-[11px] font-bold font-mono text-indigo-300 uppercase tracking-wider flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5" />
                      Structural Observations
                    </span>
                    <ul className="text-xs text-slate-300 space-y-1 list-disc pl-4 font-sans">
                      {response.architectural_observations.map((obs, i) => (
                        <li key={i}>{obs}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              {/* Right Column: Live Sequence Flow & Referenced Symbols (5 Cols) */}
              <div className="lg:col-span-5 space-y-6">
                {/* Sequence Flowchart Card */}
                {response.sequence_diagram && (
                  <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-800/80 pb-2">
                      <span className="text-xs font-bold font-mono text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                        <Workflow className="w-3.5 h-3.5 text-cyan-400" />
                        Sequence Diagram
                      </span>
                      <button
                        onClick={handleCopyMermaid}
                        className="flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-[10px] font-mono text-slate-300 transition"
                        title="Copy Mermaid.js Markdown"
                      >
                        {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                        <span>{copied ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>

                    <div className="p-3 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto font-mono text-[11px] text-cyan-300 leading-relaxed whitespace-pre">
                      {response.sequence_diagram}
                    </div>
                  </div>
                )}

                {/* Referenced Files & Symbols */}
                <div className="p-5 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-3">
                  <span className="text-xs font-bold font-mono text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                    <Code2 className="w-3.5 h-3.5 text-purple-400" />
                    Referenced Codebase Entities ({response.referenced_symbols.length})
                  </span>

                  <div className="space-y-1.5 max-h-60 overflow-y-auto font-mono text-xs">
                    {response.referenced_symbols.map((sym, idx) => (
                      <div
                        key={idx}
                        onClick={() => onSelectNode?.(sym.file_path)}
                        className="p-2 rounded-lg bg-slate-900/90 border border-slate-800/90 hover:border-cyan-500/50 hover:bg-slate-800 text-left transition flex items-center justify-between cursor-pointer group"
                      >
                        <div className="truncate pr-2">
                          <div className="font-bold text-slate-200 group-hover:text-cyan-300 truncate">
                            {sym.name}
                          </div>
                          <div className="text-[10px] text-slate-500 truncate">
                            {sym.file_path}:{sym.start_line}
                          </div>
                        </div>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/30 flex-shrink-0">
                          {sym.kind}
                        </span>
                      </div>
                    ))}

                    {response.referenced_symbols.length === 0 && (
                      <div className="text-xs text-slate-500 font-sans italic py-2">
                        Files analyzed: {response.referenced_files.join(', ')}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
