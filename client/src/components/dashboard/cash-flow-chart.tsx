import { Link } from 'react-router-dom';
import type { DashboardMonthDTO } from '@/lib/types';
import { formatMoney, formatMoneyCompact, formatSignedMoney, localMonthKey } from '@/lib/format';
import { EmptyHint, Panel } from '@/components/ui';

/** 0 and evenly spaced round ticks covering max (steps of 1, 2, 2.5 or 5 × 10ⁿ). */
function niceTicks(max: number, count = 4): number[] {
  if (!(max > 0)) return [0, 1];
  const raw = max / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? raw;
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => Number((i * step).toFixed(10)));
}

/**
 * Income vs expenses per month (of one year, or of a short history) or per year
 * (of a long one). Pastel bars with a solid cap: income in the money hue,
 * expenses in neutral ink (spending isn't a problem by itself). The current,
 * unfinished period is drawn dashed. Each column opens that period's
 * transactions; the tooltip leads with its net.
 */
export function CashFlowChart({ bars, unit, meta, currency, accountId = '' }: {
  bars: DashboardMonthDTO[];
  /** What one bar covers; keys are "YYYY-MM" or "YYYY". */
  unit: 'month' | 'year';
  /** What the chart covers, next to the title. */
  meta: string;
  currency: string;
  accountId?: string;
}) {
  const currentKey = unit === 'year' ? localMonthKey().slice(0, 4) : localMonthKey();
  // Months of more than one year: January carries the year on the axis.
  const spansYears = unit === 'month' && new Set(bars.map((m) => m.key.slice(0, 4))).size > 1;
  const fullLabel = (m: DashboardMonthDTO) => (unit === 'month' ? `${m.label} ${m.key.slice(0, 4)}` : m.label);
  const axisLabel = (m: DashboardMonthDTO) => {
    if (unit === 'year') return m.label;
    return spansYears && m.key.endsWith('-01') ? m.key.slice(0, 4) : m.label;
  };
  // A crowded axis labels every second bar: on phones from 8 bars, elsewhere from
  // 13 months. Counted so that January, or the latest year, keeps its label.
  const labelVisibility = (m: DashboardMonthDTO, index: number) => {
    const skipped = unit === 'month' ? Number(m.key.slice(5)) % 2 === 0 : (bars.length - 1 - index) % 2 === 1;
    if (!skipped || bars.length < 8) return '';
    return bars.length > 12 ? 'invisible' : 'invisible sm:visible';
  };
  const periodQuery = (m: DashboardMonthDTO) => {
    if (unit === 'month') return `month=${m.key}`;
    // The oldest entry of a very long history ("To 2015") covers several years.
    return m.label === m.key ? `month=${m.key}-01&period=year` : 'period=all';
  };
  const ticks = niceTicks(Math.max(0, ...bars.flatMap((m) => [Number(m.income), Number(m.expense)])));
  const top = ticks[ticks.length - 1] ?? 1;
  const height = (value: string) => `${Math.max(0, Math.min(100, (Number(value) / top) * 100))}%`;
  const empty = bars.every((m) => Number(m.income) === 0 && Number(m.expense) === 0);
  // A zero bar draws nothing (no cap): an empty month must not look like a small one.
  const bar = (value: string, solid: string, partial: string, isPartial: boolean) =>
    Number(value) > 0
      ? <span className={`w-full max-w-[18px] rounded-t-[4px] ${isPartial ? partial : solid}`} style={{ height: height(value) }} />
      : <span className="w-full max-w-[18px]" />;

  return (
    <Panel
      title="Cash flow"
      meta={meta}
      action={
        <div className="flex items-center gap-3 px-1 text-[12px] text-muted">
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] border-t-2 border-money bg-money/25" />Income</span>
          <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] border-t-2 border-ink-2/60 bg-ink-2/15" />Expenses</span>
        </div>
      }
      bodyClassName="!px-4 sm:!px-5"
    >
      {empty ? <EmptyHint text="Income and spending over time show here." to="/transactions?add=1" action="Add a transaction" /> : <div className="flex gap-2 pt-2">
        <div className="relative h-48 w-11 shrink-0 sm:h-56" aria-hidden>
          {ticks.map((tick) => (
            <span key={tick} className="absolute right-0 translate-y-1/2 text-[11px] text-muted tnum" style={{ bottom: `${(tick / top) * 100}%` }}>
              {formatMoneyCompact(tick, currency)}
            </span>
          ))}
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative h-48 sm:h-56">
            {ticks.map((tick) => (
              <span key={tick} aria-hidden className={`absolute inset-x-0 border-t ${tick === 0 ? 'border-line-strong' : 'border-dashed border-line'}`} style={{ bottom: `${(tick / top) * 100}%` }} />
            ))}
            <div className="absolute inset-0 flex items-end gap-0.5 sm:gap-1.5">
              {bars.map((m) => {
                // Only the current period is still running; a past year's December is complete.
                const partial = m.key === currentKey;
                return (
                  <Link
                    key={m.key}
                    to={`/transactions?${periodQuery(m)}${accountId ? `&account=${accountId}` : ''}`}
                    aria-label={`${fullLabel(m)}${partial ? ' so far' : ''}: income ${formatMoney(m.income, currency)}, expenses ${formatMoney(m.expense, currency)}, net ${formatSignedMoney(m.net, currency, false)}`}
                    className="group relative flex h-full min-w-0 flex-1 items-end justify-center gap-[2px] rounded-md hover:bg-soft/70 focus-visible:bg-soft/70 focus-visible:outline-none sm:gap-1"
                  >
                    {bar(m.income, 'border-t-[3px] border-money bg-money/20', 'border border-b-0 border-dashed border-money/70 bg-money/[.08]', partial)}
                    {bar(m.expense, 'border-t-[3px] border-ink-2/60 bg-ink-2/15', 'border border-b-0 border-dashed border-ink-2/50 bg-ink-2/[.06]', partial)}
                    <span className="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 hidden w-44 -translate-x-1/2 rounded-[10px] bg-tip px-3 py-2.5 text-left text-white shadow-pop sm:group-hover:block sm:group-focus-visible:block">
                      <span className="block text-[18px] font-semibold tnum">{formatSignedMoney(m.net, currency)}</span>
                      <span className="block text-[11px] text-white/60">Net · {fullLabel(m)}{partial ? ' so far' : ''}</span>
                      <span className="mt-2 flex justify-between text-[12px] tnum"><span className="text-white/70">Income</span>{formatMoney(m.income, currency)}</span>
                      <span className="flex justify-between text-[12px] tnum"><span className="text-white/70">Expenses</span>{formatMoney(m.expense, currency)}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </div>
          <div className="mt-2 flex gap-0.5 sm:gap-1.5" aria-hidden>
            {bars.map((m, index) => (
              <span key={m.key} className={`flex min-w-0 flex-1 justify-center whitespace-nowrap text-[11px] ${index === bars.length - 1 ? 'font-medium text-money' : 'text-muted'} ${labelVisibility(m, index)}`}>{axisLabel(m)}</span>
            ))}
          </div>
        </div>
      </div>}
    </Panel>
  );
}
