import React from 'react';

interface MetricCardProps {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon?: React.ReactNode;
  accent?: 'default' | 'primary' | 'live' | 'pass' | 'warn' | 'block';
  onClick?: () => void;
}

const ACCENT_COLOR: Record<NonNullable<MetricCardProps['accent']>, string> = {
  default: 'var(--text-primary)',
  primary: 'var(--accent-primary)',
  live: 'var(--accent-live)',
  pass: 'var(--status-pass)',
  warn: 'var(--status-warn)',
  block: 'var(--status-block)',
};

export const MetricCard: React.FC<MetricCardProps> = ({
  label,
  value,
  hint,
  icon,
  accent = 'default',
  onClick,
}) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
      className={`w-full text-left p-4 rounded-lg border transition-colors ${
        onClick ? 'cursor-pointer hover:border-[var(--border-strong)]' : ''
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          style={{ color: 'var(--text-muted)' }}
          className="text-[11px] font-medium uppercase tracking-wider"
        >
          {label}
        </span>
        {icon && <span style={{ color: 'var(--text-muted)' }}>{icon}</span>}
      </div>
      <div
        style={{ color: ACCENT_COLOR[accent] }}
        className="mt-2 text-2xl font-mono font-semibold tabular-nums tracking-tight"
      >
        {value}
      </div>
      {hint && (
        <div
          style={{ color: 'var(--text-secondary)' }}
          className="mt-1 text-xs truncate"
        >
          {hint}
        </div>
      )}
    </Tag>
  );
};
