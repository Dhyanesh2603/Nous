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
import { StatusBadge } from '../ui/StatusBadge';

interface MemoryVaultModalProps {
  isOpen: boolean;
  onClose: () => void;
  inline?: boolean;
}

const TYPE_META: Record<
  MemoryType,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  architecture: { label: 'Architecture', icon: Compass },
  decision: { label: 'Decision (ADR)', icon: Scale },
  bug: { label: 'Bug History', icon: Bug },
  development: { label: 'Development', icon: Cpu },
};

export const MemoryVaultModal: React.FC<MemoryVaultModalProps> = ({
  isOpen,
  onClose,
  inline = false,
}) => {
  const [memories, setMemories] = useState<MemoryRecord[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [activeType, setActiveType] = useState<MemoryType | 'all'>('all');
  const [query, setQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isMining, setIsMining] = useState(false);
  const [mineToast, setMineToast] = useState<MemoryMineReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [formType, setFormType] = useState<MemoryType>('decision');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [rationale, setRationale] = useState('');
  const [linkedFiles, setLinkedFiles] = useState('');
  const [tags, setTags] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const reqIdRef = useRef(0);

  const loadMemories = async (typeFilter: MemoryType | 'all' = activeType, q: string = query) => {
    const reqId = ++reqIdRef.current;
    setIsLoading(true);
    setError(null);
    try {
      if (q.trim()) {
        const res = await searchMemories(q.trim(), {
          memory_type: typeFilter === 'all' ? undefined : typeFilter,
          limit: 40,
        });
        if (reqId !== reqIdRef.current) return;
        setMemories(res.results.map((h) => h.record));
      } else {
        const res = await fetchMemories(
          typeFilter === 'all' ? undefined : { memory_type: typeFilter }
        );
        if (reqId !== reqIdRef.current) return;
        setMemories(res.memories);
        setCounts({ all: res.stats.total, ...res.stats.by_type });
      }
    } catch (err: any) {
      if (reqId !== reqIdRef.current) return;
      setError(err?.response?.data?.detail || 'Failed to load repository memories.');
    } finally {
      if (reqId === reqIdRef.current) setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) loadMemories(activeType, query);
  }, [isOpen, activeType]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadMemories(activeType, query);
  };

  const handleMine = async () => {
    setIsMining(true);
    setError(null);
    try {
      const report = await mineRepositoryMemories();
      setMineToast(report);
      await loadMemories(activeType, query);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to mine repository memories.');
    } finally {
      setIsMining(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !content.trim()) return;
    setIsSaving(true);
    setError(null);
    try {
      await createMemory({
        memory_type: formType,
        title: title.trim(),
        content: content.trim(),
        rationale: rationale.trim() || undefined,
        linked_files: linkedFiles
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        tags: tags
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setTitle('');
      setContent('');
      setRationale('');
      setLinkedFiles('');
      setTags('');
      setShowForm(false);
      await loadMemories(activeType, query);
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to save memory.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (rec: MemoryRecord) => {
    try {
      await deleteMemory(rec.id);
      setMemories((prev) => prev.filter((m) => m.id !== rec.id));
      setCounts((prev) => ({
        ...prev,
        all: Math.max(0, (prev.all ?? 1) - 1),
        [rec.memory_type]: Math.max(0, (prev[rec.memory_type] ?? 1) - 1),
      }));
    } catch (err: any) {
      setError(err?.response?.data?.detail || 'Failed to delete memory.');
    }
  };

  return (
    <UltimateModal
      isOpen={isOpen}
      onClose={onClose}
      inline={inline}
      title="Repository Memory Vault"
      subtitle="Persistent architectural decisions, bug history, and development knowledge for humans & AI agents"
      badge="Long-Term Memory"
      icon={<Bookmark className="w-4 h-4" />}
      headerActions={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleMine}
            disabled={isMining}
            style={{
              backgroundColor: 'var(--bg-inset)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-primary)',
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border text-xs font-medium disabled:opacity-50 cursor-pointer"
          >
            {isMining ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
            )}
            {isMining ? 'Mining...' : 'Auto-Mine Repo'}
          </button>
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            style={{
              backgroundColor: 'var(--accent-primary)',
              color: 'var(--text-inverse)',
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {showForm ? 'Cancel' : 'New Memory'}
          </button>
        </div>
      }
    >
      {/* Asymmetrical 3 / 9 Master-Detail Layout */}
      <div className="max-w-[1400px] mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 3 cols: Vertical Category Index */}
        <aside className="lg:col-span-3 space-y-1.5 lg:sticky lg:top-6">
          <div
            style={{ color: 'var(--text-muted)' }}
            className="px-2 pb-1 text-[10px] font-mono uppercase tracking-wider"
          >
            Categories
          </div>
          {(['all', 'architecture', 'decision', 'bug', 'development'] as const).map((t) => {
            const active = activeType === t;
            const label = t === 'all' ? 'All Memories' : TYPE_META[t].label;
            const count = counts[t] ?? 0;
            return (
              <button
                key={t}
                type="button"
                onClick={() => setActiveType(t)}
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'transparent',
                  borderColor: active ? 'var(--accent-primary)' : 'transparent',
                  color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
                className="w-full px-3 py-2 rounded-md border text-xs font-medium flex items-center justify-between hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <span>{label}</span>
                <span className="font-mono text-[11px] opacity-80">{count}</span>
              </button>
            );
          })}
        </aside>

        {/* Right 9 cols: Search + Create Form + Memory Ledger */}
        <div className="lg:col-span-9 space-y-4">
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <div className="relative flex-1">
              <Search
                className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search memories (e.g. Why JWT instead of OAuth, circular dependency)..."
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
                className="w-full pl-9 pr-3 py-2 rounded-md border text-xs focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>
            <button
              type="submit"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
              className="px-4 py-2 rounded-md border text-xs font-medium hover:border-[var(--border-strong)] cursor-pointer"
            >
              Search
            </button>
          </form>

          {mineToast && (
            <div
              style={{
                backgroundColor: 'var(--status-pass-bg)',
                borderColor: 'var(--status-pass)',
                color: 'var(--status-pass)',
              }}
              className="p-3 rounded-md border text-xs flex items-center justify-between"
            >
              <span>
                Auto-Mined {mineToast.added_count} new memories ({mineToast.skipped_existing} already stored)
              </span>
              <button
                type="button"
                onClick={() => setMineToast(null)}
                className="underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {error && (
            <div
              style={{
                backgroundColor: 'var(--status-block-bg)',
                borderColor: 'var(--status-block)',
                color: 'var(--status-block)',
              }}
              className="p-3 rounded-md border text-xs"
            >
              {error}
            </div>
          )}

          {showForm && (
            <form
              onSubmit={handleCreate}
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-default)',
              }}
              className="p-4 rounded-lg border space-y-3"
            >
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <select
                  value={formType}
                  onChange={(e) => setFormType(e.target.value as MemoryType)}
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                  className="sm:col-span-4 rounded-md border px-3 py-2 text-xs"
                >
                  <option value="architecture">Architecture Memory</option>
                  <option value="decision">Decision (ADR)</option>
                  <option value="bug">Bug History</option>
                  <option value="development">Development Note</option>
                </select>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Title (e.g. Use HS256 JWT for stateless auth)"
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                  className="sm:col-span-8 rounded-md border px-3 py-2 text-xs focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

              <textarea
                rows={3}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Describe the architectural rule, decision, or bug root cause..."
                style={{
                  backgroundColor: 'var(--bg-inset)',
                  borderColor: 'var(--border-default)',
                  color: 'var(--text-primary)',
                }}
                className="w-full rounded-md border px-3 py-2 text-xs focus:outline-none focus:border-[var(--accent-primary)]"
              />

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                  placeholder="Rationale (optional)"
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                  className="rounded-md border px-3 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={linkedFiles}
                  onChange={(e) => setLinkedFiles(e.target.value)}
                  placeholder="Linked files (comma-separated)"
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                  className="rounded-md border px-3 py-1.5 text-xs font-mono"
                />
                <input
                  type="text"
                  value={tags}
                  onChange={(e) => setTags(e.target.value)}
                  placeholder="Tags (comma-separated)"
                  style={{
                    backgroundColor: 'var(--bg-inset)',
                    borderColor: 'var(--border-default)',
                    color: 'var(--text-primary)',
                  }}
                  className="rounded-md border px-3 py-1.5 text-xs font-mono"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isSaving}
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: 'var(--text-inverse)',
                  }}
                  className="px-4 py-1.5 rounded-md text-xs font-semibold disabled:opacity-50 cursor-pointer"
                >
                  {isSaving ? 'Saving...' : 'Save Memory'}
                </button>
              </div>
            </form>
          )}

          {isLoading ? (
            <div style={{ color: 'var(--text-muted)' }} className="p-8 text-center text-xs">
              Loading memories...
            </div>
          ) : memories.length === 0 ? (
            <div
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
              className="p-8 rounded-lg border text-xs"
            >
              No memories found. Click <strong>Auto-Mine Repo</strong> to extract architectural insights or create one manually.
            </div>
          ) : (
            <div className="space-y-2.5">
              {memories.map((m) => (
                <article
                  key={m.id}
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                  className="p-4 rounded-lg border flex items-start justify-between gap-4"
                >
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <StatusBadge tone="accent">{TYPE_META[m.memory_type].label}</StatusBadge>
                      <h3 className="text-xs font-semibold">{m.title}</h3>
                    </div>
                    <p style={{ color: 'var(--text-secondary)' }} className="text-xs leading-relaxed">
                      {m.content}
                    </p>
                    {m.rationale && (
                      <p style={{ color: 'var(--text-muted)' }} className="text-[11px] italic">
                        Why: {m.rationale}
                      </p>
                    )}
                    {(m.linked_files.length > 0 || m.tags.length > 0) && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        {m.linked_files.map((f) => (
                          <span
                            key={f}
                            style={{
                              backgroundColor: 'var(--bg-inset)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-mono"
                          >
                            <FileCode className="w-3 h-3" />
                            {f}
                          </span>
                        ))}
                        {m.tags.map((tg) => (
                          <span
                            key={tg}
                            style={{ color: 'var(--text-muted)' }}
                            className="inline-flex items-center gap-0.5 text-[10px] font-mono"
                          >
                            <Tag className="w-2.5 h-2.5" />
                            {tg}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDelete(m)}
                    title="Delete memory"
                    style={{ color: 'var(--text-muted)' }}
                    className="p-1.5 rounded hover:text-[var(--status-block)] transition-colors shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </UltimateModal>
  );
};
