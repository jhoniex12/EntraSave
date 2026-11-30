import { Link } from 'react-router-dom';
import type { BudgetStatusDTO } from '@/lib/types';
import { formatMoney, formatMoneyShort } from '@/lib/format';
import { EmptyHint, Panel, PanelLink } from '@/components/ui';

const MAX_ROWS = 6;

/**
 * The dashboard's problem view: this month's spending against each budget,
 * most-used first. Healthy bars stay pale; a near-limit bar turns warm and an
 * over-budget bar turns red with a ▲ cue and the limit marked on the track.
 * Each row opens that category's transactions — the action sits on the flag.
 */
export function BudgetWatch({ budgets, names, currency, monthKey, monthLabel }: {
  budgets: BudgetStatusDTO[];
  names: Map<string, string>;
  /** Budgets are set in the base currency. */
  currency: string;
  monthKey: string;
  monthLabel: string;
}) {
  const rows = [...budgets].sort((a, b) => b.usagePercent - a.usagePercent);
  const shown = rows.slice(0, MAX_ROWS);
  const spent = budgets.reduce((sum, b) => sum + Number(b.spentAmount), 0);
  const limit = budgets.reduce((sum, b) => sum + Number(b.budgetAmount), 0);

  return (
    <Panel
      title="Budgets"
      meta={monthLabel}
      action={<PanelLink to={rows.length > MAX_ROWS ? '/budgets' : '/settings/budget'}>{rows.length > MAX_ROWS ? `All ${rows.length}` : 'Edit'}</PanelLink>}
      value={budgets.length > 0 && (
        <p className="tnum" data-tip={`Spent ${formatMoney(String(spent), currency)} of ${formatMoney(String(limit), currency)} across budgeted categories`}>
          <span className="text-[22px] font-semibold tracking-[-0.02em] text-ink">{formatMoneyShort(String(spent), currency)}</span>
          <span className="text-[13px] text-muted"> of {formatMoneyShort(String(limit), currency)}</span>
        </p>
      )}
    >
      {budgets.length === 0
        ? <EmptyHint text="Monthly limits per category show here." to="/settings/budget" action="Set budgets" />
        : <ul>{shown.map((b) => <BudgetRow key={b.categoryId} budget={b} name={names.get(b.categoryId) ?? 'Category'} currency={currency} monthKey={monthKey} />)}</ul>}
    </Panel>
  );
}

function BudgetRow({ budget, name, currency, monthKey }: { budget: BudgetStatusDTO; name: string; currency: string; monthKey: string }) {
  const spent = Number(budget.spentAmount);
  const limit = Number(budget.budgetAmount);
  const scale = Math.max(spent, limit) || 1;
  const fillPct = (spent / scale) * 100;
  const limitPct = (limit / scale) * 100;
  const over = budget.status === 'OVER';
  const near = budget.status === 'NEAR';
  // Intensity grows toward the problem: pale when healthy, pale amber from 80%,
  // full amber from 95%, red past the limit.
  const fill = over ? 'bg-down' : near && budget.usagePercent >= 95 ? 'bg-warn' : near ? 'bg-warn/45' : 'bg-ink-2/25';
  const diff = Math.abs(limit - spent);
  const state = over ? `${formatMoney(String(diff), currency)} over` : `${formatMoney(String(diff), currency)} left`;
  const pct = Math.round(budget.usagePercent);

  // Phone: name + amounts, then bar + percent. From sm: one row.
  return (
    <li>
      <Link
        to={`/transactions?month=${monthKey}&category=${budget.categoryId}`}
        data-tip={`${state} · open transactions`}
        aria-label={`${name}: ${formatMoney(budget.spentAmount, currency)} of ${formatMoney(budget.budgetAmount, currency)}, ${pct}%${over ? ', over budget' : near ? ', near the limit' : ''}`}
        className="group grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 rounded-[10px] px-3 py-2.5 [grid-template-areas:'name_amt'_'bar_pct'] hover:bg-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-money/40 sm:h-11 sm:grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_auto_3.25rem] sm:gap-x-4 sm:py-0 sm:[grid-template-areas:'name_bar_amt_pct']"
      >
        <span className={`min-w-0 truncate text-[14px] text-ink [grid-area:name] ${over ? 'font-medium' : ''}`}>{name}</span>
        <span aria-hidden className="relative h-2 min-w-0 rounded-full bg-line [grid-area:bar]">
          <span className={`absolute inset-y-0 left-0 rounded-full ${fill}`} style={{ width: `${Math.max(2, Math.min(100, fillPct))}%` }} />
          {over && <span className="absolute -top-1 h-4 w-[2px] rounded-full bg-ink" style={{ left: `calc(${limitPct}% - 1px)` }} />}
        </span>
        <span className="text-right text-[12px] text-muted tnum [grid-area:amt] sm:text-[13px]">{formatMoneyShort(budget.spentAmount, currency)} / {formatMoneyShort(budget.budgetAmount, currency)}</span>
        <span className={`text-right text-[12px] tnum [grid-area:pct] sm:text-[13px] ${over ? 'font-semibold text-down' : near ? 'font-medium text-ink' : 'text-muted'}`}>
          {over && <span aria-hidden>▲ </span>}{pct}%
        </span>
      </Link>
    </li>
  );
}
