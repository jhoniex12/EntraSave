import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/**
 * Quiet visual primitives on the design tokens (tailwind.config.ts): white cards
 * with a hairline border, 14px base text, tabular numbers, colour only where it
 * means something.
 */

export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-[-0.04em] text-ink sm:text-[32px]">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export const primaryAction = 'inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-forest px-5 text-sm font-semibold text-on-forest transition hover:bg-forest/90 disabled:opacity-50';

/** A dashboard panel: title row (+ optional label/value and action), then content. */
export function Panel({ title, meta, action, value, children, className = '', bodyClassName = '' }: {
  title: string;
  /** One or two muted words beside the title, e.g. "Nov". */
  meta?: ReactNode;
  /** Right side of the title row: a link or a segmented control. */
  action?: ReactNode;
  /** The panel's takeaway as a number, under the title. */
  value?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section className={`h-full min-w-0 rounded-[20px] border border-line bg-card shadow-panel ${className}`}>
      <header className="flex flex-wrap items-start justify-between gap-2 px-4 pt-4 sm:px-5 sm:pt-5">
        <div className="min-w-0">
          <h2 className="flex items-baseline gap-2 text-lg font-semibold tracking-tight text-ink">
            <span className="truncate">{title}</span>
            {meta && <span className="shrink-0 text-[13px] font-normal tracking-normal text-muted">{meta}</span>}
          </h2>
          {value && <div className="mt-1">{value}</div>}
        </div>
        {action && <div className="flex shrink-0 items-center">{action}</div>}
      </header>
      <div className={`px-2 pb-3 pt-2 sm:px-3 ${bodyClassName}`}>{children}</div>
    </section>
  );
}

/** A quiet text link for panel actions ("All", "Edit"). */
export function PanelLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="inline-flex min-h-10 items-center rounded-full bg-money/5 px-3.5 text-[13px] font-semibold text-money hover:bg-money/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-money/40">
      {children}
    </Link>
  );
}

/** Slim 3px share bar along the bottom edge of a list row. */
export function ShareBar({ pct, tone = 'ink' }: { pct: number; tone?: 'ink' | 'money' }) {
  const fill = tone === 'money' ? 'bg-money opacity-70' : 'bg-ink-2 opacity-40';
  return (
    <span aria-hidden className="absolute inset-x-3 bottom-[5px] h-[3px] overflow-hidden rounded-full bg-line">
      <span
        className={`absolute inset-y-0 left-0 rounded-full transition-opacity group-hover:opacity-100 ${fill}`}
        style={{ width: `${Math.max(1.5, Math.min(100, pct))}%` }}
      />
    </span>
  );
}

/** Segmented control that shrinks (never scrolls) on narrow cards. */
export function Segmented<T extends string>({ value, options, onChange, label, size = 'md' }: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (value: T) => void;
  label: string;
  size?: 'sm' | 'md';
}) {
  const item = size === 'sm' ? 'min-h-10 px-2.5 text-[12px]' : 'min-h-10 px-3.5 text-[13px]';
  return (
    <div role="group" aria-label={label} className="flex min-w-0 rounded-xl bg-soft p-0.5">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          title={option.label}
          className={`min-w-0 flex-1 truncate rounded-lg font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-money/40 ${item} ${value === option.value ? 'bg-card text-ink shadow-panel' : 'text-muted hover:text-ink'}`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

/** Skeleton block the size of the content it stands in for. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <span aria-hidden className={`block animate-pulse rounded-lg bg-soft ${className}`} />;
}

/** Empty state: what will appear here, and how to get it. */
export function EmptyHint({ text, to, action }: { text: string; to: string; action: string }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <p className="text-[13px] text-muted">{text}</p>
      <Link to={to} className="text-[13px] font-medium text-money hover:underline">{action}</Link>
    </div>
  );
}
