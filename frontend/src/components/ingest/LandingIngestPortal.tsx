import React, { useState, useRef } from 'react';
import {
  Brain,
  Globe,
  HardDrive,
  Upload,
  GitBranch,
  Archive,
  ArrowRight,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Play,
  FolderOpen,
  RefreshCw,
  Zap,
} from 'lucide-react';
import type { SampleItem } from '../../types';
import {
  ingestRepository,
  ingestGitRepository,
  uploadFileForIngest,
  uploadZipForIngest,
  ingestSample,
  resetRepository,
} from '../../services/api';

interface LandingIngestPortalProps {
  onIngestSuccess: () => void;
  samples: SampleItem[];
  currentLoadedPath?: string | null;
  onResumeSession?: () => void;
}

export const LandingIngestPortal: React.FC<LandingIngestPortalProps> = ({
  onIngestSuccess,
  samples,
  currentLoadedPath,
  onResumeSession,
}) => {
  const [selectedMode, setSelectedMode] = useState<'git' | 'local' | 'upload'>('git');

  // Mode 1: Git state
  const [gitUrl, setGitUrl] = useState('');
  const [gitBranch, setGitBranch] = useState('');

  // Mode 2: Local state
  const [localPath, setLocalPath] = useState('');

  // Mode 3: Upload state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Status & loading states
  const [isScanning, setIsScanning] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activePhase, setActivePhase] = useState<number>(0);

  // 1. Scan Git
  const handleScanGit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!gitUrl.trim()) return;

    setIsScanning(true);
    setErrorMsg(null);
    setActivePhase(1);
    setStatusMessage(`Connecting & cloning ${gitUrl.trim()}...`);

    try {
      setTimeout(() => {
        setActivePhase(2);
        setStatusMessage('Extracting syntax trees and AST symbols with Tree-sitter...');
      }, 3500);

      await ingestGitRepository(gitUrl.trim(), gitBranch.trim() || undefined);
      
      setActivePhase(3);
      setStatusMessage('Building call graph & architecture topology...');
      setTimeout(() => {
        onIngestSuccess();
      }, 500);
    } catch (err: any) {
      console.error('Git ingest error:', err);
      setErrorMsg(
        err?.response?.data?.detail ||
          `Failed to clone git repository from '${gitUrl}'. Please verify URL accessibility.`
      );
    } finally {
      setIsScanning(false);
    }
  };

  // 2. Scan Local
  const handleScanLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!localPath.trim()) return;

    setIsScanning(true);
    setErrorMsg(null);
    setActivePhase(1);
    setStatusMessage(`Scanning local filesystem: ${localPath.trim()}...`);

    try {
      setActivePhase(2);
      setStatusMessage('Parsing AST symbols, dependencies & database schemas...');
      await ingestRepository(localPath.trim());
      
      setActivePhase(3);
      setStatusMessage('Indexing modules & call graphs...');
      setTimeout(() => {
        onIngestSuccess();
      }, 400);
    } catch (err: any) {
      console.error('Local ingest error:', err);
      setErrorMsg(
        err?.response?.data?.detail ||
          `Could not ingest path '${localPath}'. Please verify the directory or file exists.`
      );
    } finally {
      setIsScanning(false);
    }
  };

  // 3. Upload File / ZIP
  const handleUploadFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) return;

    setIsScanning(true);
    setErrorMsg(null);
    setActivePhase(1);
    const isZip = selectedFile.name.toLowerCase().endsWith('.zip');
    setStatusMessage(isZip ? `Unpacking ${selectedFile.name}...` : `Uploading ${selectedFile.name}...`);

    try {
      setActivePhase(2);
      setStatusMessage('Running Tree-sitter parsers & semantic analysis...');
      if (isZip) {
        await uploadZipForIngest(selectedFile);
      } else {
        await uploadFileForIngest(selectedFile);
      }
      
      setActivePhase(3);
      setStatusMessage('Generating architecture graph & metrics...');
      setTimeout(() => {
        onIngestSuccess();
      }, 400);
    } catch (err: any) {
      console.error('Upload ingest error:', err);
      setErrorMsg(
        err?.response?.data?.detail ||
          `Failed to parse '${selectedFile.name}'. Please ensure it is a valid ZIP or code file.`
      );
    } finally {
      setIsScanning(false);
    }
  };

  // Sample Click
  const handleQuickLoadSample = async (sampleId: string) => {
    setIsScanning(true);
    setErrorMsg(null);
    setActivePhase(1);
    setStatusMessage(`Loading sample: ${sampleId}...`);
    try {
      await ingestSample(sampleId);
      onIngestSuccess();
    } catch (err: any) {
      console.error('Failed to load sample:', err);
      setErrorMsg(err?.response?.data?.detail || 'Failed to load sample project.');
    } finally {
      setIsScanning(false);
    }
  };

  // Clear existing session
  const handleClearSession = async () => {
    try {
      await resetRepository();
      window.location.reload();
    } catch (err) {
      console.error('Failed to clear session:', err);
    }
  };

  return (
    <div className="h-screen w-full bg-slate-950 nous-grid-bg text-slate-100 font-sans overflow-y-auto overflow-x-hidden selection:bg-cyan-500/30 selection:text-cyan-200">
      <div className="min-h-full w-full flex flex-col items-center justify-between relative pb-10">
      {/* Background Decorative Gradients */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute top-[-10%] left-1/2 -translate-x-1/2 w-[800px] h-[400px] bg-cyan-500/10 blur-[130px] rounded-full" />
        <div className="absolute top-[30%] left-[10%] w-[500px] h-[350px] bg-indigo-500/10 blur-[140px] rounded-full" />
        <div className="absolute top-[40%] right-[10%] w-[500px] h-[350px] bg-purple-500/10 blur-[140px] rounded-full" />
      </div>

      {/* Top Navbar */}
      <header className="w-full border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md px-6 py-3.5 flex items-center justify-between z-10 sticky top-0">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 shadow-[0_0_15px_rgba(6,182,212,0.2)]">
            <Brain className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold text-base tracking-tight text-white font-sans">NOUS</span>
              <span className="px-2 py-0.5 text-[10px] font-mono font-bold uppercase tracking-wider rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/35">
                Ultimate v2.0
              </span>
            </div>
            <span className="text-[11px] text-slate-400 block font-mono">Intelligence Layer for AI Coding Agents</span>
          </div>
        </div>

        {currentLoadedPath && (
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-400 font-mono hidden md:inline">
              Active Session:{' '}
              <span className="text-cyan-300 font-semibold">{currentLoadedPath.split(/[/\\]/).pop()}</span>
            </span>
            {onResumeSession && (
              <button
                onClick={onResumeSession}
                className="px-3 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-300 text-xs font-mono font-semibold transition flex items-center gap-1.5"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Resume Previous Session</span>
              </button>
            )}
            <button
              onClick={handleClearSession}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition text-xs"
              title="Reset backend session"
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </header>

      {/* Main Content Container */}
      <main className="w-full max-w-5xl px-4 sm:px-6 py-10 sm:py-14 flex flex-col items-center z-10 flex-1">
        {/* Hero Section */}
        <div className="text-center space-y-3.5 max-w-2xl mx-auto mb-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-xs font-mono">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI agents should not read codebases. They should understand them.</span>
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black tracking-tight text-white leading-tight">
            Load a repository into Nous
          </h1>

          <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
            Build a live AST knowledge graph, custom mmap BM25 + HNSW vector index, token-budgeted
            Context Compiler, Repository Memory Vault, and MCP server in seconds.
          </p>
        </div>

        {/* Ingestion Mode Switcher Tabs */}
        <div className="w-full max-w-3xl mb-8">
          <div className="grid grid-cols-3 gap-2 p-1.5 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl">
            {/* Mode 1 Button: Git */}
            <button
              type="button"
              onClick={() => {
                setSelectedMode('git');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-2.5 py-3 px-3 rounded-xl font-medium text-xs sm:text-sm transition-all duration-200 ${
                selectedMode === 'git'
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25 border border-indigo-400/40 font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Globe className="w-4 h-4 flex-shrink-0" />
              <span>Clone from Git</span>
            </button>

            {/* Mode 2 Button: Local */}
            <button
              type="button"
              onClick={() => {
                setSelectedMode('local');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-2.5 py-3 px-3 rounded-xl font-medium text-xs sm:text-sm transition-all duration-200 ${
                selectedMode === 'local'
                  ? 'bg-cyan-600 text-white shadow-lg shadow-cyan-600/25 border border-cyan-400/40 font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <HardDrive className="w-4 h-4 flex-shrink-0" />
              <span>Local Directory / Files</span>
            </button>

            {/* Mode 3 Button: Upload */}
            <button
              type="button"
              onClick={() => {
                setSelectedMode('upload');
                setErrorMsg(null);
              }}
              className={`flex items-center justify-center gap-2.5 py-3 px-3 rounded-xl font-medium text-xs sm:text-sm transition-all duration-200 ${
                selectedMode === 'upload'
                  ? 'bg-purple-600 text-white shadow-lg shadow-purple-600/25 border border-purple-400/40 font-semibold'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <Upload className="w-4 h-4 flex-shrink-0" />
              <span>Upload ZIP / Files</span>
            </button>
          </div>
        </div>

        {/* Active Mode Form Card */}
        <div className="w-full max-w-3xl bg-slate-900/70 border border-slate-800/90 rounded-3xl p-6 sm:p-8 backdrop-blur-xl shadow-2xl relative overflow-hidden">
          {/* Subtle Top Accent Glow */}
          <div
            className={`absolute top-0 left-0 right-0 h-1 transition-colors duration-300 ${
              selectedMode === 'git'
                ? 'bg-gradient-to-r from-indigo-500 via-indigo-400 to-cyan-400'
                : selectedMode === 'local'
                ? 'bg-gradient-to-r from-cyan-500 via-teal-400 to-emerald-400'
                : 'bg-gradient-to-r from-purple-500 via-pink-400 to-indigo-400'
            }`}
          />

          {/* MODE 1: CLONE FROM GIT */}
          {selectedMode === 'git' && (
            <form onSubmit={handleScanGit} className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 mt-1">
                  <Globe className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Clone Remote Git Repository</h2>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Clone any public or accessible Git repository (GitHub, GitLab, Bitbucket).
                    Nous automatically indexes commits, branches, and code archaeology history.
                  </p>
                </div>
              </div>

              <div className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-mono text-slate-300 font-medium mb-1.5">
                    Repository URL <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="https://github.com/facebook/react or git@github.com:owner/repo.git"
                    value={gitUrl}
                    onChange={(e) => setGitUrl(e.target.value)}
                    disabled={isScanning}
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-slate-300 font-medium mb-1.5 flex items-center justify-between">
                    <span>Branch Name (Optional)</span>
                    <span className="text-slate-500 text-[11px]">Defaults to remote default (main/master)</span>
                  </label>
                  <div className="relative">
                    <GitBranch className="w-4 h-4 text-slate-500 absolute left-3.5 top-3.5" />
                    <input
                      type="text"
                      placeholder="main"
                      value={gitBranch}
                      onChange={(e) => setGitBranch(e.target.value)}
                      disabled={isScanning}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-950 border border-slate-800 rounded-xl text-sm font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition"
                    />
                  </div>
                </div>

                {/* Popular Repository Quick Links */}
                <div className="pt-1">
                  <span className="text-[11px] font-mono text-slate-500 block mb-2">Or try a test repository:</span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { name: 'FastAPI (Python)', url: 'https://github.com/tiangolo/fastapi' },
                      { name: 'Express (Node.js)', url: 'https://github.com/expressjs/express' },
                      { name: 'Redux (TypeScript)', url: 'https://github.com/reduxjs/redux' },
                    ].map((sample) => (
                      <button
                        key={sample.name}
                        type="button"
                        onClick={() => {
                          setGitUrl(sample.url);
                          setGitBranch('master');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-indigo-300 text-xs font-mono border border-slate-700/60 transition flex items-center gap-1"
                      >
                        <span>{sample.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isScanning || !gitUrl.trim()}
                className="w-full py-3.5 px-6 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-semibold text-sm transition shadow-lg shadow-indigo-600/30 flex items-center justify-center gap-2 font-mono group"
              >
                {isScanning ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span>Cloning & Analyzing Repository...</span>
                  </>
                ) : (
                  <>
                    <span>Clone & Analyze Repository</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* MODE 2: LOCAL DIRECTORY / FILES */}
          {selectedMode === 'local' && (
            <form onSubmit={handleScanLocal} className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-400 mt-1">
                  <HardDrive className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Local Directory or File</h2>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Provide the absolute or relative directory path of a local project on your machine.
                    Nous indexes all supported language ASTs (Python, TS, JS, Go, Rust, Java, C++).
                  </p>
                </div>
              </div>

              <div className="space-y-4 pt-2">
                <div>
                  <label className="block text-xs font-mono text-slate-300 font-medium mb-1.5">
                    Filesystem Folder or File Path <span className="text-rose-400">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. D:\Projects\my-app or /home/username/codebase"
                    value={localPath}
                    onChange={(e) => setLocalPath(e.target.value)}
                    disabled={isScanning}
                    className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-sm font-mono text-slate-100 placeholder-slate-600 focus:outline-none focus:border-cyan-500 focus:ring-1 focus:ring-cyan-500 transition"
                  />
                </div>

                {/* Quick Local Shortcuts */}
                <div className="pt-1">
                  <span className="text-[11px] font-mono text-slate-500 block mb-2">Common shortcuts:</span>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { name: 'Nous Backend (Local)', path: 'D:\Nous\backend' },
                      { name: 'Nous Frontend (Local)', path: 'D:\Nous\frontend' },
                    ].map((shortcut) => (
                      <button
                        key={shortcut.name}
                        type="button"
                        onClick={() => setLocalPath(shortcut.path)}
                        className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-800 text-cyan-300 text-xs font-mono border border-slate-700/60 transition flex items-center gap-1"
                      >
                        <span>{shortcut.name}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={isScanning || !localPath.trim()}
                className="w-full py-3.5 px-6 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-semibold text-sm transition shadow-lg shadow-cyan-600/30 flex items-center justify-center gap-2 font-mono group"
              >
                {isScanning ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span>Scanning Syntax Trees & Call Graphs...</span>
                  </>
                ) : (
                  <>
                    <span>Scan & Analyze Local Files</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* MODE 3: UPLOAD ARCHIVE / FILES */}
          {selectedMode === 'upload' && (
            <form onSubmit={handleUploadFile} className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="p-3 rounded-2xl bg-purple-500/10 border border-purple-500/20 text-purple-400 mt-1">
                  <Archive className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-white">Upload ZIP Archive or File</h2>
                  <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                    Upload a compressed <code>.zip</code> project archive or a single code file.
                    Nous automatically extracts, indexes, and visualizes the codebase immediately.
                  </p>
                </div>
              </div>

              {/* Drag and Drop Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOver(true);
                }}
                onDragLeave={() => setIsDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragOver(false);
                  if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                    setSelectedFile(e.dataTransfer.files[0]);
                  }
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`border-2 border-dashed rounded-2xl p-8 flex flex-col items-center justify-center text-center cursor-pointer transition ${
                  isDragOver
                    ? 'border-purple-400 bg-purple-500/10'
                    : selectedFile
                    ? 'border-purple-500/50 bg-slate-950/70'
                    : 'border-slate-800 hover:border-slate-700 bg-slate-950/40'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".zip,.py,.ts,.tsx,.js,.jsx,.go,.rs,.java,.cpp,.c,.h"
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      setSelectedFile(e.target.files[0]);
                    }
                  }}
                  className="hidden"
                />

                {selectedFile ? (
                  <div className="space-y-2">
                    <div className="p-3 rounded-full bg-purple-500/20 text-purple-300 w-fit mx-auto border border-purple-500/30">
                      <CheckCircle2 className="w-6 h-6" />
                    </div>
                    <p className="text-sm font-bold text-white font-mono">{selectedFile.name}</p>
                    <p className="text-xs text-slate-400 font-mono">
                      {(selectedFile.size / (1024 * 1024)).toFixed(2)} MB • Ready to analyze
                    </p>
                    <span className="text-[11px] text-purple-400 font-mono underline block pt-1">
                      Click to choose a different file
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="p-3 rounded-2xl bg-slate-900 border border-slate-800 text-purple-400 w-fit mx-auto">
                      <Upload className="w-6 h-6" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-200">
                        Drag and drop your project <span className="text-purple-400 font-mono">.zip</span> here
                      </p>
                      <p className="text-xs text-slate-500 mt-1">or click to browse from your computer</p>
                    </div>
                    <p className="text-[11px] text-slate-600 font-mono">Supports .zip, .py, .ts, .tsx, .js, .go, .rs</p>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isScanning || !selectedFile}
                className="w-full py-3.5 px-6 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-semibold text-sm transition shadow-lg shadow-purple-600/30 flex items-center justify-center gap-2 font-mono group"
              >
                {isScanning ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin text-white" />
                    <span>Unpacking & Indexing Archive...</span>
                  </>
                ) : (
                  <>
                    <span>Upload & Analyze Archive</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                  </>
                )}
              </button>
            </form>
          )}

          {/* Live Progress Bar during scanning */}
          {isScanning && (
            <div className="mt-6 pt-6 border-t border-slate-800/80 space-y-3 animate-in fade-in duration-200">
              <div className="flex items-center justify-between text-xs font-mono">
                <span className="text-cyan-400 flex items-center gap-2 font-semibold">
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-cyan-500"></span>
                  </span>
                  {statusMessage || 'Analyzing repository...'}
                </span>
                <span className="text-slate-500">Phase {activePhase} of 3</span>
              </div>

              <div className="w-full bg-slate-950 rounded-full h-2 overflow-hidden border border-slate-800">
                <div
                  className="bg-gradient-to-r from-cyan-500 via-indigo-500 to-purple-500 h-2 rounded-full transition-all duration-500"
                  style={{
                    width: activePhase === 1 ? '35%' : activePhase === 2 ? '75%' : '100%',
                  }}
                />
              </div>
            </div>
          )}

          {/* Error Message */}
          {errorMsg && (
            <div className="mt-6 p-4 rounded-xl bg-rose-950/40 border border-rose-500/40 text-rose-300 text-xs font-mono flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-rose-400 flex-shrink-0 mt-0.5" />
              <div>
                <p className="font-bold text-rose-200 mb-0.5">Ingestion Failed</p>
                <p className="text-rose-300 leading-relaxed">{errorMsg}</p>
              </div>
            </div>
          )}
        </div>

        {/* Quick Sample Presets Section */}
        {samples.length > 0 && (
          <div className="w-full max-w-3xl mt-12 pt-8 border-t border-slate-800/80 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Zap className="w-4 h-4 text-amber-400" />
                <span className="text-xs font-mono font-semibold text-slate-300">
                  Or evaluate instantly with a sample codebase:
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {samples.map((sample) => (
                <button
                  key={sample.id}
                  onClick={() => handleQuickLoadSample(sample.id)}
                  disabled={isScanning}
                  className="p-3.5 rounded-xl bg-slate-900/50 hover:bg-slate-900 border border-slate-800 hover:border-cyan-500/40 text-left transition group flex flex-col justify-between"
                >
                  <div className="space-y-1">
                    <span className="text-xs font-bold text-slate-200 group-hover:text-cyan-300 transition font-sans">
                      {sample.name}
                    </span>
                    <span className="text-[10px] text-slate-500 block font-mono truncate">
                      {sample.path || sample.id}
                    </span>
                  </div>
                  <div className="pt-2.5 mt-2 border-t border-slate-800/50 flex items-center justify-between text-[11px] font-mono text-cyan-400">
                    <span>Load Preset</span>
                    <Play className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Footer */}
      <footer className="w-full py-6 text-center border-t border-slate-900 text-slate-600 text-xs font-mono mt-auto">
        Nous Software Intelligence Platform • AST Static Analysis & DeepSeek Reasoning Engine
      </footer>
      </div>
    </div>
  );
};
