import React, { useState, useRef } from 'react';
import {
  GitBranch,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Upload,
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
      setStatusMessage('Parsing ASTs, call graphs, and inverted index...');
    }, 1500);
    try {
      await ingestGitRepository(gitUrl.trim(), gitBranch.trim() || undefined);
      window.clearTimeout(phaseTimer);
      setActivePhase(3);
      setStatusMessage('Index ready. Opening workspace...');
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
      setStatusMessage('Index ready. Opening workspace...');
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
      setStatusMessage('Index ready. Opening workspace...');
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
    { id: 'git' as const, label: 'GitHub Repository' },
    { id: 'local' as const, label: 'Local Path' },
    { id: 'upload' as const, label: 'Upload Archive' },
  ];

  return (
    <div
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      className="h-[100dvh] w-screen overflow-y-auto flex flex-col"
    >
      {/* Crisp Top Bar */}
      <header
        style={{ borderColor: 'var(--border-subtle)' }}
        className="w-full border-b px-5 sm:px-8 h-[56px] flex items-center justify-between shrink-0"
      >
        <div className="flex items-center gap-2.5">
          <span
            style={{ backgroundColor: 'var(--text-primary)', color: 'var(--text-inverse)' }}
            className="w-6 h-6 rounded-md flex items-center justify-center font-mono text-xs font-bold"
          >
            N
          </span>
          <span className="text-sm font-semibold tracking-tight">Nous</span>
          <span style={{ color: 'var(--border-strong)' }} className="text-sm">/</span>
          <span style={{ color: 'var(--text-secondary)' }} className="text-sm">
            Import Repository
          </span>
        </div>

        {onToggleTheme && (
          <button
            type="button"
            onClick={onToggleTheme}
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-secondary)',
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
        )}
      </header>

      {/* Focused Import Workspace */}
      <main className="flex-1 w-full max-w-[680px] mx-auto px-5 sm:px-8 pt-10 sm:pt-16 pb-16 space-y-8">
        <div className="space-y-2.5">
          <h1 className="text-2xl sm:text-4xl font-semibold tracking-[-0.03em] leading-tight">
            Import a repository
          </h1>
          <p
            style={{ color: 'var(--text-secondary)' }}
            className="text-sm sm:text-[15px] leading-relaxed"
          >
            Clone from GitHub, point to a local directory, or upload an archive to build your dependency graph, hybrid search index, and AI context workbench.
          </p>
        </div>

        {/* Resume Loaded Session */}
        {currentLoadedPath && onResumeSession && (
          <div
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-default)',
            }}
            className="px-4 py-3 rounded-lg border flex flex-wrap items-center justify-between gap-3"
          >
            <div className="min-w-0 flex items-center gap-2.5">
              <span
                style={{ backgroundColor: 'var(--status-pass)' }}
                className="w-2 h-2 rounded-full shrink-0"
              />
              <span className="text-[13px] font-semibold font-mono truncate">{loadedRepoName}</span>
              <span
                style={{ color: 'var(--text-muted)' }}
                className="hidden sm:inline text-xs font-mono truncate max-w-[240px]"
              >
                {currentLoadedPath}
              </span>
            </div>
            <button
              type="button"
              onClick={onResumeSession}
              style={{ color: 'var(--accent-primary)' }}
              className="inline-flex items-center gap-1.5 text-[13px] font-medium hover:underline cursor-pointer shrink-0"
            >
              Open workspace <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Crisp Import Panel */}
        <section
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
          }}
          className="rounded-lg border overflow-hidden"
        >
          {/* Mode Tabs */}
          <div
            role="tablist"
            aria-label="Import method"
            style={{ borderColor: 'var(--border-subtle)' }}
            className="px-5 flex items-center gap-6 border-b overflow-x-auto no-scrollbar"
          >
            {modes.map((m) => {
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
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                    borderBottomColor: active ? 'var(--accent-primary)' : 'transparent',
                  }}
                  className="py-3.5 border-b-2 text-[13px] font-medium whitespace-nowrap hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <div className="p-5 sm:p-6 space-y-5">
            {selectedMode === 'git' && (
              <form onSubmit={handleScanGit} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-medium" htmlFor="git-url-input">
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
                    className="w-full px-3.5 py-2.5 rounded-md border text-base sm:text-sm font-mono focus:border-[var(--accent-primary)]"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-6 space-y-1.5">
                    <label className="block text-[13px] font-medium" htmlFor="git-branch-input">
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
                        className="w-full pl-9 pr-3 py-2.5 rounded-md border text-base sm:text-sm font-mono focus:border-[var(--accent-primary)]"
                      />
                    </div>
                  </div>
                  <div className="sm:col-span-6">
                    <button
                      type="submit"
                      disabled={isScanning || !gitUrl.trim()}
                      style={{
                        backgroundColor: isScanning || !gitUrl.trim() ? 'var(--bg-surface-hover)' : 'var(--cta-bg)',
                        color: isScanning || !gitUrl.trim() ? 'var(--text-muted)' : 'var(--cta-text)',
                      }}
                      className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-md text-[13px] font-medium hover:brightness-110 transition-colors cursor-pointer disabled:cursor-not-allowed"
                    >
                      <span>{isScanning ? 'Cloning & indexing...' : 'Clone & analyze'}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </form>
            )}

            {selectedMode === 'local' && (
              <form onSubmit={handleScanLocal} className="space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-medium" htmlFor="local-path-input">
                    Local folder or file path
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
                      className="w-full pl-9 pr-3.5 py-2.5 rounded-md border text-base sm:text-sm font-mono focus:border-[var(--accent-primary)]"
                    />
                  </div>
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isScanning || !localPath.trim()}
                    style={{
                      backgroundColor: isScanning || !localPath.trim() ? 'var(--bg-surface-hover)' : 'var(--cta-bg)',
                      color: isScanning || !localPath.trim() ? 'var(--text-muted)' : 'var(--cta-text)',
                    }}
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2 rounded-md text-[13px] font-medium hover:brightness-110 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>{isScanning ? 'Scanning...' : 'Analyze path'}</span>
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
                    borderColor: isDragOver ? 'var(--accent-primary)' : 'var(--border-default)',
                  }}
                  className="p-6 rounded-md border border-dashed cursor-pointer transition-colors flex items-center gap-4"
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    className="hidden"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                  />
                  <Upload className="w-5 h-5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">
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
                      backgroundColor: isScanning || !selectedFile ? 'var(--bg-surface-hover)' : 'var(--cta-bg)',
                      color: isScanning || !selectedFile ? 'var(--text-muted)' : 'var(--cta-text)',
                    }}
                    className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 rounded-md text-[13px] font-medium hover:brightness-110 transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    <span>{isScanning ? 'Uploading...' : 'Upload & analyze'}</span>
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
                className="p-3.5 rounded-md border space-y-2.5"
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span>{statusMessage || 'Indexing repository...'}</span>
                  <span style={{ color: 'var(--accent-primary)' }}>Step {activePhase}/3</span>
                </div>
                <div className="flex items-center gap-3">
                  {phases.map((label, idx) => {
                    const done = activePhase > idx + 1;
                    const current = activePhase === idx + 1;
                    return (
                      <div
                        key={label}
                        style={{
                          color: done || current ? 'var(--text-primary)' : 'var(--text-muted)',
                        }}
                        className="flex items-center gap-1.5 text-xs font-mono"
                      >
                        <CheckCircle2
                          className="w-3.5 h-3.5 shrink-0"
                          style={{
                            color: done
                              ? 'var(--status-pass)'
                              : current
                              ? 'var(--accent-primary)'
                              : 'var(--text-muted)',
                          }}
                        />
                        <span>{label}</span>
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
                className="p-3.5 rounded-md border flex items-start gap-2.5 text-[13px]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span className="leading-relaxed">{errorMsg}</span>
              </div>
            )}
          </div>
        </section>

        {/* Sample Repositories */}
        {samples.length > 0 && (
          <section className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <span style={{ color: 'var(--text-muted)' }} className="text-[13px]">
              Try a sample repository
            </span>
            <div className="flex flex-wrap items-center gap-2">
              {samples.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  disabled={isScanning}
                  onClick={() => handleLoadSample(s.id)}
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                >
                  <span>{s.name}</span>
                  <ArrowRight className="w-3 h-3" style={{ color: 'var(--text-muted)' }} />
                </button>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
};
