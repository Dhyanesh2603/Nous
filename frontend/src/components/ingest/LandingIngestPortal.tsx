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
  Layers,
  Plug,
  Cpu,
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
    try {
      setActivePhase(2);
      await ingestGitRepository(gitUrl.trim(), gitBranch.trim() || undefined);
      setActivePhase(3);
      setStatusMessage('Index ready. Opening workbench...');
      setTimeout(() => onIngestSuccess(), 300);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.detail || `Failed to clone repository from '${gitUrl}'.`);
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
      setTimeout(() => onIngestSuccess(), 300);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.detail || `Could not ingest path '${localPath}'.`);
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
      setTimeout(() => onIngestSuccess(), 300);
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.detail || `Upload failed for '${selectedFile.name}'.`);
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
      setErrorMsg(err?.response?.data?.detail || 'Failed to load sample repository.');
    } finally {
      setIsScanning(false);
    }
  };

  const phases = ['Connect', 'Parse ASTs', 'Index & Graph'];

  return (
    <div className="h-screen w-screen overflow-y-auto nous-dot-grid">
      <div className="max-w-[780px] mx-auto px-6 py-12 sm:py-16 space-y-8">
        {/* Top Wordmark + Theme Toggle */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--text-inverse)',
              }}
              className="w-7 h-7 rounded flex items-center justify-center font-mono text-sm font-bold"
            >
              N
            </span>
            <span className="text-base font-semibold tracking-tight">Nous</span>
            <span
              style={{
                color: 'var(--text-muted)',
                borderColor: 'var(--border-subtle)',
              }}
              className="text-[11px] font-mono px-2 py-0.5 rounded border"
            >
              Software Intelligence
            </span>
          </div>

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-xs font-medium hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          )}
        </header>

        {/* Editorial Headline */}
        <div className="space-y-2">
          <h1
            style={{ color: 'var(--text-primary)' }}
            className="text-2xl sm:text-3xl font-semibold tracking-tight"
          >
            Select a codebase to analyze
          </h1>
          <p style={{ color: 'var(--text-secondary)' }} className="text-sm max-w-xl">
            Build a living architectural digital twin with custom mmap + HNSW retrieval, token-budgeted Context Compiler, and native MCP tools.
          </p>
        </div>

        {/* Resume Existing Session Banner */}
        {currentLoadedPath && onResumeSession && (
          <div
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
            }}
            className="p-3.5 rounded-lg border flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0">
              <div
                style={{ color: 'var(--text-muted)' }}
                className="text-[11px] font-mono uppercase tracking-wider"
              >
                Active Indexed Session
              </div>
              <div className="text-xs font-mono truncate mt-0.5">{currentLoadedPath}</div>
            </div>
            <button
              type="button"
              onClick={onResumeSession}
              style={{
                backgroundColor: 'var(--accent-live-soft)',
                borderColor: 'var(--accent-live)',
                color: 'var(--accent-live)',
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer shrink-0"
            >
              Resume Workbench
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Unified 3-Mode Ingest Card */}
        <section
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
          }}
          className="rounded-lg border overflow-hidden"
        >
          {/* Segmented 3-Mode Tab Bar */}
          <div
            style={{
              backgroundColor: 'var(--bg-shell)',
              borderColor: 'var(--border-subtle)',
            }}
            className="grid grid-cols-3 border-b"
          >
            {[
              { id: 'git' as const, label: 'GitHub Repository', icon: Globe },
              { id: 'local' as const, label: 'Local Directory / File', icon: HardDrive },
              { id: 'upload' as const, label: 'Upload File / ZIP', icon: Upload },
            ].map((tab) => {
              const Icon = tab.icon;
              const active = selectedMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setSelectedMode(tab.id);
                    setErrorMsg(null);
                  }}
                  style={{
                    backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    borderBottomColor: active ? 'var(--accent-primary)' : 'transparent',
                  }}
                  className="flex items-center justify-center gap-2 py-3 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer"
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="p-6 space-y-5">
            {selectedMode === 'git' && (
              <form onSubmit={handleScanGit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium" htmlFor="git-url-input">
                    Repository URL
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
                    className="w-full px-3 py-2.5 rounded-md border text-sm font-mono focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                </div>
                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                  <div className="flex-1 space-y-1.5">
                    <label className="block text-xs font-medium" htmlFor="git-branch-input">
                      Branch <span style={{ color: 'var(--text-muted)' }}>(optional)</span>
                    </label>
                    <div className="relative">
                      <GitBranch
                        className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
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
                        className="w-full pl-8 pr-3 py-2 rounded-md border text-xs font-mono focus:outline-none focus:border-[var(--accent-primary)]"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={isScanning || !gitUrl.trim()}
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--text-inverse)',
                    }}
                    className="inline-flex items-center justify-center gap-2 px-5 py-2 rounded-md text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                  >
                    <span>{isScanning ? 'Analyzing...' : 'Clone & Analyze'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            )}

            {selectedMode === 'local' && (
              <form onSubmit={handleScanLocal} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium" htmlFor="local-path-input">
                    Absolute Local Folder or File Path
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <div className="relative flex-1">
                      <FolderOpen
                        className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
                        style={{ color: 'var(--text-muted)' }}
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
                        className="w-full pl-9 pr-3 py-2.5 rounded-md border text-sm font-mono focus:outline-none focus:border-[var(--accent-primary)]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isScanning || !localPath.trim()}
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--text-inverse)',
                      }}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      <span>{isScanning ? 'Scanning...' : 'Analyze Path'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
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
                    borderColor: isDragOver ? 'var(--accent-primary)' : 'var(--border-default)',
                  }}
                  className="p-8 rounded-md border border-dashed text-center cursor-pointer transition-colors"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                  <Upload className="w-6 h-6 mx-auto mb-2" style={{ color: 'var(--text-muted)' }} />
                  <p className="text-sm font-medium">
                    {selectedFile ? selectedFile.name : 'Drop a .zip archive or source file here'}
                  </p>
                  <p style={{ color: 'var(--text-muted)' }} className="text-xs mt-1">
                    Or click to browse local files (Python, TypeScript, JS, Go, Rust, Java, C++, etc.)
                  </p>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isScanning || !selectedFile}
                    style={{
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--text-inverse)',
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2 rounded-md text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    <span>{isScanning ? 'Uploading...' : 'Upload & Analyze'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </form>
            )}

            {/* Deterministic Progress Strip */}
            {isScanning && (
              <div
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-subtle)',
                }}
                className="p-3.5 rounded-md border space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span>{statusMessage || 'Indexing repository...'}</span>
                  <span style={{ color: 'var(--accent-primary)' }}>Step {activePhase}/3</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {phases.map((label, idx) => {
                    const done = activePhase > idx + 1;
                    const current = activePhase === idx + 1;
                    return (
                      <div
                        key={label}
                        style={{
                          borderColor:
                            done || current ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: done || current ? 'var(--text-primary)' : 'var(--text-muted)',
                        }}
                        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] font-mono"
                      >
                        <CheckCircle2
                          className="w-3 h-3 shrink-0"
                          style={{
                            color: done ? 'var(--status-pass)' : current ? 'var(--accent-primary)' : 'var(--text-muted)',
                          }}
                        />
                        <span>{label}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Error Banner */}
            {errorMsg && (
              <div
                style={{
                  backgroundColor: 'var(--status-block-bg)',
                  borderColor: 'var(--status-block)',
                  color: 'var(--status-block)',
                }}
                className="p-3 rounded-md border flex items-start gap-2 text-xs"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* Quick Sample Repositories */}
            {samples.length > 0 && (
              <div
                style={{ borderColor: 'var(--border-subtle)' }}
                className="pt-4 border-t flex flex-wrap items-center gap-2"
              >
                <span style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono mr-1">
                  Try sample:
                </span>
                {samples.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    disabled={isScanning}
                    onClick={() => handleLoadSample(s.id)}
                    style={{
                      backgroundColor: 'var(--bg-inset)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-xs font-mono hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <Play className="w-3 h-3" style={{ color: 'var(--accent-primary)' }} />
                    {s.name}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Quiet 3-Column Capability Footer */}
        <footer className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
          {[
            {
              icon: Cpu,
              title: 'Custom mmap + HNSW Engine',
              desc: 'Zero-dependency inverted index, incremental git diffing, and 3-signal hybrid fusion.',
            },
            {
              icon: Layers,
              title: 'Token-Budgeted Context Compiler',
              desc: 'Compress 80k-token repos into minimal, architecture-grounded AI agent packs.',
            },
            {
              icon: Plug,
              title: 'Native MCP Agent Server',
              desc: 'Connect Claude Code, Cursor, VS Code, and Gemini CLI over stdio or HTTP JSON-RPC.',
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
                className="p-4 rounded-lg border space-y-1.5"
              >
                <Icon className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                <div className="text-xs font-semibold">{item.title}</div>
                <p style={{ color: 'var(--text-secondary)' }} className="text-xs leading-relaxed">
                  {item.desc}
                </p>
              </div>
            );
          })}
        </footer>
      </div>
    </div>
  );
};
