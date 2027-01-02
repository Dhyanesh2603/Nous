import { useState } from 'react';
import {
  ArrowRight,
  Moon,
  Sun,
  Network,
  Layers,
  Bookmark,
  ShieldCheck,
  Plug,
} from 'lucide-react';
import type { SampleItem } from '../../types';
import type { NousTheme } from '../../hooks/useTheme';
import { IngestForm } from './IngestForm';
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

export function LandingIngestPortal({
  onIngestSuccess,
  samples,
  currentLoadedPath,
  onResumeSession,
  theme = 'dark',
  onToggleTheme,
}: LandingIngestPortalProps) {
  const [busy, setBusy] = useState(false);
  const repoName = currentLoadedPath?.split(/[/\\]/).filter(Boolean).pop();

  return (
    <div className="h-[100dvh] w-full flex flex-col overflow-y-auto bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Clean Top Bar */}
      <header
        style={{ borderColor: 'var(--border-subtle)' }}
        className="w-full border-b px-5 sm:px-8 h-14 flex items-center justify-between shrink-0"
      >
        <div className="flex items-center gap-2.5 text-sm font-semibold">
          <span
            style={{ backgroundColor: 'var(--domain-blue)', color: '#ffffff' }}
            className="flex size-7 items-center justify-center rounded-md font-mono text-xs font-bold"
          >
            N
          </span>
          <span>Nous</span>
          <span style={{ color: 'var(--border-strong)' }}>/</span>
          <span style={{ color: 'var(--text-secondary)' }} className="font-normal">
            Import Repository
          </span>
        </div>

        {onToggleTheme && (
          <ShadcnButton
            variant="outline"
            size="sm"
            aria-label={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? (
              <Sun className="size-4" style={{ color: 'var(--domain-amber)' }} />
            ) : (
              <Moon className="size-4" style={{ color: 'var(--domain-violet)' }} />
            )}
            <span>{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </ShadcnButton>
        )}
      </header>

      {/* Asymmetrical 7 / 5 Main Stage */}
      <main className="mx-auto w-full max-w-[1220px] flex-1 px-5 py-8 sm:px-8 sm:py-12">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left 7 Cols: Display Heading + Shared IngestForm inside SpotlightCard */}
          <FadeContent delayMs={0} className="space-y-6 lg:col-span-7">
            <div className="space-y-2.5">
              <h1 className="text-3xl font-semibold tracking-[-0.03em] leading-[1.12] sm:text-4xl">
                Analyze a repository into living intelligence.
              </h1>
              <p className="max-w-[58ch] text-sm leading-relaxed text-[var(--text-secondary)]">
                Map dependencies, search your codebase with hybrid retrieval, and prepare token-budgeted context for coding agents.
              </p>
            </div>

            <SpotlightCard spotlightColor="rgba(59, 130, 246, 0.08)">
              <section className="p-5 sm:p-6" aria-label="Repository intake">
                <IngestForm samples={samples} onSuccess={onIngestSuccess} onBusyChange={setBusy} />
              </section>
            </SpotlightCard>
          </FadeContent>

          {/* Right 5 Cols: Active Session Resume + Domain-Colored Capabilities */}
          <FadeContent delayMs={80} className="space-y-5 lg:col-span-5 lg:pt-4">
            {repoName && onResumeSession && (
              <SpotlightCard
                spotlightColor="rgba(16, 185, 129, 0.10)"
                style={{ borderLeftColor: 'var(--domain-emerald)' }}
                className="border-l-4"
              >
                <div className="space-y-3 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-mono text-sm font-semibold">{repoName}</span>
                    <span
                      style={{
                        backgroundColor: 'var(--domain-emerald-soft)',
                        color: 'var(--domain-emerald)',
                      }}
                      className="shrink-0 rounded px-2 py-0.5 text-xs font-medium"
                    >
                      Ready
                    </span>
                  </div>
                  {currentLoadedPath && (
                    <p title={currentLoadedPath} className="truncate font-mono text-xs text-[var(--text-muted)]">
                      {currentLoadedPath}
                    </p>
                  )}
                  <ShadcnButton
                    variant="tinted"
                    tintColor="var(--domain-emerald)"
                    tintBg="var(--domain-emerald-soft)"
                    disabled={busy}
                    onClick={onResumeSession}
                    className="w-full group"
                  >
                    <span className="truncate">Resume {repoName}</span>
                    <ArrowRight className="size-4 shrink-0 transition-transform group-hover:translate-x-0.5" />
                  </ShadcnButton>
                </div>
              </SpotlightCard>
            )}

            <SpotlightCard spotlightColor="rgba(139, 92, 246, 0.08)">
              <div className="space-y-1 p-5">
                <h2 className="pb-2 text-sm font-semibold">What Nous builds automatically</h2>
                <div style={{ borderColor: 'var(--border-subtle)' }} className="divide-y">
                  {CAPABILITIES.map((cap) => {
                    const Icon = cap.icon;
                    return (
                      <div
                        key={cap.title}
                        style={{ borderColor: 'var(--border-subtle)' }}
                        className="flex items-start gap-3 py-3"
                      >
                        <span
                          style={{ backgroundColor: cap.soft, color: cap.color }}
                          className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md"
                        >
                          <Icon className="size-4" />
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-sm font-medium">{cap.title}</div>
                          <p className="text-sm leading-snug text-[var(--text-secondary)]">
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
}
