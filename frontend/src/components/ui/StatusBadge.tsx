import React from 'react';

export type BadgeTone = 'pass' | 'warn' | 'block' | 'info' | 'neutral' | 'accent' | 'live';

interface StatusBadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
  mono?: boolean;
}

const TONE_STYLES: Record<BadgeTone, React.CSSProperties> = {
  pass: {
    color: 'var(--status-pass)',
    backgroundColor: 'var(--status-pass-bg)',
    borderColor: 'color-mix(in srgb, var(--status-pass) 30%, transparent)',
  },
  warn: {
    color: 'var(--status-warn)',
    backgroundColor: 'var(--status-warn-bg)',
    borderColor: 'color-mix(in srgb, var(--status-warn) 30%, transparent)',
  },
  block: {
    color: 'var(--status-block)',
    backgroundColor: 'var(--status-block-bg)',
    borderColor: 'color-mix(in srgb, var(--status-block) 30%, transparent)',
  },
  info: {
    color: 'var(--status-info)',
    backgroundColor: 'var(--status-info-bg)',
    borderColor: 'color-mix(in srgb, var(--status-info) 30%, transparent)',
  },
  accent: {
    color: 'var(--accent-primary)',
    backgroundColor: 'var(--accent-primary-soft)',
    borderColor: 'color-mix(in srgb, var(--accent-primary) 35%, transparent)',
  },
  live: {
    color: 'var(--accent-live)',
    backgroundColor: 'var(--accent-live-soft)',
    borderColor: 'color-mix(in srgb, var(--accent-live) 35%, transparent)',
  },
  neutral: {
    color: 'var(--text-secondary)',
    backgroundColor: 'var(--bg-inset)',
    borderColor: 'var(--border-subtle)',
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  tone = 'neutral',
  children,
  className = '',
  mono = true,
}) => {
  return (
    <span
      style={TONE_STYLES[tone]}
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[11px] font-medium leading-4 whitespace-nowrap ${
        mono ? 'font-mono' : ''
      } ${className}`}
    >
      {children}
    </span>
  );
};
