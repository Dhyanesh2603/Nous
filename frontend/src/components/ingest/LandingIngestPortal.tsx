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
    setStatusMessage(`Cloning & parsing ${gitUrl.trim()}...`);
    const phaseTimer = window.setTimeout(() => {
      setActivePhase(2);
      setStatusMessage('Parsing ASTs, call graphs & building inverted index...');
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
      setErrorMsg(err?.response?.data?.detail || 'Failed to load sample repository.');
    } finally {
      setIsScanning(false);
    }
  };

  const phases = ['Connect', 'Parse ASTs', 'Index & Graph'];

  return (
    <div className="h-screen w-screen overflow-y-auto nous-dot-grid">
      <div className="max-w-[1160px] mx-auto px-6 py-8 sm:py-12 space-y-10">
        {/* Top Utility Bar */}
        <header
          style={{ borderColor: 'var(--border-subtle)' }}
          className="flex items-center justify-between pb-5 border-b"
        >
          <div className="flex items-center gap-3">
            <span
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--text-inverse)',
              }}
              className="w-7 h-7 rounded flex items-center justify-center font-mono text-sm font-bold"
            >
              N
            </span>
            <span className="text-sm font-semibold tracking-tight">Nous</span>
            <span
              style={{ color: 'var(--text-muted)' }}
              className="text-[11px] font-mono hidden sm:inline"
            >
              / Software Intelligence Layer
            </span>
          </div>

          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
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

        {/* Asymmetrical 5 / 7 Editorial Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left 5 Columns: Editorial Thesis + Numbered Architecture Ledger */}
          <div className="lg:col-span-5 space-y-8 lg:pt-2">
            <div className="space-y-3">
              <div
                style={{ color: 'var(--accent-primary)' }}
                className="text-[11px] font-mono uppercase tracking-widest"
              >
                00 — Repository Ingestion
              </div>
              <h1
                style={{ color: 'var(--text-primary)' }}
                className="text-3xl sm:text-4xl font-semibold tracking-tight leading-[1.12]"
              >
                Understand codebases before touching a line.
              </h1>
              <p
                style={{ color: 'var(--text-secondary)' }}
                className="text-sm leading-relaxed"
              >
                Point Nous at any GitHub repository, local directory, or archive to build a living structural graph, hybrid retrieval index, and MCP agent bridge.
              </p>
            </div>

            {/* Active Session Resume (if loaded) */}
            {currentLoadedPath && onResumeSession && (
              <div
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-default)',
                  borderLeftColor: 'var(--accent-live)',
                }}
                className="p-4 rounded-lg border border-l-2 space-y-2.5"
              >
                <div className="flex items-center justify-between">
                  <span
                    style={{ color: 'var(--accent-live)' }}
                    className="text-[10px] font-mono uppercase tracking-wider"
                  >
                    Active Session Ready
                  </span>
                  <button
                    type="button"
                    onClick={onResumeSession}
                    style={{ color: 'var(--text-primary)' }}
                    className="inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer"
                  >
                    Resume <ArrowRight className="w-3 h-3" />
                  </button>
                </div>
                <div
                  style={{ color: 'var(--text-secondary)' }}
                  className="text-xs font-mono truncate"
                >
                  {currentLoadedPath}
                </div>
              </div>
            )}

            {/* Editorial Numbered Index (Asymmetrical, no 3-card symmetric row) */}
            <ol
              style={{ borderColor: 'var(--border-subtle)' }}
              className="border-t divide-y"
            >
              {[
                {
                  num: '01',
                  title: 'Custom mmap + HNSW Retrieval',
                  body: 'Zero-dependency inverted index, incremental git diffing, and 3-signal hybrid fusion.',
                },
                {
                  num: '02',
                  title: 'Token-Budgeted Context Compiler',
                  body: 'Compress large repositories into architecture-grounded packs sized to your exact budget.',
                },
                {
                  num: '03',
                  title: 'Native MCP Agent Server',
                  body: 'Expose search, impact, memory, and 5 autonomous analysts to Claude Code, Cursor, and Copilot.',
                },
              ].map((item) => (
                <li
                  key={item.num}
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="py-3.5 flex items-baseline gap-4"
                >
                  <span
                    style={{ color: 'var(--text-muted)' }}
                    className="text-[11px] font-mono shrink-0"
                  >
                    {item.num}
                  </span>
                  <div className="space-y-0.5">
                    <div className="text-xs font-semibold">{item.title}</div>
                    <p style={{ color: 'var(--text-secondary)' }} className="text-xs leading-relaxed">
                      {item.body}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Right 7 Columns: Offset Workspace Ingest Instrument */}
          <section
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
            }}
            className="lg:col-span-7 rounded-lg border overflow-hidden"
          >
            {/* Segmented Mode Rail */}
            <div
              style={{
                backgroundColor: 'var(--bg-shell)',
                borderColor: 'var(--border-subtle)',
              }}
              className="flex border-b"
            >
              {[
                { id: 'git' as const, label: 'GitHub URL', icon: Globe },
                { id: 'local' as const, label: 'Local Path', icon: HardDrive },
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
                    className="flex-1 flex items-center justify-center gap-2 py-3.5 px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer"
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="p-6 sm:p-7 space-y-6">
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
                      className="w-full px-3.5 py-2.5 rounded-md border text-sm font-mono focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-7 space-y-1.5">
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
                          className="w-full pl-8 pr-3 py-2.5 rounded-md border text-xs font-mono focus:outline-none focus:border-[var(--accent-primary)]"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-5">
                      <button
                        type="submit"
                        disabled={isScanning || !gitUrl.trim()}
                        style={{
                          backgroundColor: 'var(--accent-primary)',
                          color: 'var(--text-inverse)',
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-xs font-semibold disabled:opacity-50 cursor-pointer"
                      >
                        <span>{isScanning ? 'Analyzing...' : 'Clone & Analyze'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {selectedMode === 'local' && (
                <form onSubmit={handleScanLocal} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium" htmlFor="local-path-input">
                      Absolute Local Folder or File Path
                    </label>
                    <div className="relative">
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
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isScanning || !localPath.trim()}
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--text-inverse)',
                      }}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <span>{isScanning ? 'Scanning...' : 'Analyze Path'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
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
                      borderColor: isDragOver ? 'var(--accent-primary)' : 'var(--border-default)',
                    }}
                    className="p-8 rounded-md border border-dashed text-left cursor-pointer transition-colors flex items-center gap-4"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    />
                    <div
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                      className="w-10 h-10 rounded-md border flex items-center justify-center shrink-0"
                    >
                      <Upload className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {selectedFile ? selectedFile.name : 'Drop a .zip archive or source file'}
                      </p>
                      <p style={{ color: 'var(--text-muted)' }} className="text-xs mt-0.5">
                        Supports Python, TypeScript, JS, Go, Rust, Java, C/C++, C#, PHP, Ruby
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isScanning || !selectedFile}
                      style={{
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--text-inverse)',
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-md text-xs font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      <span>{isScanning ? 'Uploading...' : 'Upload & Analyze'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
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
                  className="p-3.5 rounded-md border space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span>{statusMessage || 'Indexing repository...'}</span>
                    <span style={{ color: 'var(--accent-primary)' }}>Step {activePhase}/3</span>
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
                              done || current ? 'var(--accent-primary)' : 'var(--border-subtle)',
                            color: done || current ? 'var(--text-primary)' : 'var(--text-muted)',
                          }}
                          className="flex-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded border text-[11px] font-mono"
                        >
                          <CheckCircle2
                            className="w-3 h-3 shrink-0"
                            style={{
                              color: done
                                ? 'var(--status-pass)'
                                : current
                                ? 'var(--accent-primary)'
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
                  className="p-3 rounded-md border flex items-start gap-2 text-xs"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {samples.length > 0 && (
                <div
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="pt-4 border-t flex flex-wrap items-center justify-between gap-2"
                >
                  <span style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono">
                    Or load a fixture:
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
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
