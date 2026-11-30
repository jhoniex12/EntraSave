import type { ReactNode } from 'react';

/**
 * A report-only KPI card: label + monochrome icon square, the number, and one
 * baseline ("₱180,000 in Oct"). The explanation is the tooltip (`tip`), never a
 * sentence under the number. Colour only for a problem (`tone="down"`).
 */
export function KpiTile({ label, value, exact, tip, footer, icon, tone = 'neutral', className = '' }: {
  label: string;
  value: string;
  /** Exact value, shown in the tooltip when `value` is rounded. */
  exact?: string;
  tip?: string;
  footer?: ReactNode;
  icon: ReactNode;
  tone?: 'neutral' | 'down';
  className?: string;
}) {
  const tipText = [exact, tip].filter(Boolean).join(' · ');
  return (
    <div
      tabIndex={tipText ? 0 : undefined}
      data-tip={tipText || undefined}
      className={`min-w-0 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-card outline-none focus-visible:ring-2 focus-visible:ring-money/40 sm:px-5 sm:py-4 ${className}`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] text-ink-2 sm:text-[14px]">{label}</span>
        <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-soft text-muted">{icon}</span>
      </div>
      <p className={`mt-1.5 truncate text-[22px] font-semibold leading-tight tracking-[-0.03em] tnum sm:text-[26px] ${tone === 'down' ? 'text-down' : 'text-ink'}`}>
        {value}
      </p>
      <div className="mt-1 truncate text-[12px] text-muted tnum">{footer ?? ' '}</div>
    </div>
  );
}

const ICON = { viewBox: '0 0 24 24', className: 'h-4 w-4', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true } as const;
export const KpiIcons = {
  balance: <svg {...ICON}><path d="M4 7.5A1.5 1.5 0 0 1 5.5 6H16" /><path d="M4 7.5V16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4a2 2 0 0 0-2-2H6.2A2.2 2.2 0 0 1 4 7.8" /><circle cx="16.5" cy="13" r="1" fill="currentColor" stroke="none" /></svg>,
  income: <svg {...ICON}><path d="M12 19V5" /><path d="m6 11 6-6 6 6" /></svg>,
  expense: <svg {...ICON}><path d="M12 5v14" /><path d="m6 13 6 6 6-6" /></svg>,
  net: <svg {...ICON}><path d="M4 16l5-5 3 3 8-8" /></svg>,
  rate: <svg {...ICON}><path d="M18 6 6 18" /><circle cx="7.5" cy="7.5" r="2" /><circle cx="16.5" cy="16.5" r="2" /></svg>,
};
