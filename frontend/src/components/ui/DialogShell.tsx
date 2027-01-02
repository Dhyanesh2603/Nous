import React, { useLayoutEffect, useRef } from 'react';
import { X } from 'lucide-react';

interface DialogShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  headerActions?: React.ReactNode;
  maxWidthClass?: string;
  children: React.ReactNode;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
}

export const DialogShell: React.FC<DialogShellProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  headerActions,
  maxWidthClass = 'w-[min(92vw,72rem)]',
  children,
  initialFocusRef,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const focusOnOpen = useRef(initialFocusRef);
  focusOnOpen.current = initialFocusRef;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!isOpen || !dialog) return;
    const previousFocus = document.activeElement;
    dialog.showModal();
    focusOnOpen.current?.current?.focus();
    return () => {
      dialog.close();
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected &&
          (document.activeElement === document.body || dialog.contains(document.activeElement))) {
        previousFocus.focus();
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <dialog
      ref={dialogRef}
      className="nous-modal"
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Tab') return;
        const focusable = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
          'button, input, select, textarea, a[href], summary, [tabindex]',
        )).filter((element) => {
          if (element.tabIndex < 0 || element.matches(':disabled') ||
              !element.getClientRects().length || getComputedStyle(element).visibility === 'hidden') return false;
          const closedDetails = element.closest('details:not([open])');
          return !closedDetails || element.closest('summary')?.parentElement === closedDetails;
        });
        const first = focusable[0];
        const last = focusable.at(-1);
        if (event.shiftKey && document.activeElement === first && last) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last && first) {
          event.preventDefault();
          first.focus();
        }
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <div
        style={{
          backgroundColor: 'var(--bg-surface)',
          color: 'var(--text-primary)',
        }}
        className={`${maxWidthClass} max-h-[88dvh] flex flex-col rounded-lg overflow-hidden`}
      >
        <header
          style={{
            backgroundColor: 'var(--bg-shell)',
            borderColor: 'var(--border-subtle)',
          }}
          className="flex items-center justify-between gap-4 px-5 py-3.5 border-b shrink-0"
        >
          <div className="flex items-center gap-3 min-w-0">
            {icon && (
              <div
                style={{
                  backgroundColor: 'var(--accent-primary-soft)',
                  color: 'var(--accent-primary)',
                }}
                className="w-8 h-8 rounded-md flex items-center justify-center shrink-0"
              >
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <h2 className="text-sm font-semibold tracking-tight truncate">{title}</h2>
              {subtitle && (
                <p
                  style={{ color: 'var(--text-secondary)' }}
                  className="text-xs mt-0.5"
                >
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerActions}
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              style={{
                color: 'var(--text-secondary)',
                borderColor: 'var(--border-subtle)',
              }}
              className="p-1.5 rounded-md border hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>
      </div>
    </dialog>
  );
};
