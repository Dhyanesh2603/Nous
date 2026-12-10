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
    setStatusMessage(`Cloning ${gitUrl.trim()}...`);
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

  return (
    <div className="h-screen w-screen overflow-y-auto nous-dot-grid">
      <div className="max-w-[1220px] mx-auto px-6 py-8 sm:py-12 space-y-10">
        {/* Minimal Top Header */}
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span
              style={{
                background: 'linear-gradient(135deg, #38bdf8 0%, #2563eb 100%)',
                color: '#020617',
              }}
              className="w-8 h-8 rounded-lg flex items-center justify-center font-mono text-sm font-extrabold"
            >
              N
            </span>
            <div>
              <div className="text-sm font-semibold tracking-tight leading-none">Nous</div>
              <div style={{ color: 'var(--text-muted)' }} className="text-[11px] font-mono mt-0.5">
                Software Intelligence Platform
              </div>
            </div>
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
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
            </button>
          )}
        </header>

        {/* Asymmetrical 7 / 5 Layout: Primary Ingest Stage LEFT (where the eye starts), Context & Resume RIGHT */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          {/* Left 7 Columns: Headline + Tactile 3-Mode Selector + Action Card */}
          <div className="lg:col-span-7 space-y-6">
            <div className="space-y-2.5">
              <h1
                style={{ color: 'var(--text-primary)' }}
                className="text-3xl sm:text-4xl font-bold tracking-tight leading-[1.12]"
              >
                Map any codebase into a living intelligence graph.
              </h1>
              <p style={{ color: 'var(--text-secondary)' }} className="text-sm max-w-xl leading-relaxed">
                Choose how you want to load your repository — clone from GitHub, point to a local folder, or drop an archive.
              </p>
            </div>

            {/* Tactile 3-Mode Selector Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  id: 'git' as const,
                  title: 'GitHub Repo',
                  hint: 'Paste any repo URL',
                  icon: Globe,
                },
                {
                  id: 'local' as const,
                  title: 'Local Path',
                  hint: 'Folder or single file',
                  icon: HardDrive,
                },
                {
                  id: 'upload' as const,
                  title: 'Upload File / ZIP',
                  hint: 'Drag & drop archive',
                  icon: Upload,
                },
              ].map((m) => {
                const Icon = m.icon;
                const active = selectedMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      setSelectedMode(m.id);
                      setErrorMsg(null);
                    }}
                    style={{
                      backgroundColor: active ? 'var(--accent-primary-soft)' : 'var(--bg-surface)',
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    }}
                    className="p-3.5 rounded-xl border text-left transition-all cursor-pointer hover:border-[var(--border-strong)] space-y-1.5"
                  >
                    <Icon
                      className="w-4 h-4"
                      style={{ color: active ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                    />
                    <div className="text-xs font-semibold">{m.title}</div>
                    <div style={{ color: 'var(--text-muted)' }} className="text-[11px]">
                      {m.hint}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Focused Input Card */}
            <section
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
              }}
              className="rounded-xl border p-6 space-y-5"
            >
              {selectedMode === 'git' && (
                <form onSubmit={handleScanGit} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold" htmlFor="git-url-input">
                      GitHub / GitLab Repository URL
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
                      className="w-full px-3.5 py-2.5 rounded-lg border text-sm font-mono focus:outline-none focus:border-[var(--accent-primary)]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-6 space-y-1.5">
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
                          className="w-full pl-8 pr-3 py-2.5 rounded-lg border text-xs font-mono focus:outline-none focus:border-[var(--accent-primary)]"
                        />
                      </div>
                    </div>
                    <div className="sm:col-span-6">
                      <button
                        type="submit"
                        disabled={isScanning || !gitUrl.trim()}
                        style={{
                          background: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)',
                          color: '#020617',
                        }}
                        className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold disabled:opacity-50 cursor-pointer"
                      >
                        <span>{isScanning ? 'Cloning & Indexing...' : 'Clone & Analyze'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </form>
              )}

              {selectedMode === 'local' && (
                <form onSubmit={handleScanLocal} className="space-y-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold" htmlFor="local-path-input">
                      Local Folder or File Path
                    </label>
                    <div className="relative">
                      <FolderOpen
                        className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2"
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
                        className="w-full pl-10 pr-3 py-2.5 rounded-lg border text-sm font-mono focus:outline-none focus:border-[var(--accent-primary)]"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isScanning || !localPath.trim()}
                      style={{
                        background: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)',
                        color: '#020617',
                      }}
                      className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold disabled:opacity-50 cursor-pointer"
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
                    className="p-7 rounded-lg border border-dashed text-left cursor-pointer transition-colors flex items-center gap-4"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      className="hidden"
                      onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    />
                    <div
                      style={{
                        backgroundColor: 'var(--accent-primary-soft)',
                        color: 'var(--accent-primary)',
                      }}
                      className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                    >
                      <Upload className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold truncate">
                        {selectedFile ? selectedFile.name : 'Click or drop a .zip archive or source file'}
                      </p>
                      <p style={{ color: 'var(--text-muted)' }} className="text-xs mt-0.5">
                        Python, TypeScript, JS, Go, Rust, Java, C/C++, C#, PHP, Ruby
                      </p>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isScanning || !selectedFile}
                      style={{
                        background: 'linear-gradient(135deg, #38bdf8 0%, #0284c7 100%)',
                        color: '#020617',
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold disabled:opacity-50 cursor-pointer"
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
                  className="p-3.5 rounded-lg border space-y-2.5"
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
                          className="flex-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-mono"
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
                  className="p-3.5 rounded-lg border flex items-start gap-2.5 text-xs"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="leading-relaxed">{errorMsg}</span>
                </div>
              )}

              {samples.length > 0 && (
                <div
                  style={{ borderColor: 'var(--border-subtle)' }}
                  className="pt-4 border-t flex flex-wrap items-center justify-between gap-2"
                >
                  <span style={{ color: 'var(--text-muted)' }} className="text-xs">
                    Quick demo repositories:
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
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-mono hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                      >
                        <Play className="w-3 h-3" style={{ color: 'var(--accent-primary)' }} />
                        {s.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </section>
          </div>

          {/* Right 5 Columns: Active Session Card + Quiet Editorial Index */}
          <div className="lg:col-span-5 space-y-6 lg:pt-8">
            {currentLoadedPath && onResumeSession && (
              <div
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--accent-primary)',
                }}
                className="p-5 rounded-xl border space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span
                    style={{ color: 'var(--accent-live)' }}
                    className="text-[11px] font-mono uppercase tracking-wider"
                  >
                    ● Loaded & Ready
                  </span>
                </div>
                <div>
                  <div className="text-base font-semibold">{loadedRepoName}</div>
                  <div
                    style={{ color: 'var(--text-muted)' }}
                    className="text-xs font-mono truncate mt-0.5"
                  >
                    {currentLoadedPath}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onResumeSession}
                  style={{
                    backgroundColor: 'var(--accent-primary-soft)',
                    borderColor: 'color-mix(in srgb, var(--accent-primary) 45%, transparent)',
                    color: 'var(--accent-primary)',
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border text-xs font-semibold cursor-pointer hover:brightness-110 transition"
                >
                  Open {loadedRepoName} Workbench <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            <div
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
              className="rounded-xl border p-5 space-y-4"
            >
              <div
                style={{ color: 'var(--text-muted)' }}
                className="text-[11px] font-mono uppercase tracking-wider"
              >
                What Nous Builds Automatically
              </div>
              <ol
                style={{ borderColor: 'var(--border-subtle)' }}
                className="divide-y"
              >
                {[
                  {
                    num: '01',
                    title: 'Interactive Architecture Graph',
                    body: 'Explore file dependencies, call graphs, blast radius, and ripple cascades across the full viewport.',
                  },
                  {
                    num: '02',
                    title: 'Hybrid mmap + HNSW Search & Q&A',
                    body: 'Instant BM25 + semantic vector + graph-proximity search, Code DSL, and cited multi-step answers.',
                  },
                  {
                    num: '03',
                    title: 'AI Context Compiler & Native MCP',
                    body: 'Package minimal token-budgeted context and expose 7 live MCP tools to Claude Code, Cursor, and Copilot.',
                  },
                ].map((item) => (
                  <li
                    key={item.num}
                    style={{ borderColor: 'var(--border-subtle)' }}
                    className="py-3.5 first:pt-0 last:pb-0 flex items-baseline gap-3.5"
                  >
                    <span
                      style={{ color: 'var(--accent-primary)' }}
                      className="text-xs font-mono font-semibold shrink-0"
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
          </div>
        </div>
      </div>
    </div>
  );
};
