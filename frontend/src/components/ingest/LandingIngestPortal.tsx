import { useState } from 'react';
import { ArrowRight, Moon, Sun } from 'lucide-react';
import type { SampleItem } from '../../types';
import type { NousTheme } from '../../hooks/useTheme';
import { IngestForm } from './IngestForm';

interface LandingIngestPortalProps {
  onIngestSuccess: () => void;
  samples: SampleItem[];
  currentLoadedPath?: string | null;
  onResumeSession?: () => void;
  theme?: NousTheme;
  onToggleTheme?: () => void;
}

export function LandingIngestPortal({
  onIngestSuccess, samples, currentLoadedPath, onResumeSession, theme = 'dark', onToggleTheme,
}: LandingIngestPortalProps) {
  const [busy, setBusy] = useState(false);
  const repoName = currentLoadedPath?.split(/[/\\\\]/).filter(Boolean).pop();

  return (
    <div className="h-full min-h-0 w-full flex-1 overflow-y-auto bg-[var(--bg-canvas)]">
      <div className="mx-auto max-w-2xl space-y-6 px-4 py-5 sm:px-6 sm:py-10">
        <header className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold">
            <span className="flex size-7 items-center justify-center rounded-md bg-[var(--text-primary)] text-xs text-[var(--text-inverse)]">N</span>
            Nous
          </div>
          {onToggleTheme && (
            <button type="button" className="nous-button min-w-10"
              aria-label={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
              onClick={onToggleTheme}
            >
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
          )}
        </header>
        <div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Analyze a repository</h1>
          <p className="mt-2 text-sm text-[var(--text-secondary)]">
            Map dependencies, search your codebase, and prepare context for coding agents.
          </p>
        </div>
        <section className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 sm:p-6" aria-label="Repository intake">
          <IngestForm samples={samples} onSuccess={onIngestSuccess} onBusyChange={setBusy} />
        </section>
        {repoName && onResumeSession && (
          <button type="button" disabled={busy} onClick={onResumeSession} title={currentLoadedPath ?? undefined} className="nous-button max-w-full">
            <span className="min-w-0 truncate">Resume {repoName}</span>
            <ArrowRight className="size-4 shrink-0" />
          </button>
        )}
      </div>
    </div>
  );
}
