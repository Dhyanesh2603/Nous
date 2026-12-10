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
import { StatusBadge } from '../ui/StatusBadge';

interface MCPConnectModalProps {
  isOpen: boolean;
  onClose: () => void;
  inline?: boolean;
}

const TOOL_PRESETS: Record<string, string> = {
  'nous.search': JSON.stringify({ query: 'lang:python', method: 'rrf', limit: 5 }, null, 2),
  'nous.explain': JSON.stringify({ target: 'AuthService', include_code: true }, null, 2),
  'nous.context': JSON.stringify(
    { task: 'Add OAuth authentication', task_type: 'feature', token_budget: 4000 },
    null,
    2
  ),
  'nous.impact': JSON.stringify({ target: 'decode_token', change_type: 'breaking' }, null, 2),
  'nous.history': JSON.stringify({ query: 'architecture', limit: 5 }, null, 2),
  'nous.remember': JSON.stringify(
    {
      memory_type: 'decision',
      title: 'Keep local-first index',
      content: 'Custom mmap index avoids cloud dependencies.',
    },
    null,
    2
  ),
  'nous.review': JSON.stringify(
    { analysts: ['architecture', 'security'], record_to_memory: false },
    null,
    2
  ),
};

export const MCPConnectModal: React.FC<MCPConnectModalProps> = ({
  isOpen,
  onClose,
  inline = false,
}) => {
  const [tab, setTab] = useState<'connect' | 'playground'>('connect');
  const [configs, setConfigs] = useState<MCPConfigResponse | null>(null);
  const [toolsData, setToolsData] = useState<MCPToolsListResponse | null>(null);
  const [selectedClient, setSelectedClient] = useState<string>('claude_code');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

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
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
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
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setLoadError('Clipboard write failed. Please copy the snippet manually.');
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
      if (reqId === toolReqIdRef.current) setIsRunning(false);
    }
  };

  const activeClientObj = configs?.clients?.[selectedClient];

  return (
    <UltimateModal
      isOpen={isOpen}
      onClose={onClose}
      inline={inline}
      title="MCP AI Agent Integration"
      subtitle="Connect Claude Code, Cursor, VS Code / Copilot, and Gemini CLI directly to Nous over stdio or HTTP"
      badge="MCP JSON-RPC 2.0"
      icon={<Plug className="w-4 h-4" />}
      headerActions={
        <StatusBadge tone="live">
          Protocol {configs?.protocol_version || '2024-11-05'} · HTTP + stdio
        </StatusBadge>
      }
    >
      <div className="max-w-[1400px] mx-auto p-6 space-y-5">
        {/* Mode Switcher */}
        <div
          style={{ borderColor: 'var(--border-subtle)' }}
          className="flex items-center gap-1 border-b"
        >
          {[
            { id: 'connect' as const, label: 'Agent Setup Configs', icon: Terminal },
            {
              id: 'playground' as const,
              label: `Live Tool Playground (${toolsData?.tools.length ?? 7})`,
              icon: Wrench,
            },
          ].map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                style={{
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  borderBottomColor: active ? 'var(--accent-primary)' : 'transparent',
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 -mb-px cursor-pointer"
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {loadError && (
          <div
            style={{
              backgroundColor: 'var(--status-block-bg)',
              borderColor: 'var(--status-block)',
              color: 'var(--status-block)',
            }}
            className="p-3 rounded-md border text-xs"
          >
            {loadError}
          </div>
        )}

        {tab === 'connect' ? (
          /* Asymmetrical 4 / 8 Split: Client Rail Left + Active Config Stage Right */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 space-y-2">
              <div
                style={{ color: 'var(--text-muted)' }}
                className="px-1 text-[10px] font-mono uppercase tracking-wider"
              >
                Supported Clients
              </div>
              {configs &&
                Object.entries(configs.clients).map(([key, client]) => {
                  const active = selectedClient === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSelectedClient(key)}
                      style={{
                        backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-surface)',
                        borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                      }}
                      className="w-full p-3.5 rounded-lg border text-left transition-colors cursor-pointer"
                    >
                      <div className="text-xs font-semibold">{client.label}</div>
                      <div
                        style={{ color: 'var(--text-muted)' }}
                        className="text-[11px] font-mono truncate mt-0.5"
                      >
                        {client.file_hint}
                      </div>
                    </button>
                  );
                })}
            </div>

            <div className="lg:col-span-8 space-y-4">
              {activeClientObj && (
                <>
                  {activeClientObj.cli_command && (
                    <div
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                      className="p-4 rounded-lg border space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold">One-Line CLI Registration</span>
                        <button
                          type="button"
                          onClick={() => handleCopy(activeClientObj.cli_command!, 'cli')}
                          style={{ color: 'var(--accent-primary)' }}
                          className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
                        >
                          {copiedKey === 'cli' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedKey === 'cli' ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                      <pre
                        style={{
                          backgroundColor: 'var(--bg-inset)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--accent-live)',
                        }}
                        className="text-xs font-mono p-3 rounded-md border overflow-x-auto"
                      >
                        {activeClientObj.cli_command}
                      </pre>
                    </div>
                  )}

                  <div
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                    className="p-4 rounded-lg border space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs font-semibold">{activeClientObj.label} Config</span>
                        <span
                          style={{ color: 'var(--text-muted)' }}
                          className="ml-2 text-[11px] font-mono"
                        >
                          {activeClientObj.file_hint}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy(JSON.stringify(activeClientObj.config, null, 2), 'json')
                        }
                        style={{
                          backgroundColor: 'var(--bg-inset)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-primary)',
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-xs font-medium cursor-pointer shrink-0"
                      >
                        {copiedKey === 'json' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedKey === 'json' ? 'Copied JSON' : 'Copy JSON'}
                      </button>
                    </div>
                    <pre
                      style={{
                        backgroundColor: 'var(--bg-inset)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                      className="text-xs font-mono p-3.5 rounded-md border overflow-x-auto"
                    >
                      {JSON.stringify(activeClientObj.config, null, 2)}
                    </pre>
                  </div>
                </>
              )}

              {toolsData && (
                <div
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                  className="rounded-lg border overflow-hidden"
                >
                  <div
                    style={{ borderColor: 'var(--border-subtle)' }}
                    className="px-4 py-2.5 border-b text-[11px] font-mono uppercase tracking-wider"
                  >
                    Exposed Tools ({toolsData.tools.length})
                  </div>
                  <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {toolsData.tools.map((t) => (
                      <div
                        key={t.name}
                        style={{ borderColor: 'var(--border-subtle)' }}
                        className="px-4 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <code
                            style={{ color: 'var(--accent-primary)' }}
                            className="text-xs font-semibold"
                          >
                            {t.name}()
                          </code>
                          <p
                            style={{ color: 'var(--text-secondary)' }}
                            className="text-[11px] truncate mt-0.5"
                          >
                            {t.description}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            handleSelectTool(t.name);
                            setTab('playground');
                          }}
                          style={{
                            backgroundColor: 'var(--bg-inset)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                          className="px-2.5 py-1 rounded border text-[11px] font-medium shrink-0 cursor-pointer"
                        >
                          Try
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        ) : (
          /* Asymmetrical 4 / 8 Playground Split */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 space-y-1.5">
              {(
                toolsData?.tools ||
                Object.keys(TOOL_PRESETS).map((name) => ({ name, description: '' }))
              ).map((t) => {
                const active = selectedTool === t.name;
                return (
                  <button
                    key={t.name}
                    type="button"
                    onClick={() => handleSelectTool(t.name)}
                    style={{
                      backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-surface)',
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      color: active ? 'var(--accent-primary)' : 'var(--text-primary)',
                    }}
                    className="w-full text-left p-3 rounded-lg border transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-mono font-semibold">{t.name}</div>
                    {t.description && (
                      <div
                        style={{ color: 'var(--text-secondary)' }}
                        className="text-[11px] line-clamp-1 mt-0.5"
                      >
                        {t.description}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="lg:col-span-8 space-y-3">
              <div className="flex items-center justify-between">
                <span
                  style={{ color: 'var(--accent-primary)' }}
                  className="text-xs font-mono font-semibold"
                >
                  tools/call → {selectedTool}
                </span>
                <button
                  type="button"
                  onClick={handleRunTool}
                  disabled={isRunning}
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--text-inverse)',
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5" />}
                  Execute Tool
                </button>
              </div>
              <textarea
                rows={6}
                value={argsJson}
                onChange={(e) => setArgsJson(e.target.value)}
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
                className="w-full rounded-lg border p-3 text-xs font-mono focus:outline-none focus:border-[var(--accent-primary)]"
              />
              {error && (
                <div
                  style={{
                    backgroundColor: 'var(--status-block-bg)',
                    borderColor: 'var(--status-block)',
                    color: 'var(--status-block)',
                  }}
                  className="p-3 rounded-md border text-xs"
                >
                  {error}
                </div>
              )}
              {toolOutput && (
                <pre
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  className="text-[11px] font-mono border rounded-lg p-4 overflow-x-auto max-h-80 whitespace-pre-wrap"
                >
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
