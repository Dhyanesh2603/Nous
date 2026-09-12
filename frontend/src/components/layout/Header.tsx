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
      <header className="h-14 bg-slate-950 border-b border-slate-800 px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-2 sm:gap-4 select-none z-30 sticky top-0 font-mono text-xs w-full max-w-full">
        {/* Left: Brand & Main Navigation Toggle */}
        <div className="flex items-center gap-2 sm:gap-3 flex-shrink-0 min-w-0">
          <div
            onClick={() => onOpenGateway ? onOpenGateway() : onNavigateScreen('dashboard')}
            className="flex items-center gap-2 cursor-pointer group flex-shrink-0"
            title="Return to Ingestion Gateway / Home"
          >
            <div className="p-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 group-hover:scale-105 transition">
              <Brain className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-sm text-slate-100 tracking-tight font-sans">NOUS</span>
              <span className="text-[10px] text-cyan-400 block font-mono leading-none hidden lg:block">Software Intelligence</span>
            </div>
          </div>

          {/* Screen Switcher: Dashboard vs Architecture Graph */}
          <div className="flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5 ml-1 flex-shrink-0">
            <button
              onClick={() => onNavigateScreen('dashboard')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md transition ${
                activeScreen === 'dashboard'
                  ? 'bg-cyan-600 text-white font-semibold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Overview</span>
            </button>
            <button
              onClick={() => onNavigateScreen('graph')}
              className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-md transition ${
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
          {/* Quick Search (Ctrl+K) */}
          <button
            onClick={onOpenSearch}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-slate-100 hover:border-slate-700 transition"
            title="Search Codebase & Commands (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden md:inline">Search</span>
            <kbd className="hidden lg:inline-block px-1.5 py-0.5 rounded bg-slate-950 text-[9px] text-slate-400 border border-slate-800 font-mono">
              Ctrl+K
            </kbd>
          </button>

          {/* Architect AI */}
          {onOpenArchitectAI && (
            <button
              onClick={onOpenArchitectAI}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/20 hover:border-cyan-500/50 transition shadow-sm"
              title="Architect AI (Graph-RAG Architecture Explainer & Q&A)"
            >
              <Sparkles className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
              <span className="hidden sm:inline">Architect AI</span>
            </button>
          )}

          {/* Ripple Effect Simulator */}
          {onOpenRippleSimulator && (
            <button
              onClick={onOpenRippleSimulator}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 hover:bg-rose-500/20 hover:border-rose-500/50 transition shadow-sm"
              title="Interactive Ripple Effect & Failure Cascade Simulator"
            >
              <Activity className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
              <span className="hidden md:inline">Ripple Effect</span>
            </button>
          )}

          {/* Executive Audit Report - Visible on xl+ */}
          {onOpenExecutiveReport && (
            <button
              onClick={onOpenExecutiveReport}
              className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20 hover:border-emerald-500/50 transition"
              title="Executive Architecture & Security Audit Report"
            >
              <FileCheck2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Audit</span>
            </button>
          )}

          {/* Platform Documentation & User Manual - Visible on 2xl+ */}
          {onOpenPlatformDocs && (
            <button
              onClick={onOpenPlatformDocs}
              className="hidden 2xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 text-indigo-300 hover:bg-indigo-500/20 hover:border-indigo-500/50 transition"
              title="Open Platform Documentation & User Manual"
            >
              <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
              <span>Docs</span>
            </button>
          )}

          {/* Security Audit - Visible on 2xl+ */}
          <button
            onClick={onOpenSecurity}
            className="hidden 2xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-rose-300 hover:border-slate-700 transition"
            title="Security & Vulnerability Audit"
          >
            <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
            <span>Security</span>
          </button>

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
                  Architecture & Diagnostics
                </div>

                <button
                  onClick={() => {
                    setIsToolsDropdownOpen(false);
                    onOpenDatabase();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition text-left group"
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
