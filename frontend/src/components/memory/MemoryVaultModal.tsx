import React, { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Loader2,
  FileCode,
  Tag,
  Cpu,
  Bug,
  Scale,
  Compass,
} from 'lucide-react';
import type { MemoryMineReport, MemoryRecord, MemoryType } from '../../types';
import {
  createMemory,
  deleteMemory,
  fetchMemories,
  mineRepositoryMemories,
  searchMemories,
} from '../../services/api';
import { UltimateModal } from '../common/UltimateModal';

interface MemoryVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const TYPE_META: Record<MemoryType, { label: string; color: string; icon: React.ComponentType<{ className?: string }> }> = {
  architecture: { label: 'Architecture', color: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/35', icon: Compass },
  decision: { label: 'Decision (ADR)', color: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/35', icon: Scale },
  bug: { label: 'Bug History', color: 'bg-rose-500/15 text-rose-300 border-rose-500/35', icon: Bug },
  development: { label: 'Development', color: 'bg-amber-500/15 text-amber-300 border-amber-500/35', icon: Cpu },
};

export const MemoryVaultModal: React.FC<MemoryVaultModalProps> = ({ isOpen, onClose }) => {
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [activeType, setActiveType] = useState<MemoryType | 'all'>('all');
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isMining, setIsMining] = useState(false);
  const [mineToast, setMineToast] = useState<MemoryMineReport | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add form state
  const [newType, setNewType] = useState<MemoryType>('decision');
  const [newTitle, setNewTitle] = useState('');
  const [newContent, setNewContent] = useState('');
  const [newRationale, setNewRationale] = useState('');
  const [newFiles, setNewFiles] = useState('');
  const [newSymbols, setNewSymbols] = useState('');
  const [newTags, setNewTags] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const reqIdRef = useRef(0);

  const loadMemories = async (typeFilter: MemoryType | 'all' = activeType, searchText: string = query) => {
    const reqId = ++reqIdRef.current;
    setIsLoading(true);
    setError(null);
    try {
      const trimmed = searchText.trim();
      if (trimmed) {
        const [searchRes, listRes] = await Promise.all([
          searchMemories(trimmed, {
            memory_type: typeFilter === 'all' ? undefined : typeFilter,
          }),
          fetchMemories(undefined),
        ]);
        if (reqId !== reqIdRef.current) return;
        setMemories(searchRes.results.map((r) => r.record));
        setCounts({ all: listRes.stats.total, ...listRes.stats.by_type });
      } else {
        const res = await fetchMemories(typeFilter === 'all' ? undefined : { memory_type: typeFilter });
        if (reqId !== reqIdRef.current) return;
        setMemories(res.memories);
        setCounts({ all: res.stats.total, ...res.stats.by_type });
      }
    } catch (err: any) {
      if (reqId !== reqIdRef.current) return;
      setError(err?.response?.data?.detail || 'Failed to load repository memories.');
    } finally {
      if (reqId === reqIdRef.current) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadMemories(activeType, query);
    }
  }, [isOpen, activeType]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    await loadMemories(activeType, query);
  };

  const handleMine = async () => {
    setIsMining(true);
    setError(null);
    try {
      const rep = await mineRepositoryMemories();
      setMineToast(rep);
      await loadMemories(activeType);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Auto-mining failed.');
    } finally {
      setIsMining(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newContent.trim()) return;
    setIsSaving(true);
    setError(null);
    try {
      await createMemory({
        memory_type: newType,
        title: newTitle.trim(),
        content: newContent.trim(),
        rationale: newRationale.trim() || undefined,
        linked_files: newFiles.split(',').map((s) => s.trim()).filter(Boolean),
        linked_symbols: newSymbols.split(',').map((s) => s.trim()).filter(Boolean),
        tags: newTags.split(',').map((s) => s.trim()).filter(Boolean),
      });
      setNewTitle('');
      setNewContent('');
      setNewRationale('');
      setNewFiles('');
      setNewSymbols('');
      setNewTags('');
      setShowAddForm(false);
      await loadMemories(activeType);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to save memory.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    const target = memories.find((m) => m.id === id);
    try {
      await deleteMemory(id);
      setMemories((prev) => prev.filter((m) => m.id !== id));
      setCounts((prev) => ({
        ...prev,
        all: Math.max(0, (prev.all || 1) - 1),
        ...(target
          ? { [target.memory_type]: Math.max(0, (prev[target.memory_type] || 1) - 1) }
          : {}),
      }));
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to delete memory.');
    }
  };

  return (
    <UltimateModal
      isOpen={isOpen}
      onClose={onClose}
      title="Repository Memory Vault"
      subtitle="Persistent Architecture, Decision (ADR), Bug & Hotspot memory injected into AI context packs"
      badge="Phase 8 · Long-Term Memory"
      icon={<Bookmark className="w-5 h-5 text-amber-400" />}
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleMine}
            disabled={isMining}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/35 hover:bg-amber-500/25 disabled:opacity-50 transition-colors cursor-pointer"
          >
            {isMining ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            Auto-Mine Repo
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Memory
          </button>
        </div>
      }
    >
      <div className="p-6 space-y-5">
        {mineToast && (
          <div className="flex items-center justify-between px-4 py-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/35 text-xs text-emerald-300">
            <span>
              Auto-mined <strong>{mineToast.added_count}</strong> new memories ({mineToast.skipped_existing} existing skipped · total {mineToast.total_memories}).
            </span>
            <button
              type="button"
              onClick={() => setMineToast(null)}
              className="text-emerald-400 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        )}

        {error && (
          <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-rose-300 text-xs">
            {error}
          </div>
        )}

        {/* Create Form */}
        {showAddForm && (
          <form onSubmit={handleCreate} className="p-4 rounded-xl bg-slate-900/90 border border-cyan-500/35 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Category</label>
                <select
                  value={newType}
                  onChange={(e) => setNewType(e.target.value as MemoryType)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100"
                >
                  <option value="architecture">Architecture Invariant</option>
                  <option value="decision">Decision (ADR)</option>
                  <option value="bug">Bug Root Cause & Fix</option>
                  <option value="development">Development Note</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-400 mb-1">Title</label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g. Authentication uses stateless JWT instead of OAuth2"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-400 mb-1">Memory Content</label>
              <textarea
                rows={2}
                required
                value={newContent}
                onChange={(e) => setNewContent(e.target.value)}
                placeholder="Describe the invariant, decision, or bug behavior..."
                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100"
              />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                type="text"
                value={newRationale}
                onChange={(e) => setNewRationale(e.target.value)}
                placeholder="Rationale / tradeoffs (optional)"
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200"
              />
              <input
                type="text"
                value={newFiles}
                onChange={(e) => setNewFiles(e.target.value)}
                placeholder="Linked files (comma-separated)"
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200"
              />
              <input
                type="text"
                value={newSymbols}
                onChange={(e) => setNewSymbols(e.target.value)}
                placeholder="Linked symbols (comma-separated)"
                className="bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs font-mono text-slate-200"
              />
            </div>
            <div className="flex items-center justify-between">
              <input
                type="text"
                value={newTags}
                onChange={(e) => setNewTags(e.target.value)}
                placeholder="Tags (comma-separated, e.g. auth, adr)"
                className="w-64 bg-slate-950 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="px-3 py-1.5 rounded-lg text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 cursor-pointer"
                >
                  {isSaving ? 'Saving...' : 'Save Memory'}
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Filter Bar + Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'architecture', 'decision', 'bug', 'development'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setActiveType(t)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  activeType === t
                    ? 'bg-slate-800 text-cyan-300 border-cyan-500/40'
                    : 'bg-slate-900/60 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                {t === 'all' ? 'All' : TYPE_META[t].label}
                <span className="ml-1.5 text-[10px] font-mono opacity-75">{counts[t] ?? 0}</span>
              </button>
            ))}
          </div>

          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search decisions, bugs, hotspots..."
                className="pl-8 pr-3 py-1.5 bg-slate-950 border border-slate-800 rounded-lg text-xs text-slate-200 w-64 focus:outline-none focus:border-cyan-500"
              />
            </div>
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 text-slate-200 hover:bg-slate-700 cursor-pointer"
            >
              Search
            </button>
          </form>
        </div>

        {/* Memory Cards */}
        {isLoading ? (
          <div className="flex items-center justify-center py-12 text-slate-400 text-sm gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-400" /> Loading memory vault...
          </div>
        ) : memories.length === 0 ? (
          <div className="text-center py-12 px-6 rounded-xl bg-slate-900/50 border border-dashed border-slate-800">
            <Bookmark className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-300">No memories stored yet</p>
            <p className="text-xs text-slate-500 mt-1">
              Click <strong>Auto-Mine Repo</strong> to extract Git hotspots, legacy safety flags, and dependency cycles, or add an architectural decision manually.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {memories.map((mem) => {
              const meta = TYPE_META[mem.memory_type];
              const Icon = meta.icon;
              return (
                <article
                  key={mem.id}
                  className="p-4 rounded-xl bg-slate-900/75 border border-slate-800/90 hover:border-slate-700 transition-colors flex flex-col gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border ${meta.color}`}>
                        <Icon className="w-3 h-3" /> {meta.label}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-400">
                        {mem.source}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(mem.id)}
                      aria-label={`Delete ${mem.title}`}
                      className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <h2 className="text-sm font-bold text-slate-100 leading-snug">{mem.title}</h2>
                  <p className="text-xs text-slate-300 leading-relaxed">{mem.content}</p>
                  {mem.rationale && (
                    <p className="text-[11px] text-slate-400 italic border-l-2 border-slate-700 pl-2.5">
                      {mem.rationale}
                    </p>
                  )}

                  {(mem.linked_files.length > 0 || mem.linked_symbols.length > 0 || mem.tags.length > 0) && (
                    <div className="flex flex-wrap gap-1.5 pt-1 border-t border-slate-800/80">
                      {mem.linked_files.slice(0, 3).map((f) => (
                        <span key={f} className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded bg-slate-950 text-cyan-300 border border-slate-800">
                          <FileCode className="w-2.5 h-2.5" /> {f}
                        </span>
                      ))}
                      {mem.linked_symbols.slice(0, 3).map((s) => (
                        <span key={s} className="text-[10px] font-mono px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/30">
                          {s}
                        </span>
                      ))}
                      {mem.tags.slice(0, 4).map((t) => (
                        <span key={t} className="inline-flex items-center gap-0.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-400">
                          <Tag className="w-2.5 h-2.5" /> {t}
                        </span>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>
    </UltimateModal>
  );
};
