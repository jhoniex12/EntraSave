import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/lib/endpoints';
import { ApiError } from '@/lib/api';
import type { AccountBalancesDTO, AccountSummaryDTO, BudgetStatusDTO, CategoryDTO, DashboardSummaryDTO, TransactionDTO } from '@/lib/types';
import { formatMoney, formatMoneyShort, formatRateDate, formatSignedMoney, localMonthKey } from '@/lib/format';
import { useAuth } from '@/auth/auth-context';
import { Segmented, Skeleton } from '@/components/ui';
import { KpiIcons, KpiTile } from '@/components/dashboard/kpi-tile';
import { BudgetWatch } from '@/components/dashboard/budget-watch';
import { CategoryBreakdown } from '@/components/dashboard/category-breakdown';
import { CashFlowChart } from '@/components/dashboard/cash-flow-chart';
import { AccountBalances } from '@/components/dashboard/account-balances';
import { RecentActivity } from '@/components/dashboard/recent-activity';

type Period = 'all' | 'year' | 'month';

export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummaryDTO | null>(null);
  const [accounts, setAccounts] = useState<AccountSummaryDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [recent, setRecent] = useState<TransactionDTO[]>([]);
  const [budgets, setBudgets] = useState<BudgetStatusDTO[]>([]);
  const [currencyBalances, setCurrencyBalances] = useState<AccountBalancesDTO['balances']>([]);
  const [period, setPeriod] = useState<Period>('all');
  const [accountId, setAccountId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const seq = useRef(0);

  // The shown period: all time by default. Year and month views step through
  // years and months (across years); both start at today and never go past it.
  // All time keeps year/month on today, which is what the budgets panel shows.
  // "Today" is the viewer's local month, like the dates they type.
  const now = new Date();
  const thisYear = now.getFullYear();
  const thisMonth = now.getMonth();
  const [year, setYear] = useState(thisYear);
  const [month, setMonth] = useState(thisMonth);
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;
  const firstYear = Math.min(summary?.firstYear ?? thisYear, year);
  const isLatest = period === 'month' ? year === thisYear && month === thisMonth : year === thisYear;
  const atStart = period === 'month' ? year === firstYear && month === 0 : year <= firstYear;
  const shortMonth = new Date(Date.UTC(year, month, 1)).toLocaleDateString('en-AU', { month: 'short', timeZone: 'UTC' });
  const periodLabel = period === 'month'
    ? new Date(Date.UTC(year, month, 1)).toLocaleDateString('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' })
    : year === thisYear
      ? `Jan – ${now.toLocaleDateString('en-AU', { month: 'short' })} ${year}`
      : String(year);

  function changePeriod(next: Period) {
    if (next === 'all') showLatest();
    setPeriod(next);
  }

  function step(delta: number) {
    if (period === 'year') {
      const next = year + delta;
      setYear(next);
      setMonth(next === thisYear ? thisMonth : 11);
      return;
    }
    const date = new Date(Date.UTC(year, month + delta, 1));
    setYear(date.getUTCFullYear());
    setMonth(date.getUTCMonth());
  }

  function showLatest() {
    setYear(thisYear);
    setMonth(thisMonth);
  }

  // Today's balance per currency (shown under the total when more than one is
  // held). Best effort: the dashboard still loads without it.
  useEffect(() => {
    api.accounts.balances()
      .then((result) => setCurrencyBalances(result.balances))
      .catch(() => setCurrencyBalances([]));
  }, []);

  // Accounts, categories and budgets don't depend on the account filter.
  useEffect(() => {
    Promise.all([api.accounts.summary(false), api.categories.list(), api.budgets.status({ year, month })])
      .then(([nextAccounts, nextCategories, nextBudgets]) => {
        setAccounts(nextAccounts);
        setCategories(nextCategories);
        setBudgets(nextBudgets);
      })
      .catch((err) => setError(err instanceof ApiError ? err.message : 'Couldn’t load accounts and budgets.'));
  }, [year, month]);

  // Summary + recent activity follow the account filter. Old numbers stay on
  // screen (dimmed) while new ones load; a late response for an earlier filter
  // never overwrites a newer one.
  const wantsAllTime = period === 'all';
  useEffect(() => {
    const n = ++seq.current;
    setRefreshing(true);
    Promise.all([
      api.dashboard.summary({ ...(accountId ? { accountId } : {}), ...(wantsAllTime ? { allTime: true } : {}), year, month }),
      api.transactions.list({ pageSize: 6, accountId: accountId || undefined }),
    ])
      .then(([nextSummary, nextRecent]) => {
        if (n !== seq.current) return;
        setSummary(nextSummary);
        setRecent(nextRecent.items);
        setError(null);
      })
      .catch((err) => {
        if (n !== seq.current) return;
        setError(err instanceof ApiError ? err.message : 'Couldn’t refresh the dashboard.');
      })
      .finally(() => {
        if (n === seq.current) setRefreshing(false);
      });
  }, [accountId, year, month, wantsAllTime]);

  const accountName = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const categoryName = useMemo(() => new Map([
    ...(summary?.deletedCategories ?? []).map((c) => [c.id, `${c.name} (deleted)`] as const),
    ...categories.map((c) => [c.id, c.name] as const),
  ]), [categories, summary]);
  const firstName = user?.displayName?.trim().split(/\s+/)[0] || user?.email?.split('@')[0] || 'there';
  const baseCurrency = user?.baseCurrency ?? summary?.currency ?? 'AUD';

  const header = (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="min-w-0">
        <h1 className="truncate text-2xl font-semibold tracking-[-0.04em] text-ink sm:text-[32px]">Hi, {firstName}</h1>
        {period === 'all' ? (
          <p className="mt-1 flex min-h-10 items-center gap-1.5 text-sm" aria-live="polite">
            <span className="font-medium text-ink-2">All time</span>
            {summary?.allTime && <span className="text-muted">· since {monthYear(summary.allTime.firstMonth)}</span>}
          </p>
        ) : <div className="-ml-2 mt-1 flex items-center gap-0.5 text-sm">
          <button type="button" onClick={() => step(-1)} disabled={atStart} aria-label={period === 'month' ? 'Previous month' : 'Previous year'} className="grid size-10 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent">
            <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
          </button>
          <span className="min-w-[8.5rem] text-center font-medium text-ink-2" aria-live="polite">{periodLabel}</span>
          <button type="button" onClick={() => step(1)} disabled={isLatest} aria-label={period === 'month' ? 'Next month' : 'Next year'} className="grid size-10 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent">
            <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
          </button>
          {!(year === thisYear && month === thisMonth) && (
            <button type="button" onClick={showLatest} className="ml-1 min-h-10 rounded-full px-3 text-[13px] font-semibold text-money hover:bg-money/10">Today</button>
          )}
        </div>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {accounts.length > 1 && (
          <label className="relative min-w-0 basis-full sm:basis-auto">
            <span className="sr-only">Account</span>
            <select
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              className="h-11 w-full min-w-0 appearance-none rounded-[10px] border border-line bg-card pl-3 pr-8 text-[13px] font-medium text-ink shadow-panel outline-none focus-visible:ring-2 focus-visible:ring-money/40 sm:w-52"
            >
              <option value="">All accounts</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth={1.5}><path d="m7 10 5 5 5-5" /></svg>
          </label>
        )}
        <div className="min-w-0 flex-1 sm:w-60 sm:flex-none"><Segmented label="Summary period" value={period} onChange={changePeriod} options={[{ value: 'all', label: 'All time' }, { value: 'year', label: 'Year' }, { value: 'month', label: 'Month' }]} /></div>
        {summary?.ratesAsOf && (
          <span
            tabIndex={0}
            data-tip={`Totals in ${summary.currency}. Other currencies converted at European Central Bank reference rates from ${formatRateDate(summary.ratesAsOf)}; converted figures are estimates.`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line bg-card px-3 text-[13px] text-ink-2 shadow-panel outline-none focus-visible:ring-2 focus-visible:ring-money/40"
          >
            {summary.currency} <span className="text-muted">· est.</span>
          </span>
        )}
        <Link to="/transactions?add=1" className="hidden h-11 items-center gap-1.5 rounded-full bg-forest px-5 text-sm font-semibold text-on-forest shadow-panel hover:bg-forest/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-money/40 focus-visible:ring-offset-2 sm:inline-flex">
          <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          Add transaction
        </Link>
      </div>
    </div>
  );

  // Never show a month's figures under the "All time" heading, even if loading fails.
  if (!summary || (period === 'all' && !summary.allTime)) {
    return (
      <div className="min-w-0 space-y-5 pb-10">
        {header}
        {error
          ? <p role="alert" className="rounded-xl border border-down/20 bg-down/[.06] px-4 py-3 text-[13px] text-ink">{error}</p>
          : <DashboardSkeleton />}
      </div>
    );
  }

  const currency = summary.currency;
  const months = summary.monthly;
  const current = months[summary.month] ?? months.at(-1);
  const prior = summary.month > 0 ? months[summary.month - 1] : undefined;
  const showsThisMonth = summary.year === thisYear && summary.month === thisMonth;
  const monthWhen = showsThisMonth ? 'this month so far' : `in ${current?.label ?? ''} ${summary.year}`;
  const yearWhen = summary.year === thisYear ? `${summary.year} to date` : `in ${summary.year}`;
  // A month with no activity is not a baseline: compare with nothing rather than "₱0 in Oct".
  const previous = prior && (Number(prior.income) !== 0 || Number(prior.expense) !== 0) ? prior : undefined;
  const allTime = period === 'all' ? summary.allTime : null;
  const isMonth = period === 'month';
  const { income, expense, net } = allTime ?? (isMonth
    ? { income: summary.incomeThisMonth, expense: summary.expenseThisMonth, net: summary.netThisMonth }
    : summary.yearToDate);
  const rate = savingsRate(income, net);
  const monthsSoFar = Math.max(1, allTime ? allTime.months : months.length);
  const when = allTime ? `all time, since ${monthYear(allTime.firstMonth)}` : isMonth ? monthWhen : yearWhen;
  const currentKey = localMonthKey();
  const span = !allTime
    ? `${months[0]?.label ?? 'Jan'} – ${months.at(-1)?.label ?? ''}`
    : allTime.months === 1 ? monthYear(currentKey) : `${monthYear(allTime.firstMonth)} – ${monthYear(currentKey)}`;
  const avg = (total: string) => formatMoneyShort(String(Number(total) / monthsSoFar), currency);
  const scope = accountId ? accountName.get(accountId) ?? 'this account' : 'all accounts';
  const scopeTip = accountId ? '' : ' Transfers between your accounts are excluded.';
  // Accounts shared with you: a second "With shared" figure on each tile.
  const ws = accountId ? null : summary.withShared;
  const wsFigures = !ws ? null
    : allTime ? ws.allTime
    : isMonth ? { income: ws.incomeThisMonth, expense: ws.expenseThisMonth, net: ws.netThisMonth }
    : ws.yearToDate;
  const { income: wsIncome, expense: wsExpense, net: wsNet } = wsFigures ?? { income: '0', expense: '0', net: '0' };
  const wsRate = ws ? savingsRate(wsIncome, wsNet) : null;
  const withShared = (value: string, exact?: string, down = false) => (ws ? { label: 'With shared', value, exact, down } : undefined);
  const byCurrency = !accountId && currencyBalances.length > 1 ? currencyBalances : [];
  const byCurrencyTip = byCurrency.length > 0
    ? ` Held in each currency: ${byCurrency.map((row) => formatMoney(row.amount, row.currency)).join(', ')}.`
    : '';

  return (
    <div className="min-w-0 space-y-5 pb-10 sm:space-y-6">
      {header}

      {error && <p role="alert" className="rounded-xl border border-down/20 bg-down/[.06] px-4 py-3 text-[13px] text-ink">{error} These are the last numbers loaded.</p>}

      <div className={`space-y-5 transition-opacity sm:space-y-6 ${refreshing ? 'pointer-events-none opacity-40' : ''}`} aria-busy={refreshing}>
        <section aria-label="Key figures" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
          <KpiTile
            className="col-span-2 lg:col-span-1"
            label="Total balance"
            tone="balance"
            icon={KpiIcons.balance}
            value={formatMoneyShort(summary.totalBalance, currency)}
            exact={formatMoney(summary.totalBalance, currency)}
            tip={`Current balance of ${scope}${summary.ratesAsOf ? ', converted at estimated rates' : ''}.${byCurrencyTip}`}
            footer={accountId ? (accountName.get(accountId) ?? 'This account') : `${summary.accountCount} account${summary.accountCount === 1 ? '' : 's'}`}
            breakdown={byCurrency.map((row) => ({ key: row.currency, label: row.currency, value: formatMoneyShort(row.amount, row.currency) }))}
            alt={ws ? withShared(formatMoneyShort(ws.totalBalance, currency), `${formatMoney(ws.totalBalance, currency)} including ${ws.accountCount} shared account${ws.accountCount === 1 ? '' : 's'}`) : undefined}
          />
          <KpiTile
            label="Income"
            tone="income"
            icon={KpiIcons.income}
            value={formatMoneyShort(income, currency)}
            exact={formatMoney(income, currency)}
            tip={`Money in, ${when}.${scopeTip}`}
            footer={isMonth ? (previous ? `${formatMoneyShort(previous.income, currency)} in ${previous.label}` : undefined) : `${avg(income)} / mo avg`}
            alt={withShared(formatMoneyShort(wsIncome, currency), formatMoney(wsIncome, currency))}
          />
          <KpiTile
            label="Expenses"
            tone="expense"
            icon={KpiIcons.expense}
            value={formatMoneyShort(expense, currency)}
            exact={formatMoney(expense, currency)}
            tip={`Money out, ${when}.${scopeTip}`}
            footer={isMonth ? (previous ? `${formatMoneyShort(previous.expense, currency)} in ${previous.label}` : undefined) : `${avg(expense)} / mo avg`}
            alt={withShared(formatMoneyShort(wsExpense, currency), formatMoney(wsExpense, currency))}
          />
          <KpiTile
            label="Net income"
            icon={KpiIcons.net}
            tone={Number(net) < 0 ? 'down' : 'neutral'}
            value={formatSignedMoney(net, currency)}
            exact={formatSignedMoney(net, currency, false)}
            tip="Income minus expenses."
            footer={isMonth ? (previous ? `${formatSignedMoney(previous.net, currency)} in ${previous.label}` : undefined) : `${formatSignedMoney(String(Number(net) / monthsSoFar), currency)} / mo avg`}
            alt={withShared(formatSignedMoney(wsNet, currency), formatSignedMoney(wsNet, currency, false), Number(wsNet) < 0)}
          />
          <KpiTile
            label="Savings rate"
            icon={KpiIcons.rate}
            tone={Number(net) < 0 ? 'down' : 'neutral'}
            value={rate === null ? '—' : `${rate}%`}
            tip="Net as a share of income."
            footer={isMonth
              ? (previous ? `${savingsRate(previous.income, previous.net) ?? '—'}${savingsRate(previous.income, previous.net) === null ? '' : '%'} in ${previous.label}` : undefined)
              : span}
            alt={withShared(wsRate === null ? '—' : `${wsRate}%`)}
          />
        </section>

        <div className="grid min-w-0 gap-5 sm:gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
          <BudgetWatch
            budgets={budgets}
            names={categoryName}
            currency={baseCurrency}
            monthKey={monthKey}
            monthLabel={shortMonth}
          />
          </div>
          <div className="min-w-0 lg:col-span-5">
          <CategoryBreakdown
            key={period}
            items={allTime ? allTime.categoryBreakdown : isMonth ? summary.categoryBreakdown : summary.yearToDateCategoryBreakdown}
            names={categoryName}
            currency={currency}
            periodLabel={allTime ? 'All time' : isMonth ? shortMonth : String(year)}
            linkFor={(id) => `/transactions?month=${monthKey}${allTime ? '&period=all' : isMonth ? '' : '&period=year'}${id ? `&category=${id}` : ''}${accountId ? `&account=${accountId}` : ''}`}
          />
          </div>
          <div className="min-w-0 lg:col-span-12">
            {allTime
              ? <CashFlowChart bars={allTime.trend} unit={allTime.trendUnit} meta={allTime.trendUnit === 'year' ? 'All time, by year' : 'All time'} currency={currency} accountId={accountId} />
              : <CashFlowChart bars={months} unit="month" meta={String(summary.year)} currency={currency} accountId={accountId} />}
          </div>
          <div className="min-w-0 lg:col-span-7">
            <RecentActivity items={recent} categoryName={categoryName} accountName={accountName} />
          </div>
          <div className="min-w-0 lg:col-span-5">
            <AccountBalances accounts={accounts} baseCurrency={baseCurrency} />
          </div>
        </div>
      </div>
    </div>
  );
}

/** "2026-06" -> "Jun 2026". */
function monthYear(key: string): string {
  return new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-AU', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** Net as a whole-number share of income; null without income (never a fake 0%). */
function savingsRate(income: string, net: string): number | null {
  const inc = Number(income);
  if (!(inc > 0)) return null;
  return Math.max(0, Math.round((Number(net) / inc) * 100));
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5 sm:space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className={`rounded-2xl border border-line bg-card px-5 py-4 shadow-panel ${i === 0 ? 'col-span-2 lg:col-span-1' : ''}`}>
            <Skeleton className="h-4 w-20" /><Skeleton className="mt-3 h-7 w-28" /><Skeleton className="mt-2 h-3 w-24" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 sm:gap-6 lg:grid-cols-12">
        <div className="h-80 rounded-2xl border border-line bg-card shadow-panel lg:col-span-7" />
        <div className="h-80 rounded-2xl border border-line bg-card shadow-panel lg:col-span-5" />
      </div>
    </div>
  );
}
