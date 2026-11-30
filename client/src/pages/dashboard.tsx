/*
 * Dashboard — one question: "Am I saving this month, and is any spending over
 * budget?" Built on the dashboard-design rules: report-only KPI cards with one
 * neutral baseline each (the current month is unfinished, so it is never
 * coloured against a full previous month), the budget view as the problem view
 * above the fold, ranked lists with share bars instead of a donut, a pastel bar
 * chart with the unfinished month dashed, and explanations in tooltips only.
 *
 * Deviation: EntraSave's emerald brand is the money/accent hue (the project's
 * design system wins over the skill's default blue).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '@/lib/endpoints';
import { ApiError } from '@/lib/api';
import type { AccountSummaryDTO, BudgetStatusDTO, CategoryDTO, DashboardSummaryDTO, TransactionDTO } from '@/lib/types';
import { formatMoney, formatMoneyShort, formatRateDate, formatSignedMoney } from '@/lib/format';
import { useAuth } from '@/auth/auth-context';
import { Segmented, Skeleton } from '@/components/ui';
import { KpiIcons, KpiTile } from '@/components/dashboard/kpi-tile';
import { BudgetWatch } from '@/components/dashboard/budget-watch';
import { CategoryBreakdown } from '@/components/dashboard/category-breakdown';
import { CashFlowChart } from '@/components/dashboard/cash-flow-chart';
import { AccountBalances } from '@/components/dashboard/account-balances';
import { RecentActivity } from '@/components/dashboard/recent-activity';

type Period = 'month' | 'year';

export function DashboardPage() {
  const { user } = useAuth();
  const [summary, setSummary] = useState<DashboardSummaryDTO | null>(null);
  const [accounts, setAccounts] = useState<AccountSummaryDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [recent, setRecent] = useState<TransactionDTO[]>([]);
  const [budgets, setBudgets] = useState<BudgetStatusDTO[]>([]);
  const [period, setPeriod] = useState<Period>('month');
  const [accountId, setAccountId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(true);
  const seq = useRef(0);

  const now = new Date();
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const monthKey = `${year}-${String(month + 1).padStart(2, '0')}`;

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
  useEffect(() => {
    const n = ++seq.current;
    setRefreshing(true);
    Promise.all([
      api.dashboard.summary(accountId ? { accountId } : {}),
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
  }, [accountId]);

  const accountName = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const categoryName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const firstName = user?.displayName?.trim().split(/\s+/)[0] || user?.email?.split('@')[0] || 'there';
  const baseCurrency = user?.baseCurrency ?? summary?.currency ?? 'AUD';

  const header = (
    <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <h1 className="truncate text-[22px] font-semibold tracking-[-0.02em] text-ink sm:text-[26px]">Hi, {firstName}</h1>
        <p className="mt-0.5 text-[13px] text-muted">
          {period === 'month'
            ? now.toLocaleDateString('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' })
            : `Jan – ${now.toLocaleDateString('en-AU', { month: 'short', timeZone: 'UTC' })} ${year}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {accounts.length > 1 && (
          <label className="relative min-w-0 basis-full sm:basis-auto">
            <span className="sr-only">Account</span>
            <select
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
              className="h-9 w-full min-w-0 appearance-none rounded-[10px] border border-line bg-card pl-3 pr-8 text-[13px] font-medium text-ink shadow-card outline-none focus-visible:ring-2 focus-visible:ring-money/40 sm:w-52"
            >
              <option value="">All accounts</option>
              {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth={1.5}><path d="m7 10 5 5 5-5" /></svg>
          </label>
        )}
        <div className="min-w-0 flex-1 sm:w-40 sm:flex-none"><Segmented label="Summary period" value={period} onChange={setPeriod} options={[{ value: 'month', label: 'Month' }, { value: 'year', label: 'Year' }]} /></div>
        {summary?.ratesAsOf && (
          <span
            tabIndex={0}
            data-tip={`Totals in ${summary.currency}. Other currencies converted at European Central Bank reference rates from ${formatRateDate(summary.ratesAsOf)}; converted figures are estimates.`}
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] border border-line bg-card px-3 text-[13px] text-ink-2 shadow-card outline-none focus-visible:ring-2 focus-visible:ring-money/40"
          >
            {summary.currency} <span className="text-muted">· est.</span>
          </span>
        )}
        <Link to="/transactions?add=1" className="hidden h-9 items-center gap-1.5 rounded-[10px] bg-money px-3.5 text-[13px] font-medium text-on-money shadow-card hover:bg-money/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-money/40 focus-visible:ring-offset-2 sm:inline-flex">
          <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          Add transaction
        </Link>
      </div>
    </div>
  );

  if (!summary) {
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
  const current = months.at(-1);
  const prior = months.length > 1 ? months.at(-2) : undefined;
  // A month with no activity is not a baseline: compare with nothing rather than "₱0 in Oct".
  const previous = prior && (Number(prior.income) !== 0 || Number(prior.expense) !== 0) ? prior : undefined;
  const isMonth = period === 'month';
  const income = isMonth ? summary.incomeThisMonth : summary.yearToDate.income;
  const expense = isMonth ? summary.expenseThisMonth : summary.yearToDate.expense;
  const net = isMonth ? summary.netThisMonth : summary.yearToDate.net;
  const rate = savingsRate(income, net);
  const monthsSoFar = Math.max(1, months.length);
  const avg = (total: string) => formatMoneyShort(String(Number(total) / monthsSoFar), currency);
  const scope = accountId ? accountName.get(accountId) ?? 'this account' : 'all accounts';
  const scopeTip = accountId ? '' : ' Transfers between your accounts are excluded.';

  return (
    <div className="min-w-0 space-y-5 pb-10 sm:space-y-6">
      {header}

      {error && <p role="alert" className="rounded-xl border border-down/20 bg-down/[.06] px-4 py-3 text-[13px] text-ink">{error} These are the last numbers loaded.</p>}

      <div className={`space-y-5 transition-opacity sm:space-y-6 ${refreshing ? 'pointer-events-none opacity-40' : ''}`} aria-busy={refreshing}>
        <section aria-label="Key figures" className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
          <KpiTile
            className="col-span-2 sm:col-span-1"
            label="Balance"
            icon={KpiIcons.balance}
            value={formatMoneyShort(summary.totalBalance, currency)}
            exact={formatMoney(summary.totalBalance, currency)}
            tip={`Current balance of ${scope}${summary.ratesAsOf ? ', converted at estimated rates' : ''}.`}
            footer={accountId ? (accountName.get(accountId) ?? 'This account') : `${summary.accountCount} account${summary.accountCount === 1 ? '' : 's'}`}
          />
          <KpiTile
            label="Income"
            icon={KpiIcons.income}
            value={formatMoneyShort(income, currency)}
            exact={formatMoney(income, currency)}
            tip={`Money in, ${isMonth ? 'this month so far' : `${year} to date`}.${scopeTip}`}
            footer={isMonth ? (previous ? `${formatMoneyShort(previous.income, currency)} in ${previous.label}` : undefined) : `${avg(income)} / mo avg`}
          />
          <KpiTile
            label="Expenses"
            icon={KpiIcons.expense}
            value={formatMoneyShort(expense, currency)}
            exact={formatMoney(expense, currency)}
            tip={`Money out, ${isMonth ? 'this month so far' : `${year} to date`}.${scopeTip}`}
            footer={isMonth ? (previous ? `${formatMoneyShort(previous.expense, currency)} in ${previous.label}` : undefined) : `${avg(expense)} / mo avg`}
          />
          <KpiTile
            label="Net"
            icon={KpiIcons.net}
            tone={Number(net) < 0 ? 'down' : 'neutral'}
            value={formatSignedMoney(net, currency)}
            exact={formatSignedMoney(net, currency, false)}
            tip="Income minus expenses."
            footer={isMonth ? (previous ? `${formatSignedMoney(previous.net, currency)} in ${previous.label}` : undefined) : `${formatSignedMoney(String(Number(net) / monthsSoFar), currency)} / mo avg`}
          />
          <KpiTile
            label="Savings rate"
            icon={KpiIcons.rate}
            tone={Number(net) < 0 ? 'down' : 'neutral'}
            value={rate === null ? '—' : `${rate}%`}
            tip="Net as a share of income."
            footer={isMonth
              ? (previous ? `${savingsRate(previous.income, previous.net) ?? '—'}${savingsRate(previous.income, previous.net) === null ? '' : '%'} in ${previous.label}` : undefined)
              : `${months[0]?.label ?? 'Jan'} – ${current?.label ?? ''}`}
          />
        </section>

        <div className="grid min-w-0 gap-5 sm:gap-6 lg:grid-cols-12">
          <div className="min-w-0 lg:col-span-7">
          <BudgetWatch
            budgets={budgets}
            names={categoryName}
            currency={baseCurrency}
            monthKey={monthKey}
            monthLabel={now.toLocaleDateString('en-AU', { month: 'short', timeZone: 'UTC' })}
          />
          </div>
          <div className="min-w-0 lg:col-span-5">
          <CategoryBreakdown
            key={period}
            items={isMonth ? summary.categoryBreakdown : summary.yearToDateCategoryBreakdown}
            names={categoryName}
            currency={currency}
            periodLabel={isMonth ? now.toLocaleDateString('en-AU', { month: 'short', timeZone: 'UTC' }) : String(year)}
            linkFor={(id) => `/transactions?month=${monthKey}${isMonth ? '' : '&period=year'}${id ? `&category=${id}` : ''}${accountId ? `&account=${accountId}` : ''}`}
          />
          </div>
          <div className="min-w-0 lg:col-span-12">
            <CashFlowChart months={months} currency={currency} accountId={accountId} year={year} />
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

/** Net as a whole-number share of income; null without income (never a fake 0%). */
function savingsRate(income: string, net: string): number | null {
  const inc = Number(income);
  if (!(inc > 0)) return null;
  return Math.max(0, Math.round((Number(net) / inc) * 100));
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5 sm:space-y-6" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className={`rounded-2xl border border-line bg-card px-5 py-4 shadow-card ${i === 0 ? 'col-span-2 sm:col-span-1' : ''}`}>
            <Skeleton className="h-4 w-20" /><Skeleton className="mt-3 h-7 w-28" /><Skeleton className="mt-2 h-3 w-24" />
          </div>
        ))}
      </div>
      <div className="grid gap-5 sm:gap-6 lg:grid-cols-12">
        <div className="h-80 rounded-2xl border border-line bg-card shadow-card lg:col-span-7" />
        <div className="h-80 rounded-2xl border border-line bg-card shadow-card lg:col-span-5" />
      </div>
    </div>
  );
}
