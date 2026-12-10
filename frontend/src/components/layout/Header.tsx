import React, { useState, useEffect, useRef } from 'react';
import {
  Brain,
  Search,
  FileCode,
  Code2,
  Boxes,
  Workflow,
  ShieldCheck,
  Files,
  Database,
  FolderOpen,
  ShieldAlert,
  Layers,
  LayoutDashboard,
  Network,
  ChevronDown,
  Wrench,
  Share2,
  FileCheck2,
  BookOpen,
  Sparkles,
  Activity,
  Compass,
  Bookmark,
  Plug,
} from 'lucide-react';
import type { ViewMode, SampleItem } from '../../types';
import { fetchSamples } from '../../services/api';
import { IngestModal } from '../ingest/IngestModal';

interface HeaderProps {
  activeScreen: 'dashboard' | 'graph';
  onNavigateScreen: (screen: 'dashboard' | 'graph') => void;
  currentViewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  onOpenSearch: () => void;
  onOpenSequence: () => void;
  onOpenRules: () => void;
  onOpenClones: () => void;
  onOpenDatabase: () => void;
  onOpenSecurity: () => void;
  onOpenFramework: () => void;
  onOpenExport?: () => void;
  onOpenExecutiveReport?: () => void;
  onOpenPlatformDocs?: () => void;
  onOpenArchitectAI?: () => void;
  onOpenRippleSimulator?: () => void;
  onOpenArchaeology?: () => void;
  onOpenContextCompiler?: () => void;
  onOpenMemoryVault?: () => void;
  onOpenAnalystsHub?: () => void;
  onOpenMCPConnect?: () => void;
  onRefreshGraph: () => void;
  currentRepoPath?: string;
  onOpenGateway?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeScreen,
  onNavigateScreen,
  currentViewMode,
  onViewModeChange,
  onOpenSearch,
  onOpenSequence,
  onOpenRules,
  onOpenClones,
  onOpenDatabase,
  onOpenSecurity,
  onOpenFramework,
  onOpenExport,
  onOpenExecutiveReport,
  onOpenPlatformDocs,
  onOpenArchitectAI,
  onOpenRippleSimulator,
  onOpenArchaeology,
  onOpenContextCompiler,
  onOpenMemoryVault,
  onOpenAnalystsHub,
  onOpenMCPConnect,
  onRefreshGraph,
  currentRepoPath,
  onOpenGateway,
}) => {
  const [samples, setSamples] = useState<SampleItem[]>([]);
  const [isIngestModalOpen, setIsIngestModalOpen] = useState(false);
  const [isToolsDropdownOpen, setIsToolsDropdownOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchSamples()
      .then((res) => setSamples(res.samples))
      .catch((err) => console.error('Failed to load sample repos:', err));
  }, []);

  // Close tools dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(event.target as Node)) {
        setIsToolsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <>
      <header className="h-14 bg-slate-950/95 backdrop-blur-md border-b border-slate-800/90 px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-4 z-30 sticky top-0 font-mono text-xs w-full max-w-full">
        {/* Left: Brand & Main Navigation Toggle */}
        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0 min-w-0">
          <div
            onClick={() => onOpenGateway ? onOpenGateway() : onNavigateScreen('dashboard')}
            className="flex items-center gap-2.5 cursor-pointer group flex-shrink-0"
            title="Return to Ingestion Gateway / Home"
          >
            <div className="p-1.5 rounded-xl bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 border border-cyan-500/35 text-cyan-300 group-hover:border-cyan-400/60 transition">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="font-extrabold text-sm text-slate-50 tracking-tight font-sans">NOUS</span>
                <span className="hidden xl:inline-block px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wider uppercase bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  Ultimate
                </span>
              </div>
              <span className="text-[10px] text-slate-400 block font-mono leading-none hidden lg:block">AI Codebase Intelligence</span>
            </div>
          </div>

          {/* Screen Switcher: Dashboard vs Architecture Graph */}
          <div className="flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5 ml-1 flex-shrink-0" role="tablist" aria-label="Workspace View">
            <button
              type="button"
              onClick={() => onNavigateScreen('dashboard')}
              aria-label="Overview Dashboard"
              title="Overview Dashboard"
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md transition cursor-pointer ${
                activeScreen === 'dashboard'
                  ? 'bg-cyan-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Overview</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateScreen('graph')}
              aria-label="Architecture Graph Canvas"
              title="Architecture Graph Canvas"
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md transition cursor-pointer ${
                activeScreen === 'graph'
                  ? 'bg-cyan-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Network className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Graph</span>
            </button>
          </div>

          {/* Switch / Change Repository */}
          <button
            onClick={() => onOpenGateway ? onOpenGateway() : setIsIngestModalOpen(true)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-600/20 hover:bg-cyan-600/30 border border-cyan-500/40 text-cyan-300 font-semibold transition flex-shrink-0"
            title="Switch codebase or load new repository"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Switch Repo...</span>
          </button>

          {/* View Mode Switcher (Visible when in Graph view) */}
          {activeScreen === 'graph' && (
            <div className="hidden 2xl:flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5">
              <button
                onClick={() => onViewModeChange('file')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
                  currentViewMode === 'file'
                    ? 'bg-slate-800 text-cyan-300 font-semibold border border-slate-700 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileCode className="w-3.5 h-3.5" />
                All Files
              </button>
              <button
                onClick={() => onViewModeChange('frontend')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
                  currentViewMode === 'frontend'
                    ? 'bg-slate-800 text-purple-300 font-semibold border border-slate-700 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Frontend
              </button>
              <button
                onClick={() => onViewModeChange('backend')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
                  currentViewMode === 'backend'
                    ? 'bg-slate-800 text-emerald-300 font-semibold border border-slate-700 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Boxes className="w-3.5 h-3.5" />
                Backend
              </button>
              <button
                onClick={() => onViewModeChange('module')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
                  currentViewMode === 'module'
                    ? 'bg-slate-800 text-cyan-300 font-semibold border border-slate-700 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Boxes className="w-3.5 h-3.5" />
                Modules
              </button>
              <button
                onClick={() => onViewModeChange('symbol')}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md transition ${
                  currentViewMode === 'symbol'
                    ? 'bg-slate-800 text-cyan-300 font-semibold border border-slate-700 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
                Call Graph
              </button>
            </div>
          )}
        </div>

        {/* Right Action Tools Toolbar */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0 font-mono">
          {/* Quick Search / DSL / Agentic Q&A (Ctrl+K) */}
          <button
            onClick={onOpenSearch}
            className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700/80 text-slate-200 hover:text-white hover:border-cyan-500/50 transition cursor-pointer"
            title="Hybrid Search, Code DSL & Agentic Q&A (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden md:inline text-slate-300">Search / DSL / Ask</span>
            <kbd className="hidden lg:inline-block px-1.5 py-0.5 rounded bg-slate-950 text-[9px] text-slate-400 border border-slate-800 font-mono">
              Ctrl+K
            </kbd>
          </button>

          {/* Context Compiler Studio */}
          {onOpenContextCompiler && (
            <button
              onClick={onOpenContextCompiler}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-500/35 text-cyan-200 hover:bg-cyan-500/25 hover:border-cyan-400/60 transition cursor-pointer"
              title="Context Compiler Studio — Token-Budgeted AI Agent Context Packs"
            >
              <Layers className="w-3.5 h-3.5 text-cyan-300" />
              <span className="hidden sm:inline font-semibold">Context</span>
            </button>
          )}

          {/* Repository Memory Vault */}
          {onOpenMemoryVault && (
            <button
              onClick={onOpenMemoryVault}
              className="hidden lg:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 hover:bg-amber-500/20 hover:border-amber-400/50 transition cursor-pointer"
              title="Repository Memory Vault (Architecture, ADRs, Bugs & Hotspots)"
            >
              <Bookmark className="w-3.5 h-3.5 text-amber-400" />
              <span>Memory</span>
            </button>
          )}

          {/* Autonomous Analysts Hub */}
          {onOpenAnalystsHub && (
            <button
              onClick={onOpenAnalystsHub}
              className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-200 hover:bg-emerald-500/20 hover:border-emerald-400/50 transition cursor-pointer"
              title="Autonomous Software Analysts Hub (5 Specialists)"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Analysts</span>
            </button>
          )}

          {/* MCP Agent Connect */}
          {onOpenMCPConnect && (
            <button
              onClick={onOpenMCPConnect}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-violet-500/15 border border-violet-500/35 text-violet-200 hover:bg-violet-500/25 hover:border-violet-400/60 transition cursor-pointer"
              title="Connect Claude Code, Cursor, VS Code & Gemini CLI via MCP"
            >
              <Plug className="w-3.5 h-3.5 text-violet-300" />
              <span className="hidden md:inline font-semibold">MCP</span>
            </button>
          )}

          {/* Architect AI */}
          {onOpenArchitectAI && (
            <button
              onClick={onOpenArchitectAI}
              className="hidden 2xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-cyan-300 hover:border-slate-700 transition cursor-pointer"
              title="Architect AI (Graph-RAG Architecture Explainer & Q&A)"
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span>Architect AI</span>
            </button>
          )}

          {/* Ripple Effect Simulator */}
          {onOpenRippleSimulator && (
            <button
              onClick={onOpenRippleSimulator}
              className="hidden 2xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-rose-300 hover:border-slate-700 transition cursor-pointer"
              title="Interactive Ripple Effect & Failure Cascade Simulator"
            >
              <Activity className="w-3.5 h-3.5 text-rose-400" />
              <span>Ripple</span>
            </button>
          )}

          {/* Tools Menu Dropdown */}
          <div className="relative" ref={toolsMenuRef}>
            <button
              onClick={() => setIsToolsDropdownOpen((prev) => !prev)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border transition ${
                isToolsDropdownOpen
                  ? 'bg-slate-800 border-cyan-500/50 text-cyan-300 shadow-sm'
                  : 'bg-slate-900 border-slate-800 text-slate-300 hover:text-slate-100 hover:border-slate-700'
              }`}
              title="More Architecture & Analysis Tools"
            >
              <Wrench className="w-3.5 h-3.5 text-purple-400" />
              <span>Tools</span>
              <ChevronDown
                className={`w-3 h-3 text-slate-400 transition-transform duration-150 ${
                  isToolsDropdownOpen ? 'rotate-180 text-cyan-400' : ''
                }`}
              />
            </button>

            {isToolsDropdownOpen && (
              <div className="absolute right-0 top-full mt-2 w-64 bg-slate-900/95 backdrop-blur-md border border-slate-800 rounded-xl shadow-2xl p-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150 font-sans text-xs">
                <div className="px-2.5 py-1.5 text-[10px] font-mono text-slate-500 uppercase tracking-wider font-semibold border-b border-slate-800/80 mb-1">
                  Architecture &amp; Diagnostics
                </div>

                <button
                  onClick={() => {
                    setIsToolsDropdownOpen(false);
                    onOpenSecurity();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group cursor-pointer"
                >
                  <div className="p-1 rounded-md bg-rose-500/10 text-rose-400">
                    <ShieldAlert className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-medium block text-slate-200 group-hover:text-rose-300">Security SAST Audit</span>
                    <span className="text-[10px] text-slate-500 block">Secrets, SQLi &amp; unsafe calls</span>
                  </div>
                </button>

                <button
                  onClick={() => {
                    setIsToolsDropdownOpen(false);
                    onOpenDatabase();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group cursor-pointer"
                >
                  <div className="p-1 rounded-md bg-blue-500/10 text-blue-400 group-hover:scale-105 transition">
                    <Database className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-medium block text-slate-200 group-hover:text-blue-300">Database Schema</span>
                    <span className="text-[10px] text-slate-500 block">ER diagrams & SQL models</span>
                  </div>
                </button>

                {onOpenArchaeology && (
                  <button
                    onClick={() => {
                      setIsToolsDropdownOpen(false);
                      onOpenArchaeology();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group"
                  >
                    <div className="p-1 rounded-md bg-amber-500/10 text-amber-400 group-hover:scale-105 transition">
                      <Compass className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-medium block text-slate-200 group-hover:text-amber-300">Code Archaeology</span>
                      <span className="text-[10px] text-slate-500 block">Origin intent & #HACK debt flags</span>
                    </div>
                  </button>
                )}

                <button
                  onClick={() => {
                    setIsToolsDropdownOpen(false);
                    onOpenFramework();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group"
                >
                  <div className="p-1 rounded-md bg-purple-500/10 text-purple-400 group-hover:scale-105 transition">
                    <Layers className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-medium block text-slate-200 group-hover:text-purple-300">Architecture Layers</span>
                    <span className="text-[10px] text-slate-500 block">Frontend & backend components</span>
                  </div>
                </button>

                <button
                  onClick={() => {
                    setIsToolsDropdownOpen(false);
                    onOpenSequence();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group"
                >
                  <div className="p-1 rounded-md bg-cyan-500/10 text-cyan-400 group-hover:scale-105 transition">
                    <Workflow className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-medium block text-slate-200 group-hover:text-cyan-300">Sequence Tracer</span>
                    <span className="text-[10px] text-slate-500 block">Visual call sequence flow</span>
                  </div>
                </button>

                <button
                  onClick={() => {
                    setIsToolsDropdownOpen(false);
                    onOpenRules();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group"
                >
                  <div className="p-1 rounded-md bg-emerald-500/10 text-emerald-400 group-hover:scale-105 transition">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-medium block text-slate-200 group-hover:text-emerald-300">Architecture Rules</span>
                    <span className="text-[10px] text-slate-500 block">Boundary & dependency rules</span>
                  </div>
                </button>

                <button
                  onClick={() => {
                    setIsToolsDropdownOpen(false);
                    onOpenClones();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group"
                >
                  <div className="p-1 rounded-md bg-amber-500/10 text-amber-400 group-hover:scale-105 transition">
                    <Files className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="font-medium block text-slate-200 group-hover:text-amber-300">AST Clones</span>
                    <span className="text-[10px] text-slate-500 block">Code duplication detector</span>
                  </div>
                </button>

                {onOpenExecutiveReport && (
                  <button
                    onClick={() => {
                      setIsToolsDropdownOpen(false);
                      onOpenExecutiveReport();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group border-t border-slate-800/80 pt-2"
                  >
                    <div className="p-1 rounded-md bg-emerald-500/10 text-emerald-400 group-hover:scale-105 transition">
                      <FileCheck2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-medium block text-slate-200 group-hover:text-emerald-300">Executive Audit Report</span>
                      <span className="text-[10px] text-slate-500 block">Health, SAST & debt summary</span>
                    </div>
                  </button>
                )}

                {onOpenExport && (
                  <button
                    onClick={() => {
                      setIsToolsDropdownOpen(false);
                      onOpenExport();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group border-t border-slate-800/80 pt-2"
                  >
                    <div className="p-1 rounded-md bg-cyan-500/10 text-cyan-400 group-hover:scale-105 transition">
                      <Share2 className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-medium block text-slate-200 group-hover:text-cyan-300">Export Diagram</span>
                      <span className="text-[10px] text-slate-500 block">PNG, SVG & Mermaid export</span>
                    </div>
                  </button>
                )}

                {onOpenPlatformDocs && (
                  <button
                    onClick={() => {
                      setIsToolsDropdownOpen(false);
                      onOpenPlatformDocs();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group border-t border-slate-800/80 pt-2"
                  >
                    <div className="p-1 rounded-md bg-indigo-500/10 text-indigo-400 group-hover:scale-105 transition">
                      <BookOpen className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-medium block text-slate-200 group-hover:text-indigo-300">Platform User Manual</span>
                      <span className="text-[10px] text-slate-500 block">Complete architecture & tool docs</span>
                    </div>
                  </button>
                )}

                {onOpenArchitectAI && (
                  <button
                    onClick={() => {
                      setIsToolsDropdownOpen(false);
                      onOpenArchitectAI();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group border-t border-slate-800/80 pt-2"
                  >
                    <div className="p-1 rounded-md bg-cyan-500/10 text-cyan-400 group-hover:scale-105 transition">
                      <Sparkles className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-medium block text-slate-200 group-hover:text-cyan-300">Architect AI Assistant</span>
                      <span className="text-[10px] text-slate-500 block">Grounded Q&A & sequence diagrams</span>
                    </div>
                  </button>
                )}

                {onOpenRippleSimulator && (
                  <button
                    onClick={() => {
                      setIsToolsDropdownOpen(false);
                      onOpenRippleSimulator();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group border-t border-slate-800/80 pt-2"
                  >
                    <div className="p-1 rounded-md bg-rose-500/10 text-rose-400 group-hover:scale-105 transition">
                      <Activity className="w-4 h-4" />
                    </div>
                    <div>
                      <span className="font-medium block text-slate-200 group-hover:text-rose-300">Ripple Effect Simulator</span>
                      <span className="text-[10px] text-slate-500 block">Cascading failure & contract risk</span>
                    </div>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Codebase Ingestion Modal Dialog */}
      <IngestModal
        isOpen={isIngestModalOpen}
        onClose={() => setIsIngestModalOpen(false)}
        onSuccess={() => {
          onRefreshGraph();
        }}
        samples={samples}
        currentRepoPath={currentRepoPath}
      />
    </>
  );
};
