import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * One tooltip for the whole app. Any element with `data-tip="…"` gets the same
 * dark tooltip on hover and on keyboard focus; it hides on scroll and Escape.
 * Explanations live here, not as sentences on the screen.
 */
export function TooltipHost() {
  const [tip, setTip] = useState<{ text: string; left: number; top: number } | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const target = useRef<HTMLElement | null>(null);

  useEffect(() => {
    function show(el: HTMLElement) {
      target.current = el;
      setTip({ text: el.dataset.tip ?? '', left: -9999, top: -9999 });
    }
    function hide() {
      target.current = null;
      setTip(null);
    }
    function onOver(event: Event) {
      const el = (event.target as Element | null)?.closest?.<HTMLElement>('[data-tip]');
      if (el && el.dataset.tip) {
        if (el !== target.current) show(el);
      } else if (target.current) {
        hide();
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') hide();
    }
    document.addEventListener('pointerover', onOver);
    document.addEventListener('focusin', onOver);
    document.addEventListener('focusout', hide);
    document.addEventListener('scroll', hide, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerover', onOver);
      document.removeEventListener('focusin', onOver);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('scroll', hide, true);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  // Position after render, once the tooltip's own size is known; keep it in the viewport.
  useEffect(() => {
    const el = target.current;
    const box = ref.current;
    if (!tip || !el || !box || tip.left !== -9999) return;
    const r = el.getBoundingClientRect();
    const w = box.offsetWidth;
    const h = box.offsetHeight;
    const left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    const top = r.top - h - 8 < 8 ? r.bottom + 8 : r.top - h - 8;
    setTip({ text: tip.text, left, top });
  }, [tip]);

  if (!tip) return null;
  return createPortal(
    <div
      ref={ref}
      role="tooltip"
      className="pointer-events-none fixed z-[60] max-w-[18rem] rounded-[10px] bg-tip px-3 py-2 text-xs leading-snug text-white shadow-pop"
      style={{ left: tip.left, top: tip.top }}
    >
      {tip.text}
    </div>,
    document.body,
  );
}
