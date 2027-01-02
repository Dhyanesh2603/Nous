import React, { useState, useRef } from 'react';
import {
  Globe,
  HardDrive,
  Upload,
  GitBranch,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Play,
  FolderOpen,
  Sun,
  Moon,
} from 'lucide-react';
import type { SampleItem } from '../../types';
import type { NousTheme } from '../../hooks/useTheme';
import {
  ingestRepository,
  ingestGitRepository,
  uploadFileForIngest,
  uploadZipForIngest,
  ingestSample,
} from '../../services/api';

interface LandingIngestPortalProps {
  onIngestSuccess: () => void;
  samples: SampleItem[];
  currentLoadedPath?: string | null;
  onResumeSession?: () => void;
  theme?: NousTheme;
  onToggleTheme?: () => void;
}

const NousMark: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 32 32"
    fill="none"
    aria-hidden="true"
    className="shrink-0"
  >
    <rect
      x="1"
      y="1"
      width="30"
      height="30"
      rx="8"
      fill="var(--bg-surface)"
      stroke="var(--border-default)"
      strokeWidth="1.5"
    />
    <path
      d="M9.5 22V10L22.5 22V10"
      stroke="var(--text-primary)"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="9.5" cy="10" r="2.75" fill="var(--sig-graph)" />
    <circle cx="22.5" cy="10" r="2.75" fill="var(--sig-ai)" />
    <circle cx="9.5" cy="22" r="2.75" fill="var(--sig-memory)" />
    <circle cx="22.5" cy="22" r="2.75" fill="var(--sig-context)" />
  </svg>
);

const ArchitectureSchematic: React.FC = () => (
  <div
    style={{
      backgroundColor: 'var(--bg-surface)',
      borderColor: 'var(--border-default)',
    }}
    className="rounded-xl border p-5 space-y-4"
  >
    <div className="flex items-center justify-between">
      <h2 className="text-sm font-semibold tracking-tight">Intelligence pipeline</h2>
      <span style={{ color: 'var(--text-muted)' }} className="text-xs font-mono">
        10+ languages · local-first
      </span>
    </div>

    <svg
      viewBox="0 0 444 216"
      className="w-full h-auto block"
      role="img"
      aria-label="Nous architecture pipeline connecting source AST parsing to Knowledge Graph, Context Compiler, Memory Vault, Autonomous Analysts, Security SAST, and MCP Server"
    >
      {/* Connection Rails */}
      <g stroke="var(--border-default)" strokeWidth="1.4" fill="none">
        <path d="M 104 108 H 146" />
        <path d="M 146 36 V 180" />
        <path d="M 146 36 H 170" />
        <path d="M 146 108 H 170" />
        <path d="M 146 180 H 170" />
        <path d="M 308 36 H 330 V 72 H 348" />
        <path d="M 308 108 H 348" />
        <path d="M 308 180 H 330 V 144 H 348" />
      </g>

      {/* Node: Source AST */}
      <g transform="translate(8, 78)">
        <rect
          width="96"
          height="60"
          rx="8"
          fill="var(--bg-inset)"
          stroke="var(--border-default)"
          strokeWidth="1.2"
        />
        <rect x="0" y="10" width="3.5" height="40" rx="1.75" fill="var(--text-primary)" />
        <text x="14" y="27" fill="var(--text-primary)" fontSize="11.5" fontWeight="600" fontFamily="var(--font-sans)">
          Source AST
        </text>
        <text x="14" y="44" fill="var(--text-muted)" fontSize="10" fontFamily="var(--font-mono)">
          Tree-sitter
        </text>
      </g>

      {/* Middle Tier: 3 Core Engines */}
      <g transform="translate(170, 12)">
        <rect width="138" height="48" rx="8" fill="var(--sig-graph-soft)" stroke="var(--sig-graph)" strokeWidth="1.2" />
        <circle cx="14" cy="24" r="4" fill="var(--sig-graph)" />
        <text x="26" y="22" fill="var(--text-primary)" fontSize="11" fontWeight="600" fontFamily="var(--font-sans)">
          Knowledge Graph
        </text>
        <text x="26" y="36" fill="var(--text-secondary)" fontSize="9.5" fontFamily="var(--font-mono)">
          Calls &amp; deps
        </text>
      </g>

      <g transform="translate(170, 84)">
        <rect width="138" height="48" rx="8" fill="var(--sig-context-soft)" stroke="var(--sig-context)" strokeWidth="1.2" />
        <circle cx="14" cy="24" r="4" fill="var(--sig-context)" />
        <text x="26" y="22" fill="var(--text-primary)" fontSize="11" fontWeight="600" fontFamily="var(--font-sans)">
          Hybrid Index
        </text>
        <text x="26" y="36" fill="var(--text-secondary)" fontSize="9.5" fontFamily="var(--font-mono)">
          BM25 + HNSW
        </text>
      </g>

      <g transform="translate(170, 156)">
        <rect width="138" height="48" rx="8" fill="var(--sig-memory-soft)" stroke="var(--sig-memory)" strokeWidth="1.2" />
        <circle cx="14" cy="24" r="4" fill="var(--sig-memory)" />
        <text x="26" y="22" fill="var(--text-primary)" fontSize="11" fontWeight="600" fontFamily="var(--font-sans)">
          Memory Vault
        </text>
        <text x="26" y="36" fill="var(--text-secondary)" fontSize="9.5" fontFamily="var(--font-mono)">
          ADRs &amp; history
        </text>
      </g>

      {/* Right Tier: Intelligence Outputs */}
      <g transform="translate(348, 48)">
        <rect width="88" height="44" rx="8" fill="var(--sig-ai-soft)" stroke="var(--sig-ai)" strokeWidth="1.2" />
        <text x="12" y="20" fill="var(--text-primary)" fontSize="10.5" fontWeight="600" fontFamily="var(--font-sans)">
          5 Analysts
        </text>
        <text x="12" y="34" fill="var(--sig-ai)" fontSize="9.5" fontFamily="var(--font-mono)">
          Audit A-F
        </text>
      </g>

      <g transform="translate(348, 100)">
        <rect width="88" height="44" rx="8" fill="var(--sig-security-soft)" stroke="var(--sig-security)" strokeWidth="1.2" />
        <text x="12" y="20" fill="var(--text-primary)" fontSize="10.5" fontWeight="600" fontFamily="var(--font-sans)">
          SAST &amp; Risk
        </text>
        <text x="12" y="34" fill="var(--sig-security)" fontSize="9.5" fontFamily="var(--font-mono)">
          Ripple sim
        </text>
      </g>

      <g transform="translate(348, 152)">
        <rect width="88" height="44" rx="8" fill="var(--sig-data-soft)" stroke="var(--sig-data)" strokeWidth="1.2" />
        <text x="12" y="20" fill="var(--text-primary)" fontSize="10.5" fontWeight="600" fontFamily="var(--font-sans)">
          MCP Server
        </text>
        <text x="12" y="34" fill="var(--sig-data)" fontSize="9.5" fontFamily="var(--font-mono)">
          7 AI tools
        </text>
      </g>
    </svg>

    {/* Clean hairline capability ledger (no nested cards, no 01/02 numbering) */}
    <ul style={{ borderColor: 'var(--border-subtle)' }} className="divide-y pt-1">
      {[
        {
          color: 'var(--sig-graph)',
          title: 'Interactive dependency & call topology',
          body: 'Trace blast radius, cycles, clean-architecture drift, and ripple cascades across every file.',
        },
        {
          color: 'var(--sig-context)',
          title: 'Token-budgeted AI context compiler',
          body: 'Distill large repositories into minimal, cited context packages for Claude Code, Cursor, and Copilot.',
        },
        {
          color: 'var(--sig-memory)',
          title: 'Persistent repository memory & 5 analysts',
          body: 'Mine architectural decisions, security sinks, dead code, and test gaps automatically.',
        },
      ].map((item) => (
        <li
          key={item.title}
          style={{ borderColor: 'var(--border-subtle)' }}
          className="py-3 first:pt-1 last:pb-0 flex items-start gap-3"
        >
          <span
            style={{ backgroundColor: item.color }}
            className="w-1 h-9 rounded-full shrink-0 mt-0.5"
          />
          <div className="space-y-0.5 min-w-0">
            <div className="text-[13px] font-semibold leading-snug">{item.title}</div>
            <p style={{ color: 'var(--text-secondary)' }} className="text-[13px] leading-relaxed">
              {item.body}
            </p>
          </div>
        </li>
      ))}
    </ul>
  </div>
);

export const LandingIngestPortal: React.FC<LandingIngestPortalProps> = ({
  onIngestSuccess,
  samples,
  currentLoadedPath,
  onResumeSession,
  theme = 'dark',
  onToggleTheme,
}) => {
  const [selectedMode, setSelectedMode] = useState<'git' | 'local' | 'upload'>('git');
  const [gitUrl, setGitUrl] = useState('');
  const [gitBranch, setGitBranch] = useState('');
  const [localPath, setLocalPath] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState<number>(0);

  const handleScanGit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gitUrl.trim()) return;
    setIsScanning(true);
    setErrorMsg(null);
    setActivePhase(1);
    setStatusMessage(`Cloning ${gitUrl.trim()}...`);
    const phaseTimer = window.setTimeout(() => {
      setActivePhase(2);
      setStatusMessage('Parsing ASTs, call graphs, and building inverted index...');
    }, 1500);
    try {
      await ingestGitRepository(gitUrl.trim(), gitBranch.trim() || undefined);
      window.clearTimeout(phaseTimer);
      setActivePhase(3);
      setStatusMessage('Index ready. Opening workbench...');
      onIngestSuccess();
    } catch (err: any) {
      window.clearTimeout(phaseTimer);
      setErrorMsg(
        err?.response?.data?.detail ||
          err?.message ||
          `Failed to clone repository from '${gitUrl}'.`
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleScanLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!localPath.trim()) return;
    setIsScanning(true);
    setErrorMsg(null);
    setActivePhase(1);
    setStatusMessage(`Scanning ${localPath.trim()}...`);
    try {
      setActivePhase(2);
      await ingestRepository(localPath.trim());
      setActivePhase(3);
      setStatusMessage('Index ready. Opening workbench...');
      onIngestSuccess();
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.detail ||
          err?.message ||
          `Could not ingest path '${localPath}'.`
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleScanUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;
    setIsScanning(true);
    setErrorMsg(null);
    setActivePhase(1);
    setStatusMessage(`Uploading ${selectedFile.name}...`);
    try {
      setActivePhase(2);
      if (selectedFile.name.toLowerCase().endsWith('.zip')) {
        await uploadZipForIngest(selectedFile);
      } else {
        await uploadFileForIngest(selectedFile);
      }
      setActivePhase(3);
      setStatusMessage('Index ready. Opening workbench...');
      onIngestSuccess();
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.detail ||
          err?.message ||
          `Upload failed for '${selectedFile.name}'.`
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleLoadSample = async (sampleId: string) => {
    setIsScanning(true);
    setErrorMsg(null);
    setActivePhase(2);
    setStatusMessage(`Loading sample '${sampleId}'...`);
    try {
      await ingestSample(sampleId);
      setActivePhase(3);
      onIngestSuccess();
    } catch (err: any) {
      setErrorMsg(
        err?.response?.data?.detail || err?.message || 'Failed to load sample repository.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const phases = ['Clone / Read', 'Parse ASTs', 'Index & Graph'];
  const loadedRepoName = currentLoadedPath
    ? currentLoadedPath.split(/[/\\]/).filter(Boolean).pop()
    : null;

  const modes = [
    { id: 'git' as const, label: 'GitHub Repo', color: 'var(--sig-graph)', icon: Globe },
    { id: 'local' as const, label: 'Local Path', color: 'var(--sig-memory)', icon: HardDrive },
    { id: 'upload' as const, label: 'Upload Archive', color: 'var(--sig-context)', icon: Upload },
  ];

  return (
    <div className="h-[100dvh] w-screen overflow-y-auto nous-dot-grid">
      <div className="max-w-[1260px] mx-auto px-5 sm:px-8 py-6 sm:py-10 space-y-8 sm:space-y-10">
        {/* Clean Borderless Top Masthead */}
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <NousMark size={34} />
            <div className="flex items-baseline gap-2.5">
              <span className="text-lg font-bold tracking-tight">Nous</span>
              <span style={{ color: 'var(--text-muted)' }} className="hidden sm:inline text-[13px]">
                Software Intelligence Platform
              </span>
            </div>
          </div>

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
              className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg border text-[13px] font-medium hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-4 h-4" style={{ color: 'var(--sig-context)' }} />
              ) : (
                <Moon className="w-4 h-4" style={{ color: 'var(--sig-ai)' }} />
              )}
              <span>{theme === 'dark' ? 'Light mode' : 'Dark mode'}</span>
            </button>
          )}
        </header>

        {/* Asymmetrical 7 / 5 Architectural Stage */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
          {/* Left 7 Cols: Bold Display Headline + Connected Segmented Ingest Workbench */}
          <div className="lg:col-span-7 space-y-7">
            <div className="space-y-3">
              <h1
                style={{ color: 'var(--text-primary)' }}
                className="text-3xl sm:text-5xl font-bold tracking-[-0.03em] leading-[1.06]"
              >
                Map any codebase into living software intelligence.
              </h1>
              <p
                style={{ color: 'var(--text-secondary)' }}
                className="text-[15px] max-w-[56ch] leading-relaxed"
              >
                Clone a GitHub repository, scan a local directory, or drop a source archive to build a full dependency graph, hybrid search index, and AI context workbench.
              </p>
            </div>

            {/* Unified Architectural Command Surface (No card soup) */}
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
              }}
              className="rounded-xl border overflow-hidden"
            >
              {/* Connected Segmented Mode Tabs */}
              <div
                role="tablist"
                aria-label="Repository import method"
                style={{
                  backgroundColor: 'var(--bg-shell)',
                  borderColor: 'var(--border-subtle)',
                }}
                className="grid grid-cols-3 border-b"
              >
                {modes.map((m) => {
                  const Icon = m.icon;
                  const active = selectedMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => {
                        setSelectedMode(m.id);
                        setErrorMsg(null);
                      }}
                      style={{
                        backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                        borderBottomColor: active ? m.color : 'transparent',
                      }}
                      className="min-h-[48px] px-3 sm:px-4 py-3 border-b-2 flex items-center justify-center gap-2 text-[13px] font-semibold transition-colors cursor-pointer hover:text-[var(--text-primary)]"
                    >
                      <Icon className="w-4 h-4 shrink-0" style={{ color: m.color }} />
                      <span className="truncate">{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Mode Form */}
              <div className="p-5 sm:p-6 space-y-5">
                {selectedMode === 'git' && (
                  <form onSubmit={handleScanGit} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="block text-[13px] font-semibold" htmlFor="git-url-input">
                        GitHub or GitLab repository URL
                      </label>
                      <input
                        id="git-url-input"
                        type="text"
                        value={gitUrl}
                        onChange={(e) => setGitUrl(e.target.value)}
                        placeholder="https://github.com/owner/repository"
                        style={{
                          backgroundColor: 'var(--bg-inset)',
                          borderColor: 'var(--border-default)',
                          color: 'var(--text-primary)',
                        }}
                        className="w-full px-3.5 py-2.5 rounded-lg border text-base sm:text-sm font-mono focus:border-[var(--sig-graph)]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-6 space-y-1.5">
                        <label className="block text-[13px] font-medium" htmlFor="git-branch-input">
                          Branch <span style={{ color: 'var(--text-muted)' }}>(optional)</span>
                        </label>
                        <div className="relative">
                          <GitBranch
                            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
                            style={{ color: 'var(--text-muted)' }}
                          />
                          <input
                            id="git-branch-input"
                            type="text"
                            value={gitBranch}
                            onChange={(e) => setGitBranch(e.target.value)}
                            placeholder="main"
                            style={{
                              backgroundColor: 'var(--bg-inset)',
                              borderColor: 'var(--border-default)',
                              color: 'var(--text-primary)',
                            }}
                            className="w-full pl-9 pr-3 py-2.5 rounded-lg border text-base sm:text-sm font-mono focus:border-[var(--sig-graph)]"
                          />
                        </div>
                      </div>
                      <div className="sm:col-span-6">
                        <button
                          type="submit"
                          disabled={isScanning || !gitUrl.trim()}
                          style={{
                            backgroundColor: 'var(--cta-bg)',
                            color: 'var(--cta-text)',
                          }}
                          className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-[13px] font-semibold disabled:opacity-55 hover:brightness-110 transition-colors cursor-pointer"
                        >
                          <span>{isScanning ? 'Cloning & Indexing...' : 'Clone & Analyze'}</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {selectedMode === 'local' && (
                  <form onSubmit={handleScanLocal} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="block text-[13px] font-semibold" htmlFor="local-path-input">
                        Local folder or source file path
                      </label>
                      <div className="relative">
                        <FolderOpen
                          className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
                          style={{ color: 'var(--sig-memory)' }}
                        />
                        <input
                          id="local-path-input"
                          type="text"
                          value={localPath}
                          onChange={(e) => setLocalPath(e.target.value)}
                          placeholder="D:\Projects\my-service  or  /Users/dev/repo"
                          style={{
                            backgroundColor: 'var(--bg-inset)',
                            borderColor: 'var(--border-default)',
                            color: 'var(--text-primary)',
                          }}
                          className="w-full pl-10 pr-3 py-2.5 rounded-lg border text-base sm:text-sm font-mono focus:border-[var(--sig-memory)]"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={isScanning || !localPath.trim()}
                        style={{
                          backgroundColor: 'var(--cta-bg)',
                          color: 'var(--cta-text)',
                        }}
                        className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-[13px] font-semibold disabled:opacity-55 hover:brightness-110 transition-colors cursor-pointer"
                      >
                        <span>{isScanning ? 'Scanning...' : 'Analyze Path'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                )}

                {selectedMode === 'upload' && (
                  <form onSubmit={handleScanUpload} className="space-y-4">
                    <div
                      onDragOver={(e) => {
                        e.preventDefault();
                        setIsDragOver(true);
                      }}
                      onDragLeave={() => setIsDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setIsDragOver(false);
                        const file = e.dataTransfer.files?.[0];
                        if (file) setSelectedFile(file);
                      }}
                      onClick={() => fileInputRef.current?.click()}
                      style={{
                        backgroundColor: 'var(--bg-inset)',
                        borderColor: isDragOver ? 'var(--sig-context)' : 'var(--border-default)',
                      }}
                      className="p-6 rounded-lg border border-dashed text-left cursor-pointer transition-colors flex items-center gap-4"
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                      />
                      <div
                        style={{
                          backgroundColor: 'var(--sig-context-soft)',
                          color: 'var(--sig-context)',
                        }}
                        className="w-11 h-11 rounded-lg flex items-center justify-center shrink-0"
                      >
                        <Upload className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">
                          {selectedFile ? selectedFile.name : 'Click or drop a .zip archive or source file'}
                        </p>
                        <p style={{ color: 'var(--text-secondary)' }} className="text-[13px] mt-0.5">
                          Python, TypeScript, JS, Go, Rust, Java, C/C++, C#, PHP, Ruby
                        </p>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={isScanning || !selectedFile}
                        style={{
                          backgroundColor: 'var(--cta-bg)',
                          color: 'var(--cta-text)',
                        }}
                        className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-[13px] font-semibold disabled:opacity-55 hover:brightness-110 transition-colors cursor-pointer"
                      >
                        <span>{isScanning ? 'Uploading...' : 'Upload & Analyze'}</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                )}

                {isScanning && (
                  <div
                    style={{
                      backgroundColor: 'var(--bg-inset)',
                      borderColor: 'var(--border-subtle)',
                    }}
                    className="p-3.5 rounded-lg border space-y-2.5"
                  >
                    <div className="flex items-center justify-between text-[13px] font-mono">
                      <span>{statusMessage || 'Indexing repository...'}</span>
                      <span style={{ color: 'var(--sig-graph)' }}>Step {activePhase}/3</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {phases.map((label, idx) => {
                        const done = activePhase > idx + 1;
                        const current = activePhase === idx + 1;
                        return (
                          <div
                            key={label}
                            style={{
                              borderColor:
                                done
                                  ? 'var(--sig-memory)'
                                  : current
                                  ? 'var(--sig-graph)'
                                  : 'var(--border-subtle)',
                              color: done || current ? 'var(--text-primary)' : 'var(--text-muted)',
                            }}
                            className="flex-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-mono"
                          >
                            <CheckCircle2
                              className="w-3.5 h-3.5 shrink-0"
                              style={{
                                color: done
                                  ? 'var(--sig-memory)'
                                  : current
                                  ? 'var(--sig-graph)'
                                  : 'var(--text-muted)',
                              }}
                            />
                            <span className="truncate">{label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {errorMsg && (
                  <div
                    style={{
                      backgroundColor: 'var(--status-block-bg)',
                      borderColor: 'var(--status-block)',
                      color: 'var(--status-block)',
                    }}
                    className="p-3.5 rounded-lg border flex items-start gap-2.5 text-[13px]"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{errorMsg}</span>
                  </div>
                )}

                {samples.length > 0 && (
                  <div
                    style={{ borderColor: 'var(--border-subtle)' }}
                    className="pt-4 border-t flex flex-wrap items-center justify-between gap-2.5"
                  >
                    <span style={{ color: 'var(--text-secondary)' }} className="text-[13px]">
                      Try a sample repository
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {samples.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          disabled={isScanning}
                          onClick={() => handleLoadSample(s.id)}
                          style={{
                            backgroundColor: 'var(--bg-inset)',
                            borderColor: 'var(--border-default)',
                            color: 'var(--text-primary)',
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-mono hover:border-[var(--sig-memory)] transition-colors cursor-pointer"
                        >
                          <Play className="w-3 h-3" style={{ color: 'var(--sig-memory)' }} />
                          {s.name}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right 5 Cols: Active Session Resume + Bespoke Pipeline Schematic */}
          <div className="lg:col-span-5 space-y-5">
            {currentLoadedPath && onResumeSession && (
              <div
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-default)',
                  borderLeftColor: 'var(--sig-memory)',
                }}
                className="p-5 rounded-xl border border-l-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold truncate">{loadedRepoName}</span>
                  <span style={{ color: 'var(--sig-memory)' }} className="text-xs font-mono font-semibold shrink-0">
                    Loaded
                  </span>
                </div>
                <div
                  style={{ color: 'var(--text-secondary)' }}
                  className="text-xs font-mono truncate"
                >
                  {currentLoadedPath}
                </div>
                <button
                  type="button"
                  onClick={onResumeSession}
                  style={{
                    backgroundColor: 'var(--sig-memory-soft)',
                    borderColor: 'var(--sig-memory)',
                    color: 'var(--sig-memory)',
                  }}
                  className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 py-2 px-4 rounded-lg border text-[13px] font-semibold cursor-pointer hover:brightness-110 transition-colors"
                >
                  Resume {loadedRepoName} workbench <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

            <ArchitectureSchematic />
          </div>
        </div>
      </div>
    </div>
  );
};
