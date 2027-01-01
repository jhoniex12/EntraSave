import type { ReactNode } from 'react';

/** Each figure keeps the comparison neutral while the period is still in progress. */
export function KpiTile({ label, value, exact, tip, footer, breakdown, alt, icon, tone = 'neutral', className = '' }: {
  label: string;
  value: string;
  /** Exact value, shown in the tooltip when `value` is rounded. */
  exact?: string;
  tip?: string;
  footer?: ReactNode;
  /** Optional label/value rows under the footer (e.g. the balance held in each currency). */
  breakdown?: Array<{ key: string; label: string; value: string }>;
  /** A second figure for the same measure, e.g. including accounts shared with you. */
  alt?: { label: string; value: string; exact?: string; down?: boolean };
  icon: ReactNode;
  tone?: 'neutral' | 'down' | 'balance' | 'income' | 'expense';
  className?: string;
}) {
  const tipText = [exact, tip, alt && `${alt.label}: ${alt.exact ?? alt.value}`].filter(Boolean).join(' · ');
  const balance = tone === 'balance';
  const iconStyle = balance ? 'bg-on-forest/15'
    : tone === 'income' ? 'bg-chart/10 text-money'
    : tone === 'expense' ? 'bg-down/10 text-down'
    : 'bg-soft text-ink-2';
  return (
    <div
      tabIndex={tipText ? 0 : undefined}
      data-tip={tipText || undefined}
      className={`relative isolate min-w-0 overflow-hidden rounded-[20px] border border-line px-3.5 py-4 shadow-panel outline-none focus-visible:ring-2 focus-visible:ring-money/40 sm:px-4 sm:py-5 xl:px-5 ${balance ? 'bg-forest text-on-forest' : 'bg-card text-ink'} ${className}`}
    >
      {balance && (
        <svg aria-hidden="true" viewBox="0 0 160 96" className="absolute bottom-0 right-0 -z-10 w-40 stroke-current opacity-[.14]" fill="none">
          {Array.from({ length: 10 }, (_, i) => (
            <path key={i} transform={`translate(${i * 5} ${i * 4})`} d="M0 100C25 56 80 104 105 44Q122 8 166 6" />
          ))}
        </svg>
      )}
      <div className="flex items-center justify-between gap-1">
        <span className="truncate text-[13px] font-medium sm:text-sm">{label}</span>
        <span aria-hidden className={`grid size-7 shrink-0 place-items-center rounded-full sm:size-8 ${iconStyle}`}>{icon}</span>
      </div>
      <p className={`mt-2 truncate text-[21px] font-bold leading-tight tracking-[-0.04em] tnum sm:text-2xl xl:text-[28px] ${tone === 'down' ? 'text-down' : ''}`}>
        {value}
      </p>
      <div className={`mt-1 truncate text-xs tnum ${balance ? 'opacity-80' : 'text-muted'}`}>{footer ?? ' '}</div>
      {alt && (
        <p className={`mt-2 flex min-w-0 items-baseline justify-between gap-2 rounded-lg px-2 py-1 text-xs tnum ${balance ? 'bg-on-forest/10' : 'bg-soft'}`}>
          <span className={`truncate ${balance ? 'opacity-80' : 'text-muted'}`}>{alt.label}</span>
          <span className={`shrink-0 font-semibold ${alt.down && !balance ? 'text-down' : ''}`}>{alt.value}</span>
        </p>
      )}
      {breakdown && breakdown.length > 0 && (
        <ul className={`mt-3 space-y-1 border-t pt-2.5 text-xs tnum ${balance ? 'border-on-forest/20' : 'border-line'}`}>
          {breakdown.map((row) => (
            <li key={row.key} className="flex min-w-0 items-baseline justify-between gap-2">
              <span className={balance ? 'opacity-80' : 'text-muted'}>{row.label}</span>
              <span className="min-w-0 truncate font-semibold">{row.value}</span>
            </li>
          ))}
        </ul>
      )}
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
