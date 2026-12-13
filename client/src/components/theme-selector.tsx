import { useEffect, useRef, useState } from 'react';
import { applyTheme, readStoredTheme, storeTheme, THEME_OPTIONS, type Theme } from '@/lib/theme';

/**
 * Colour-theme picker (System / Light / Dark). A native <details> dropdown;
 * the choice is persisted to localStorage and applied instantly, and "System"
 * tracks the OS preference live.
 */
export function ThemeSelector() {
  const [theme, setTheme] = useState<Theme>('system');
  const detailsRef = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const initial = readStoredTheme();
    setTheme(initial);
    applyTheme(initial);

    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const syncSystem = () => {
      if (readStoredTheme() === 'system') applyTheme('system');
    };
    media.addEventListener('change', syncSystem);
    return () => media.removeEventListener('change', syncSystem);
  }, []);

  // Close the dropdown when clicking outside it.
  useEffect(() => {
    function onDocClick(e: MouseEvent) {
      if (detailsRef.current && !detailsRef.current.contains(e.target as Node)) {
        detailsRef.current.removeAttribute('open');
      }
    }
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  function choose(next: Theme): void {
    storeTheme(next);
    setTheme(next);
    detailsRef.current?.removeAttribute('open');
  }

  const selected = THEME_OPTIONS.find((option) => option.value === theme);
  const selectedLabel = selected?.label ?? 'System';

  return (
    <details ref={detailsRef} className="group relative" onKeyDown={e => { if (e.key === 'Escape') detailsRef.current?.removeAttribute('open'); }}>
      <summary
        className="grid size-11 cursor-pointer list-none place-items-center rounded-full text-ink-2 transition hover:bg-money/10 hover:text-money [&::-webkit-details-marker]:hidden"
        aria-label={`Colour theme: ${selectedLabel}`}
        title={`Colour theme: ${selectedLabel}`}
      >
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" className="size-5">
          <g className="dark:hidden">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5" />
          </g>
          <path className="hidden dark:block" d="M21 13a9 9 0 0 1-10-10 9 9 0 1 0 10 10Z" />
        </svg>
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-44 overflow-hidden rounded-xl border border-neutral-200 bg-white p-1.5 shadow-xl dark:border-neutral-700 dark:bg-neutral-900">
        {THEME_OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => choose(option.value)}
            className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition ${
              theme === option.value
                ? 'bg-emerald-50 font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-200'
                : 'text-neutral-600 hover:bg-neutral-50 dark:text-neutral-300 dark:hover:bg-neutral-800'
            }`}
          >
            <span className="w-5 text-center text-base" aria-hidden="true">{option.icon}</span>
            <span>{option.label}</span>
            {theme === option.value && <span className="ml-auto text-emerald-600" aria-label="Selected">✓</span>}
          </button>
        ))}
      </div>
    </details>
  );
}
