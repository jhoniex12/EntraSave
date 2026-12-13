import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Overlay rendered through a portal to document.body (CODING_STANDARDS.md §10):
 * never a fixed child of a transformed/overflow-hidden card. Closes on backdrop
 * click and Escape; labelled as a dialog.
 */
export function Modal({ title, subtitle, size = 'md', onClose, children }: { title: string; subtitle?: string; size?: 'md' | 'lg'; onClose: () => void; children: ReactNode }) {
  const dialog = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.getElementById('root');
    const previousFocus = document.activeElement;
    const wasInert = root?.inert ?? false;
    if (root) root.inert = true;
    if (!dialog.current?.contains(document.activeElement)) dialog.current?.focus({ preventScroll: true });
    return () => {
      if (root) root.inert = wasInert;
      if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[calc(100dvh-0.5rem)] w-full outline-none overflow-y-auto overscroll-contain rounded-t-2xl border border-line bg-card text-ink p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl sm:p-7 ${size === 'lg' ? 'max-w-lg' : 'max-w-md'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-5 flex items-start justify-between gap-2 border-b border-line pb-5">
          <div><h2 className="text-xl font-semibold tracking-tight text-ink">{title}</h2>{subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}</div>
          <button type="button" onClick={onClose} className="-mr-2 -mt-2 grid min-h-11 min-w-11 touch-manipulation place-items-center rounded-full text-muted hover:bg-soft hover:text-ink" aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}
