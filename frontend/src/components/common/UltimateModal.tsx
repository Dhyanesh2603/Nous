import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

interface UltimateModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  badge?: string;
  icon?: React.ReactNode;
  headerActions?: React.ReactNode;
  widthClass?: string;
  children: React.ReactNode;
}

/**
 * Accessible native <dialog> modal wrapper following modern web dialog best practices:
 * - Native showModal() top-layer rendering, focus containment, Esc dismissal, and ::backdrop
 * - closedby="any" with pointerdown/pointerup bounding-box fallback for Safari
 * - No redundant role="dialog" or aria-modal attributes
 */
export const UltimateModal: React.FC<UltimateModalProps> = ({
  isOpen,
  onClose,
  title,
  subtitle,
  badge,
  icon,
  headerActions,
  widthClass = 'w-[92vw] max-w-6xl',
  children,
}) => {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pressedOutsideRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (isOpen && !dlg.open) {
      dlg.showModal();
    } else if (!isOpen && dlg.open) {
      dlg.close();
    }
  }, [isOpen]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    const handleClose = () => {
      dlg.returnValue = '';
      onCloseRef.current();
    };
    dlg.addEventListener('close', handleClose);
    return () => dlg.removeEventListener('close', handleClose);
  }, []);

  const isOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dlg = dialogRef.current;
    if (!dlg) return false;
    const r = dlg.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    pressedOutsideRef.current = isOutside(e);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDialogElement>) => {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    if (pressedOutsideRef.current && isOutside(e)) {
      dialogRef.current?.close();
    }
    pressedOutsideRef.current = false;
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
      {...({ closedby: 'any' } as any)}
      className={`nous-modal ${widthClass} max-h-[90vh] shadow-2xl shadow-black/70`}
    >
      <div className="flex flex-col max-h-[90vh] bg-slate-950/95 backdrop-blur-xl rounded-2xl overflow-hidden border border-slate-800/90">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-b border-slate-800/80 bg-gradient-to-r from-slate-950 via-slate-900/80 to-slate-950 shrink-0">
          <div className="flex items-center gap-3.5 min-w-[260px] flex-1">
            {icon && (
              <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700/80 flex items-center justify-center shrink-0 shadow-inner">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 id={titleId} className="text-base font-bold text-slate-50 tracking-tight">
                  {title}
                </h1>
                {badge && (
                  <span className="px-2 py-0.5 text-[10px] font-mono font-semibold uppercase tracking-wider rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 whitespace-nowrap">
                    {badge}
                  </span>
                )}
              </div>
              {subtitle && (
                <p className="text-xs text-slate-400 mt-0.5 line-clamp-2">{subtitle}</p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {headerActions}
            <button
              type="button"
              onClick={() => dialogRef.current?.close()}
              aria-label={`Close ${title}`}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/90 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex-1 overflow-y-auto min-h-0">{children}</div>
      </div>
    </dialog>
  );
};
