import React, { useEffect, useRef, useState } from 'react';

/* ============================================================================
   shadcn/ui-inspired Button (Strict: zero gradients, uniform text-sm, tactile)
   ============================================================================ */

export type ButtonVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'tinted';
export type ButtonSize = 'sm' | 'md' | 'icon';

interface ShadcnButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  tintColor?: string;
  tintBg?: string;
}

export const ShadcnButton: React.FC<ShadcnButtonProps> = ({
  variant = 'default',
  size = 'md',
  tintColor,
  tintBg,
  className = '',
  style,
  disabled,
  children,
  ...rest
}) => {
  const sizeCls =
    size === 'sm'
      ? 'h-8 px-3 text-sm gap-1.5'
      : size === 'icon'
      ? 'h-9 w-9 p-0 justify-center'
      : 'h-10 px-4 text-sm gap-2';

  let variantStyle: React.CSSProperties = {};
  if (disabled) {
    variantStyle = {
      backgroundColor: 'var(--bg-surface-hover)',
      borderColor: 'var(--border-subtle)',
      color: 'var(--text-muted)',
    };
  } else if (variant === 'default') {
    variantStyle = {
      backgroundColor: 'var(--cta-bg)',
      borderColor: 'var(--cta-bg)',
      color: 'var(--cta-text)',
    };
  } else if (variant === 'secondary') {
    variantStyle = {
      backgroundColor: 'var(--bg-surface-hover)',
      borderColor: 'var(--border-default)',
      color: 'var(--text-primary)',
    };
  } else if (variant === 'outline') {
    variantStyle = {
      backgroundColor: 'var(--bg-surface)',
      borderColor: 'var(--border-default)',
      color: 'var(--text-primary)',
    };
  } else if (variant === 'tinted') {
    variantStyle = {
      backgroundColor: tintBg || 'var(--accent-primary-soft)',
      borderColor: tintColor || 'var(--accent-primary)',
      color: tintColor || 'var(--accent-primary)',
    };
  } else {
    variantStyle = {
      backgroundColor: 'transparent',
      borderColor: 'transparent',
      color: 'var(--text-secondary)',
    };
  }

  return (
    <button
      type={rest.type || 'button'}
      disabled={disabled}
      style={{ ...variantStyle, ...style }}
      className={`inline-flex items-center justify-center rounded-md border font-medium whitespace-nowrap transition-[background-color,border-color,color,transform] duration-150 ease-out active:scale-[0.98] disabled:active:scale-100 disabled:cursor-not-allowed cursor-pointer ${
        variant === 'outline' || variant === 'secondary'
          ? 'hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]'
          : variant === 'ghost'
          ? 'hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
          : 'hover:brightness-110'
      } ${sizeCls} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
};

/* ============================================================================
   ReactBits-inspired SpotlightCard (subtle cursor glow on flat neutral surface)
   ============================================================================ */

interface SpotlightCardProps {
  children: React.ReactNode;
  className?: string;
  spotlightColor?: string;
  style?: React.CSSProperties;
}

export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = '',
  spotlightColor = 'rgba(59, 130, 246, 0.08)',
  style,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [visible, setVisible] = useState(false);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-default)',
        ...style,
      }}
      className={`relative rounded-xl border overflow-hidden transition-colors duration-200 ${className}`}
    >
      <div
        aria-hidden="true"
        style={{
          opacity: visible ? 1 : 0,
          background: `radial-gradient(280px circle at ${pos.x}px ${pos.y}px, ${spotlightColor}, transparent 75%)`,
          transition: 'opacity 200ms ease-out',
        }}
        className="pointer-events-none absolute inset-0 z-0"
      />
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};

/* ============================================================================
   ReactBits-inspired FadeContent (staggered entrance wrapper)
   ============================================================================ */

interface FadeContentProps {
  children: React.ReactNode;
  delayMs?: number;
  className?: string;
}

export const FadeContent: React.FC<FadeContentProps> = ({
  children,
  delayMs = 0,
  className = '',
}) => (
  <div
    style={{ animationDelay: `${delayMs}ms` }}
    className={`nous-fade-up ${className}`}
  >
    {children}
  </div>
);

/* ============================================================================
   ReactBits-inspired CountUp (smooth numeric reveal with tabular-nums)
   ============================================================================ */

export const CountUp: React.FC<{ value?: number; fallback?: string }> = ({
  value,
  fallback = '—',
}) => {
  const [display, setDisplay] = useState<number>(value ?? 0);

  useEffect(() => {
    if (value === undefined || value === null) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setDisplay(value);
      return;
    }
    const start = 0;
    const duration = 420;
    const t0 = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(start + (value - start) * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  if (value === undefined || value === null) return <span>{fallback}</span>;
  return <span className="tabular-nums">{display.toLocaleString()}</span>;
};
