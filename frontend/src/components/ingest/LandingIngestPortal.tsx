import React, { useState, useRef } from 'react';
import {
  Globe,
  HardDrive,
  Upload,
  GitBranch,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  FolderOpen,
  Sun,
  Moon,
  Network,
  Layers,
  Bookmark,
  ShieldCheck,
  Plug,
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
import { FadeContent, ShadcnButton, SpotlightCard } from '../ui/ShadcnPrimitives';

interface LandingIngestPortalProps {
  onIngestSuccess: () => void;
  samples: SampleItem[];
  currentLoadedPath?: string | null;
  onResumeSession?: () => void;
  theme?: NousTheme;
  onToggleTheme?: () => void;
}

const CAPABILITIES = [
  {
    title: 'Architecture & Call Graph',
    desc: 'Interactive file, module, and symbol topology with blast radius.',
    color: 'var(--domain-blue)',
    soft: 'var(--domain-blue-soft)',
    icon: Network,
  },
  {
    title: 'Token-Budgeted Context Compiler',
    desc: 'Compress large repositories into minimal AI context packs.',
    color: 'var(--domain-amber)',
    soft: 'var(--domain-amber-soft)',
    icon: Layers,
  },
  {
    title: 'Persistent Repository Memory',
    desc: 'Capture architectural decisions, risks, and bug history locally.',
    color: 'var(--domain-emerald)',
    soft: 'var(--domain-emerald-soft)',
    icon: Bookmark,
  },
  {
    title: '5 Autonomous Analysts & SAST',
    desc: 'Continuous audits across architecture, security, performance, and tests.',
    color: 'var(--domain-violet)',
    soft: 'var(--domain-violet-soft)',
    icon: ShieldCheck,
  },
  {
    title: 'Native MCP Intelligence Server',
    desc: 'Expose 7 live code intelligence tools to Claude Code, Cursor, and Copilot.',
    color: 'var(--domain-sky)',
    soft: 'var(--domain-sky-soft)',
    icon: Plug,
  },
];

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
    { id: 'git' as const, label: 'GitHub Repo', color: 'var(--domain-blue)', icon: Globe },
    { id: 'local' as const, label: 'Local Path', color: 'var(--domain-emerald)', icon: HardDrive },
    { id: 'upload' as const, label: 'Upload Archive', color: 'var(--domain-amber)', icon: Upload },
  ];

  return (
    <div
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
      className="h-[100dvh] w-screen overflow-y-auto flex flex-col"
    >
      {/* Clean Top Bar */}
      <header
        style={{ borderColor: 'var(--border-subtle)' }}
        className="w-full border-b px-5 sm:px-8 h-[56px] flex items-center justify-between shrink-0"
      >
        <div className="flex items-center gap-2.5">
          <span
            style={{ backgroundColor: 'var(--domain-blue)', color: '#ffffff' }}
            className="w-7 h-7 rounded-md flex items-center justify-center font-mono text-xs font-bold"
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
          <ShadcnButton variant="outline" size="sm" onClick={onToggleTheme}>
            {theme === 'dark' ? (
              <Sun className="w-4 h-4" style={{ color: 'var(--domain-amber)' }} />
            ) : (
              <Moon className="w-4 h-4" style={{ color: 'var(--domain-violet)' }} />
            )}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </ShadcnButton>
        )}
      </header>

      {/* Asymmetrical 7 / 5 Main Stage */}
      <main className="flex-1 w-full max-w-[1220px] mx-auto px-5 sm:px-8 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          {/* Left 7 Cols: Display Heading + shadcn Segmented Import Surface */}
          <FadeContent delayMs={0} className="lg:col-span-7 space-y-6">
            <div className="space-y-2.5">
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-[1.12]">
                Import a repository into Nous.
              </h1>
              <p
                style={{ color: 'var(--text-secondary)' }}
                className="text-sm leading-relaxed max-w-[58ch]"
              >
                Clone from GitHub, scan a local folder, or upload an archive to build your live dependency graph, hybrid retrieval index, and AI context workbench.
              </p>
            </div>

            <SpotlightCard spotlightColor="rgba(59, 130, 246, 0.08)">
              {/* shadcn-style Connected Segmented Tabs */}
              <div
                role="tablist"
                aria-label="Import method"
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-subtle)',
                }}
                className="p-1.5 border-b grid grid-cols-3 gap-1.5"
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
                        borderColor: active ? 'var(--border-default)' : 'transparent',
                        color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                      }}
                      className="h-10 px-3 rounded-md border flex items-center justify-center gap-2 text-sm font-medium transition-colors cursor-pointer hover:text-[var(--text-primary)]"
                    >
                      <Icon className="w-4 h-4 shrink-0" style={{ color: m.color }} />
                      <span className="truncate">{m.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Active Form */}
              <div className="p-5 sm:p-6 space-y-5">
                {selectedMode === 'git' && (
                  <form onSubmit={handleScanGit} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="block text-sm font-medium" htmlFor="git-url-input">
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
                        className="w-full h-10 px-3.5 rounded-md border text-base sm:text-sm font-mono focus:border-[var(--domain-blue)]"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                      <div className="sm:col-span-6 space-y-1.5">
                        <label className="block text-sm font-medium" htmlFor="git-branch-input">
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
                            className="w-full h-10 pl-9 pr-3 rounded-md border text-base sm:text-sm font-mono focus:border-[var(--domain-blue)]"
                          />
                        </div>
                      </div>
                      <div className="sm:col-span-6">
                        <ShadcnButton
                          type="submit"
                          variant="default"
                          disabled={isScanning || !gitUrl.trim()}
                          className="w-full group"
                        >
                          <span>{isScanning ? 'Cloning & indexing...' : 'Clone & analyze'}</span>
                          <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                        </ShadcnButton>
                      </div>
                    </div>
                  </form>
                )}

                {selectedMode === 'local' && (
                  <form onSubmit={handleScanLocal} className="space-y-4">
                    <div className="space-y-1.5">
                      <label className="block text-sm font-medium" htmlFor="local-path-input">
                        Local folder or file path
                      </label>
                      <div className="relative">
                        <FolderOpen
                          className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2"
                          style={{ color: 'var(--domain-emerald)' }}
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
                          className="w-full h-10 pl-9 pr-3.5 rounded-md border text-base sm:text-sm font-mono focus:border-[var(--domain-emerald)]"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <ShadcnButton
                        type="submit"
                        variant="default"
                        disabled={isScanning || !localPath.trim()}
                        className="group"
                      >
                        <span>{isScanning ? 'Scanning...' : 'Analyze path'}</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                      </ShadcnButton>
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
                        borderColor: isDragOver ? 'var(--domain-amber)' : 'var(--border-default)',
                      }}
                      className="p-6 rounded-md border border-dashed cursor-pointer transition-colors flex items-center gap-4"
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        className="hidden"
                        onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                      />
                      <div
                        style={{
                          backgroundColor: 'var(--domain-amber-soft)',
                          color: 'var(--domain-amber)',
                        }}
                        className="w-10 h-10 rounded-md flex items-center justify-center shrink-0"
                      >
                        <Upload className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {selectedFile ? selectedFile.name : 'Click or drop a .zip archive or source file'}
                        </p>
                        <p style={{ color: 'var(--text-secondary)' }} className="text-xs mt-0.5">
                          Python, TypeScript, JS, Go, Rust, Java, C/C++, C#, PHP, Ruby
                        </p>
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <ShadcnButton
                        type="submit"
                        variant="default"
                        disabled={isScanning || !selectedFile}
                        className="group"
                      >
                        <span>{isScanning ? 'Uploading...' : 'Upload & analyze'}</span>
                        <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                      </ShadcnButton>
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
                      <span style={{ color: 'var(--domain-blue)' }}>Step {activePhase}/3</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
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
                                  ? 'var(--domain-emerald)'
                                  : current
                                  ? 'var(--domain-blue)'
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
                      backgroundColor: 'var(--domain-rose-soft)',
                      borderColor: 'var(--domain-rose)',
                      color: 'var(--domain-rose)',
                    }}
                    className="p-3.5 rounded-md border flex items-start gap-2.5 text-sm"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{errorMsg}</span>
                  </div>
                )}

                {/* Sample Repositories (2-column grid, never 3 cards in a row) */}
                {samples.length > 0 && (
                  <div
                    style={{ borderColor: 'var(--border-subtle)' }}
                    className="pt-4 border-t space-y-2.5"
                  >
                    <div style={{ color: 'var(--text-secondary)' }} className="text-sm font-medium">
                      Quick sample repositories
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {samples.map((s) => (
                        <ShadcnButton
                          key={s.id}
                          variant="outline"
                          disabled={isScanning}
                          onClick={() => handleLoadSample(s.id)}
                          className="justify-between group"
                        >
                          <span className="truncate">{s.name}</span>
                          <ArrowRight
                            className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                            style={{ color: 'var(--domain-emerald)' }}
                          />
                        </ShadcnButton>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </SpotlightCard>
          </FadeContent>

          {/* Right 5 Cols: Active Session Resume + Domain-Colored Capabilities List */}
          <FadeContent delayMs={80} className="lg:col-span-5 space-y-5 lg:pt-4">
            {currentLoadedPath && onResumeSession && (
              <SpotlightCard
                spotlightColor="rgba(16, 185, 129, 0.10)"
                style={{ borderLeftColor: 'var(--domain-emerald)' }}
                className="border-l-4"
              >
                <div className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold font-mono truncate">{loadedRepoName}</span>
                    <span
                      style={{
                        backgroundColor: 'var(--domain-emerald-soft)',
                        color: 'var(--domain-emerald)',
                      }}
                      className="px-2 py-0.5 rounded text-xs font-medium shrink-0"
                    >
                      Ready
                    </span>
                  </div>
                  <p style={{ color: 'var(--text-muted)' }} className="text-xs font-mono truncate">
                    {currentLoadedPath}
                  </p>
                  <ShadcnButton
                    variant="tinted"
                    tintColor="var(--domain-emerald)"
                    tintBg="var(--domain-emerald-soft)"
                    onClick={onResumeSession}
                    className="w-full group"
                  >
                    <span>Open {loadedRepoName} workspace</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                  </ShadcnButton>
                </div>
              </SpotlightCard>
            )}

            <SpotlightCard spotlightColor="rgba(139, 92, 246, 0.08)">
              <div className="p-5 space-y-1">
                <h2 className="text-sm font-semibold pb-2">What Nous builds automatically</h2>
                <div style={{ borderColor: 'var(--border-subtle)' }} className="divide-y">
                  {CAPABILITIES.map((cap) => {
                    const Icon = cap.icon;
                    return (
                      <div
                        key={cap.title}
                        style={{ borderColor: 'var(--border-subtle)' }}
                        className="py-3 flex items-start gap-3"
                      >
                        <span
                          style={{
                            backgroundColor: cap.soft,
                            color: cap.color,
                          }}
                          className="w-8 h-8 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-sm font-medium">{cap.title}</div>
                          <p style={{ color: 'var(--text-secondary)' }} className="text-sm leading-snug">
                            {cap.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </SpotlightCard>
          </FadeContent>
        </div>
      </main>
    </div>
  );
};
