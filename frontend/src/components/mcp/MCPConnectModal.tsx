import React, { useEffect, useRef, useState } from 'react';
import {
  Plug,
  Copy,
  Check,
  Play,
  Loader2,
  Terminal,
  Wrench,
} from 'lucide-react';
import type { MCPConfigResponse, MCPToolsListResponse } from '../../types';
import { callMCPTool, fetchMCPConfigs, fetchMCPTools } from '../../services/api';
import { UltimateModal } from '../common/UltimateModal';

interface MCPConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TOOL_PRESETS: Record<string, string> = {
  'nous.search': JSON.stringify({ query: 'lang:python', method: 'rrf', limit: 5 }, null, 2),
  'nous.explain': JSON.stringify({ target: 'AuthService', include_code: true }, null, 2),
  'nous.context': JSON.stringify({ task: 'Add OAuth authentication', task_type: 'feature', token_budget: 4000 }, null, 2),
  'nous.impact': JSON.stringify({ target: 'decode_token', change_type: 'breaking' }, null, 2),
  'nous.history': JSON.stringify({ query: 'architecture', limit: 5 }, null, 2),
  'nous.remember': JSON.stringify({ memory_type: 'decision', title: 'Keep local-first index', content: 'Custom mmap index avoids cloud dependencies.' }, null, 2),
  'nous.review': JSON.stringify({ analysts: ['architecture', 'security'], record_to_memory: false }, null, 2),
};

export const MCPConnectModal: React.FC<MCPConnectModalProps> = ({ isOpen, onClose }) => {
  const [tab, setTab] = useState<'connect' | 'playground'>('connect');
  const [configs, setConfigs] = useState<MCPConfigResponse | null>(null);
  const [toolsData, setToolsData] = useState<MCPToolsListResponse | null>(null);
  const [selectedClient, setSelectedClient] = useState<string>('claude_code');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Playground state
  const [selectedTool, setSelectedTool] = useState<string>('nous.search');
  const [argsJson, setArgsJson] = useState<string>(TOOL_PRESETS['nous.search']);
  const [toolOutput, setToolOutput] = useState<string | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const toolReqIdRef = useRef(0);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setLoadError(null);
    Promise.all([fetchMCPConfigs(), fetchMCPTools()])
      .then(([cfg, tools]) => {
        if (cancelled) return;
        setConfigs(cfg);
        setToolsData(tools);
      })
      .catch((err: any) => {
        if (cancelled) return;
        setLoadError(err?.response?.data?.detail || 'Failed to load MCP server configuration.');
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  const handleCopy = async (text: string, key: string) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedKey(key);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setLoadError('Clipboard write failed. Please select and copy the snippet manually.');
    }
  };

  const handleSelectTool = (name: string) => {
    toolReqIdRef.current += 1;
    setSelectedTool(name);
    setArgsJson(TOOL_PRESETS[name] || '{}');
    setToolOutput(null);
    setError(null);
    setIsRunning(false);
  };

  const handleRunTool = async () => {
    const reqId = ++toolReqIdRef.current;
    setIsRunning(true);
    setError(null);
    try {
      const parsed = JSON.parse(argsJson || '{}');
      const res = await callMCPTool(selectedTool, parsed);
      if (reqId !== toolReqIdRef.current) return;
      const text = res.content?.[0]?.text || JSON.stringify(res, null, 2);
      setToolOutput(text);
    } catch (err: any) {
      if (reqId !== toolReqIdRef.current) return;
      setError(err?.response?.data?.detail || err?.message || 'Failed to invoke MCP tool.');
    } finally {
      if (reqId === toolReqIdRef.current) {
        setIsRunning(false);
      }
    }
  };

  const activeClientObj = configs?.clients?.[selectedClient];

  return (
    <UltimateModal
      isOpen={isOpen}
      onClose={onClose}
      title="MCP AI Agent Integration"
      subtitle="Connect Claude Code, Cursor, VS Code / Copilot, and Gemini CLI directly to Nous"
      badge="Phase 10 · MCP JSON-RPC 2.0"
      icon={<Plug className="w-5 h-5 text-violet-400" />}
    >
      <div className="p-6 space-y-5">
        {/* Tabs + Server Telemetry */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('connect')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                tab === 'connect' ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" /> Agent Setup Configs
            </button>
            <button
              type="button"
              onClick={() => setTab('playground')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                tab === 'playground' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" /> Live MCP Tool Playground ({toolsData?.tools.length ?? 7})
            </button>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
            <span className="inline-block w-2 h-2 rounded-full bg-emerald-400" />
            Protocol {configs?.protocol_version || '2024-11-05'} · HTTP + stdio
          </div>
        </div>

        {loadError && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-300 text-xs">
            {loadError}
          </div>
        )}

        {tab === 'connect' ? (
          <div className="space-y-4">
            {/* Client Selector */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {configs &&
                Object.entries(configs.clients).map(([key, client]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedClient(key)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      selectedClient === key
                        ? 'bg-violet-500/15 border-violet-500/50 text-violet-200'
                        : 'bg-slate-900/75 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <div className="text-xs font-bold">{client.label}</div>
                    <div className="text-[10px] font-mono opacity-75 truncate mt-0.5">{client.file_hint}</div>
                  </button>
                ))}
            </div>

            {activeClientObj && (
              <div className="space-y-3">
                {activeClientObj.cli_command && (
                  <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-300">One-Line CLI Registration</span>
                      <button
                        type="button"
                        onClick={() => handleCopy(activeClientObj.cli_command!, 'cli')}
                        className="flex items-center gap-1 text-xs text-cyan-300 hover:text-cyan-200 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedKey === 'cli' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedKey === 'cli' ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="text-xs font-mono text-emerald-300 bg-slate-950 p-3 rounded-lg border border-slate-800 overflow-x-auto">
                      {activeClientObj.cli_command}
                    </pre>
                  </div>
                )}

                <div className="p-4 rounded-xl bg-slate-900/80 border border-slate-800 space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <span className="text-xs font-semibold text-slate-200">
                        {activeClientObj.label} Config
                      </span>
                      <span className="ml-2 text-[11px] font-mono text-slate-500">
                        {activeClientObj.file_hint}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(JSON.stringify(activeClientObj.config, null, 2), 'json')}
                      className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 text-xs text-cyan-300 hover:bg-slate-700 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {copiedKey === 'json' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedKey === 'json' ? 'Copied JSON' : 'Copy JSON'}
                    </button>
                  </div>
                  <pre className="text-xs font-mono text-slate-200 bg-slate-950 p-3.5 rounded-lg border border-slate-800 overflow-x-auto">
                    {JSON.stringify(activeClientObj.config, null, 2)}
                  </pre>
                </div>
              </div>
            )}

            {/* Exposed Tool Catalog */}
            {toolsData && (
              <div className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Exposed Nous Ultimate Tools ({toolsData.tools.length})
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {toolsData.tools.map((t) => (
                    <div
                      key={t.name}
                      className="p-3 rounded-xl bg-slate-900/60 border border-slate-800 flex items-start justify-between gap-2"
                    >
                      <div>
                        <code className="text-xs font-bold text-cyan-300">{t.name}()</code>
                        <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{t.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          handleSelectTool(t.name);
                          setTab('playground');
                        }}
                        className="px-2 py-1 rounded text-[10px] font-semibold bg-slate-800 text-slate-300 hover:text-cyan-300 shrink-0 cursor-pointer"
                      >
                        Try
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-4 space-y-1.5">
              {(toolsData?.tools || Object.keys(TOOL_PRESETS).map((name) => ({ name, description: '' }))).map((t) => (
                <button
                  key={t.name}
                  type="button"
                  onClick={() => handleSelectTool(t.name)}
                  className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                    selectedTool === t.name
                      ? 'bg-cyan-500/15 border-cyan-500/45 text-cyan-200'
                      : 'bg-slate-900/60 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="text-xs font-mono font-bold">{t.name}</div>
                  {t.description && <div className="text-[10px] opacity-75 line-clamp-2 mt-0.5">{t.description}</div>}
                </button>
              ))}
            </div>

            <div className="lg:col-span-8 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-cyan-300">
                  tools/call → {selectedTool}
                </span>
                <button
                  type="button"
                  onClick={handleRunTool}
                  disabled={isRunning}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 cursor-pointer"
                >
                  {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  Execute Tool
                </button>
              </div>
              <textarea
                rows={5}
                value={argsJson}
                onChange={(e) => setArgsJson(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs font-mono text-slate-100 focus:outline-none focus:border-cyan-500"
              />
              {error && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/40 text-rose-300 text-xs">
                  {error}
                </div>
              )}
              {toolOutput && (
                <pre className="text-[11px] font-mono text-emerald-200 bg-slate-950 border border-slate-800 rounded-xl p-4 overflow-x-auto max-h-72 whitespace-pre-wrap">
                  {toolOutput}
                </pre>
              )}
            </div>
          </div>
        )}
      </div>
    </UltimateModal>
  );
};
