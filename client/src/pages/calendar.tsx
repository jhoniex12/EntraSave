import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader, Skeleton, primaryAction } from '@/components/ui';
import { Modal } from '@/components/modal';
import { useAuth } from '@/auth/auth-context';
import { ApiError } from '@/lib/api';
import { api } from '@/lib/endpoints';
import { formatMoney, formatMoneyShort, formatRateDate } from '@/lib/format';
import type { AccountDTO, CategoryDTO, MonthResponse, TransactionDTO } from '@/lib/types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONEY_SCALE = 10_000n;
/**
 * The month endpoint pages at 100 rows; stop after this many pages (2,000 rows)
 * to stay well inside its 120-requests-a-minute rate limit.
 */
const MAX_PAGES = 20;
/** Entries listed inside a desktop day cell before "+N more". */
const CELL_PREVIEW = 3;

/**
 * One line of a day: an income/expense transaction, or a transfer shown once
 * even though it is stored as two legs (TRANSFER_OUT + TRANSFER_IN).
 */
type DayEntry =
  | { kind: 'tx'; key: string; at: string; tx: TransactionDTO }
  | { kind: 'transfer'; key: string; at: string; out?: TransactionDTO; in?: TransactionDTO };

/** Per-currency income/expense totals for a day; transfers are excluded. */
type DayTotals = Map<string, { income: bigint; expense: bigint }>;

interface Day {
  key: string; // YYYY-MM-DD
  entries: DayEntry[];
  totals: DayTotals;
}

/**
 * Month calendar of everything recorded on each day. Selecting a day opens a
 * dialog with the full detail of its transactions and transfers.
 *
 * Dates follow the app's wall-clock model: a transaction belongs to the day its
 * stored UTC date says, which is the date the user typed.
 */
export function CalendarPage() {
  const { user } = useAuth();
  const baseCurrency = user?.baseCurrency ?? 'AUD';
  const [searchParams, setSearchParams] = useSearchParams();
  const now = new Date();
  const todayKey = dayKey(now.getFullYear(), now.getMonth(), now.getDate());
  const initial = parseMonth(searchParams.get('month'), now);

  const [year, setYear] = useState(initial.year);
  const [month, setMonth] = useState(initial.month);
  const [accountId, setAccountId] = useState(searchParams.get('account') ?? '');
  const [accounts, setAccounts] = useState<AccountDTO[]>([]);
  const [categories, setCategories] = useState<CategoryDTO[]>([]);
  const [summary, setSummary] = useState<MonthResponse | null>(null);
  const [items, setItems] = useState<TransactionDTO[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);

  useEffect(() => {
    // Archived accounts are included so transfers to them still have a name.
    Promise.all([api.accounts.list(true), api.categories.list()])
      .then(([a, c]) => { setAccounts(a); setCategories(c); })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setOpenDay(null);
    (async () => {
      try {
        const query = { year, month, accountId: accountId || undefined, period: 'month' as const };
        const first = await api.transactions.month(query);
        const rows = [...first.items];
        let cursor = first.nextCursor;
        let pages = 1;
        while (cursor && pages < MAX_PAGES && !cancelled) {
          const next = await api.transactions.month({ ...query, cursor });
          rows.push(...next.items);
          cursor = next.nextCursor;
          pages += 1;
        }
        if (cancelled) return;
        setSummary(first);
        setItems(rows);
        setTruncated(Boolean(cursor));
      } catch (err) {
        if (!cancelled) setError(err instanceof ApiError ? err.message : 'Failed to load the calendar.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [year, month, accountId]);

  useEffect(() => {
    const next = new URLSearchParams();
    next.set('month', `${year}-${String(month + 1).padStart(2, '0')}`);
    if (accountId) next.set('account', accountId);
    setSearchParams(next, { replace: true });
  }, [year, month, accountId, setSearchParams]);

  const accountName = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const days = useMemo(() => groupByDay(items), [items]);
  const cells = useMemo(() => monthCells(year, month), [year, month]);
  const currency = summary?.currency ?? baseCurrency;
  const activeDays = days.size;
  // A transfer is one entry even though it is stored as two legs.
  const entryCount = useMemo(() => [...days.values()].reduce((sum, day) => sum + day.entries.length, 0), [days]);

  function shift(delta: number) {
    const d = new Date(Date.UTC(year, month + delta, 1));
    setYear(d.getUTCFullYear());
    setMonth(d.getUTCMonth());
  }

  function goToday() {
    setYear(now.getFullYear());
    setMonth(now.getMonth());
  }

  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth();
  const describe = (entry: DayEntry) => describeEntry(entry, categoryById, accountName);
  const selected = openDay ? days.get(openDay) ?? { key: openDay, entries: [], totals: new Map() } : null;

  return (
    <div className="space-y-6 pb-10">
      <PageHeader
        title="Calendar"
        description="See what happened each day. Select a day for the full details."
        action={<Link to="/transactions?add=1" className={primaryAction}>+ Add transaction</Link>}
      />

      <section className="rounded-[20px] border border-line bg-card p-3 shadow-panel sm:p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <div className="flex flex-1 items-center gap-1 rounded-xl border border-line-strong p-1 sm:flex-none">
              <button type="button" onClick={() => shift(-1)} aria-label="Previous month" className="grid min-h-10 min-w-10 place-items-center rounded-lg text-muted transition hover:bg-money/10 hover:text-money"><ChevronIcon dir="left" /></button>
              <h2 className="flex-1 text-center text-sm font-semibold text-ink sm:min-w-[9.5rem]" aria-live="polite">{MONTHS[month]} {year}</h2>
              <button type="button" onClick={() => shift(1)} aria-label="Next month" className="grid min-h-10 min-w-10 place-items-center rounded-lg text-muted transition hover:bg-money/10 hover:text-money"><ChevronIcon dir="right" /></button>
            </div>
            <button type="button" onClick={goToday} disabled={isCurrentMonth} className="min-h-11 shrink-0 rounded-xl border border-line-strong px-4 text-sm font-semibold text-ink-2 transition enabled:hover:bg-soft disabled:opacity-40">Today</button>
          </div>
          <label className="flex min-w-0 items-center gap-2">
            <span className="sr-only">Account</span>
            <select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="min-h-11 w-full rounded-xl border border-line-strong bg-card px-3 text-sm text-ink outline-none focus:border-money focus:ring-2 focus:ring-money/20 sm:w-52">
              <option value="">All accounts</option>
              {accounts.filter((a) => !a.isArchived || a.id === accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-line pt-3 sm:gap-2">
          <MonthStat label="Income" value={summary ? formatMoneyShort(summary.income, currency) : null} tone="money" />
          <MonthStat label="Expenses" value={summary ? formatMoneyShort(summary.expense, currency) : null} tone="down" />
          <MonthStat label="Net" value={summary ? signed(summary.net, currency) : null} tone={summary && summary.net.startsWith('-') ? 'down' : 'money'} />
        </div>
        <p className="mt-2 px-1 text-[11px] text-muted sm:text-xs">
          {loading ? 'Loading…' : `${entryCount} transaction${entryCount === 1 ? '' : 's'} on ${activeDays} day${activeDays === 1 ? '' : 's'}`}
          {summary?.ratesAsOf && ` · Month totals in ${currency}, other currencies estimated at rates from ${formatRateDate(summary.ratesAsOf)}.`}
        </p>
      </section>

      {error && <p role="alert" className="rounded-xl bg-down/10 px-4 py-3 text-sm text-down">{error}</p>}
      {truncated && <p className="rounded-xl bg-warn/10 px-4 py-3 text-sm text-ink-2">This month has more transactions than the calendar can show. Filter by account to see them all.</p>}

      <section className="overflow-hidden rounded-[20px] border border-line bg-card shadow-panel" aria-label={`${MONTHS[month]} ${year}`}>
        <div className="grid grid-cols-7 border-b border-line bg-soft/60">
          {WEEKDAYS.map((name) => (
            <div key={name} className="px-1 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted sm:px-2 sm:text-left">
              <span className="sm:hidden">{name.charAt(0)}</span>
              <span className="hidden sm:inline">{name}</span>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((cell, index) => {
            const borders = `${index % 7 === 6 ? '' : 'border-r'} ${index >= cells.length - 7 ? '' : 'border-b'} border-line`;
            if (!cell.inMonth) {
              return <div key={cell.key} aria-hidden className={`min-h-16 bg-soft/40 p-1.5 sm:min-h-32 sm:p-2 ${borders}`}><span className="text-xs text-muted/60">{cell.date}</span></div>;
            }
            return (
              <DayCell
                key={cell.key}
                cell={cell}
                day={days.get(cell.key)}
                isToday={cell.key === todayKey}
                isFuture={cell.key > todayKey}
                loading={loading}
                borders={borders}
                describe={describe}
                onOpen={() => setOpenDay(cell.key)}
              />
            );
          })}
        </div>
      </section>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-xs text-muted">
        <Legend className="bg-money" label="Income" />
        <Legend className="bg-down" label="Expense" />
        <Legend className="bg-ink-2/50" label="Transfer" />
        <span>Day totals are shown in each transaction's own currency.</span>
      </div>

      {selected && (
        <DayDialog
          day={selected}
          describe={describe}
          accountId={accountId}
          onClose={() => setOpenDay(null)}
        />
      )}
    </div>
  );
}

function DayCell({ cell, day, isToday, isFuture, loading, borders, describe, onOpen }: {
  cell: Cell;
  day: Day | undefined;
  isToday: boolean;
  isFuture: boolean;
  loading: boolean;
  borders: string;
  describe: (entry: DayEntry) => EntryView;
  onOpen: () => void;
}) {
  const entries = day?.entries ?? [];
  const totals = day ? [...day.totals] : [];
  const single = totals.length === 1 ? totals[0] : undefined;
  const net = single ? single[1].income - single[1].expense : 0n;
  const views = entries.map(describe);
  const label = `${cell.date} ${MONTHS[cell.month]}${entries.length ? `, ${entries.length} item${entries.length === 1 ? '' : 's'}` : ', nothing recorded'}`;

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={label}
      className={`group relative flex min-h-16 min-w-0 flex-col items-stretch gap-1 p-1.5 text-left transition hover:bg-money/5 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-money/50 sm:min-h-32 sm:p-2 ${borders} ${isToday ? 'bg-money/[0.04]' : ''}`}
    >
      <span className="flex items-center justify-between gap-1">
        <span className={`grid size-6 place-items-center rounded-full text-xs font-semibold tabular-nums sm:size-7 sm:text-[13px] ${isToday ? 'bg-forest text-on-forest' : isFuture ? 'text-muted' : 'text-ink'}`}>{cell.date}</span>
        {entries.length > 0 && <span className="hidden rounded-full bg-soft px-1.5 text-[10px] font-semibold tabular-nums text-muted sm:inline">{entries.length}</span>}
      </span>

      {loading ? (
        <Skeleton className="mt-1 hidden h-3 w-3/4 sm:block" />
      ) : entries.length > 0 && (
        <>
          {/* Phone: coloured dots, one per kind of activity. */}
          <span className="flex flex-wrap gap-0.5 px-0.5 sm:hidden" aria-hidden>
            {views.slice(0, 4).map((v, i) => <span key={i} className={`size-1.5 rounded-full ${DOT[v.tone]}`} />)}
          </span>
          {/* Larger screens: the first few entries by name. */}
          <ul className="hidden min-w-0 space-y-0.5 sm:block">
            {views.slice(0, CELL_PREVIEW).map((v, i) => (
              <li key={i} className="flex min-w-0 items-center gap-1.5 text-[12px] leading-5 text-ink-2">
                <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${DOT[v.tone]}`} />
                <span className="truncate">{v.title}</span>
              </li>
            ))}
            {views.length > CELL_PREVIEW && <li className="pl-3 text-[11px] font-medium text-muted">+{views.length - CELL_PREVIEW} more</li>}
          </ul>
          <span className="mt-auto hidden min-w-0 truncate text-right text-[12px] font-semibold tabular-nums sm:block">
            {single
              ? net !== 0n && <span className={net < 0n ? 'text-down' : 'text-money'}>{signed(scaledToMoney(net), single[0])}</span>
              : totals.length > 1 && <span className="font-medium text-muted">{totals.length} currencies</span>}
          </span>
        </>
      )}
    </button>
  );
}

function DayDialog({ day, describe, accountId, onClose }: {
  day: Day;
  describe: (entry: DayEntry) => EntryView;
  accountId: string;
  onClose: () => void;
}) {
  const [y, m, d] = day.key.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  const title = date.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const count = day.entries.length;
  const totals = [...day.totals];
  const monthParam = `${y}-${String(m).padStart(2, '0')}`;
  const transactionsLink = `/transactions?month=${monthParam}${accountId ? `&account=${accountId}` : ''}`;

  return (
    <Modal title={title} subtitle={count ? `${count} item${count === 1 ? '' : 's'} recorded` : 'Nothing recorded'} size="lg" onClose={onClose}>
      {count === 0 ? (
        <div className="space-y-4 py-2 text-center">
          <p className="text-sm text-muted">No income, expenses or transfers on this day.</p>
          <Link to="/transactions?add=1" className={primaryAction}>+ Add transaction</Link>
        </div>
      ) : (
        <div className="space-y-5">
          {totals.length > 0 && (
            <div className="space-y-2">
              {totals.map(([cur, t]) => {
                const net = t.income - t.expense;
                return (
                  <div key={cur} className="grid grid-cols-3 gap-1.5">
                    <MonthStat label={totals.length > 1 ? `Income · ${cur}` : 'Income'} value={formatMoney(scaledToMoney(t.income), cur)} tone="money" />
                    <MonthStat label="Expenses" value={formatMoney(scaledToMoney(t.expense), cur)} tone="down" />
                    <MonthStat label="Net" value={signed(scaledToMoney(net), cur, false)} tone={net < 0n ? 'down' : 'money'} />
                  </div>
                );
              })}
            </div>
          )}

          <ul className="divide-y divide-line rounded-2xl border border-line">
            {day.entries.map((entry) => {
              const v = describe(entry);
              return (
                <li key={entry.key} className="flex gap-3 p-3 sm:p-4">
                  <span aria-hidden className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full ${CHIP[v.tone]}`}><EntryIcon tone={v.tone} /></span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-3">
                      <p className="min-w-0 break-words text-sm font-semibold text-ink">{v.title}</p>
                      <p className={`shrink-0 text-right text-sm font-semibold tabular-nums ${AMOUNT[v.tone]}`}>{v.amount}</p>
                    </div>
                    <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-[13px]">
                      {v.details.map(([term, value]) => (
                        <div key={term} className="contents">
                          <dt className="text-muted">{term}</dt>
                          <dd className="min-w-0 break-words text-ink-2">{value}</dd>
                        </div>
                      ))}
                    </dl>
                    {v.notes && <p className="mt-2 whitespace-pre-wrap break-words rounded-xl bg-soft px-3 py-2 text-[13px] text-ink-2">{v.notes}</p>}
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex justify-end">
            <Link to={transactionsLink} className="inline-flex min-h-11 items-center rounded-full bg-money/5 px-4 text-sm font-semibold text-money hover:bg-money/10">Edit in Transactions →</Link>
          </div>
        </div>
      )}
    </Modal>
  );
}

/* ---------------------------------------------------------------- display */

type Tone = 'income' | 'expense' | 'transfer';

interface EntryView {
  tone: Tone;
  title: string;
  amount: string;
  details: Array<[string, string]>;
  notes: string | null;
}

const DOT: Record<Tone, string> = { income: 'bg-money', expense: 'bg-down', transfer: 'bg-ink-2/50' };
const CHIP: Record<Tone, string> = { income: 'bg-money/10 text-money', expense: 'bg-down/10 text-down', transfer: 'bg-soft text-ink-2' };
const AMOUNT: Record<Tone, string> = { income: 'text-money', expense: 'text-down', transfer: 'text-ink-2' };

function describeEntry(entry: DayEntry, categories: Map<string, CategoryDTO>, accounts: Map<string, string>): EntryView {
  const name = (id: string) => accounts.get(id) ?? 'Account';
  if (entry.kind === 'tx') {
    const t = entry.tx;
    const income = t.type === 'INCOME';
    const category = t.categoryId ? categories.get(t.categoryId)?.name : undefined;
    return {
      tone: income ? 'income' : 'expense',
      title: t.description || category || (income ? 'Income' : 'Expense'),
      amount: `${income ? '+' : '−'}${formatMoney(t.amount, t.currency)}`,
      details: [
        ['Type', income ? 'Income' : 'Expense'],
        ['Category', category ?? 'Uncategorized'],
        ['Account', name(t.accountId)],
        ['Time', time(t.occurredAt)],
      ],
      notes: t.notes,
    };
  }

  const { out, in: inbound } = entry;
  const leg = out ?? inbound!;
  const from = out ? name(out.accountId) : undefined;
  const to = inbound ? name(inbound.accountId) : undefined;
  const title = leg.description || (from && to ? `${from} → ${to}` : out ? `Transfer out of ${from}` : `Transfer into ${to}`);
  const crossCurrency = out && inbound && out.currency !== inbound.currency;
  // Both legs present: money only moved between the user's own accounts.
  // One leg (account filter): it is a real outflow or inflow for that account.
  const amount = out && inbound
    ? formatMoney(out.amount, out.currency)
    : out ? `−${formatMoney(out.amount, out.currency)}` : `+${formatMoney(inbound!.amount, inbound!.currency)}`;
  const details: Array<[string, string]> = [['Type', 'Transfer']];
  if (from) details.push(['From', from]);
  if (to) details.push(['To', to]);
  if (crossCurrency) details.push(['Received', formatMoney(inbound.amount, inbound.currency)]);
  details.push(['Time', time(entry.at)]);
  return { tone: 'transfer', title, amount, details, notes: out?.notes ?? inbound?.notes ?? null };
}

function MonthStat({ label, value, tone }: { label: string; value: string | null; tone: 'money' | 'down' }) {
  return (
    <div className="min-w-0 rounded-xl bg-soft px-2.5 py-2 sm:px-3">
      <p className="truncate text-[11px] font-medium text-muted sm:text-xs">{label}</p>
      {value === null
        ? <Skeleton className="mt-1 h-5 w-16" />
        : <p className={`mt-0.5 truncate text-sm font-semibold tabular-nums sm:text-base ${tone === 'money' ? 'text-money' : 'text-down'}`}>{value}</p>}
    </div>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return <span className="inline-flex items-center gap-1.5"><span aria-hidden className={`size-2 rounded-full ${className}`} />{label}</span>;
}

function EntryIcon({ tone }: { tone: Tone }) {
  const d = tone === 'income' ? 'M12 19V5M5 12l7-7 7 7' : tone === 'expense' ? 'M12 5v14M19 12l-7 7-7-7' : 'M4 7h11M4 7l3-3M4 7l3 3M20 17H9M20 17l-3-3M20 17l-3 3';
  return <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
}

function ChevronIcon({ dir }: { dir: 'left' | 'right' }) {
  return <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true"><path d={dir === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} /></svg>;
}

/* ------------------------------------------------------------------- data */

interface Cell {
  key: string;
  date: number;
  month: number;
  inMonth: boolean;
}

/** Whole weeks (Sunday first) covering the month, padded with neighbouring days. */
function monthCells(year: number, month: number): Cell[] {
  const first = new Date(Date.UTC(year, month, 1));
  const start = new Date(Date.UTC(year, month, 1 - first.getUTCDay()));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const total = Math.ceil((first.getUTCDay() + daysInMonth) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const d = new Date(start.getTime() + i * 86_400_000);
    return {
      key: dayKey(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()),
      date: d.getUTCDate(),
      month: d.getUTCMonth(),
      inMonth: d.getUTCMonth() === month,
    };
  });
}

/** Groups rows by stored (UTC) date, pairs transfer legs, and totals each day. */
function groupByDay(rows: TransactionDTO[]): Map<string, Day> {
  const days = new Map<string, Day>();
  const transfers = new Map<string, Extract<DayEntry, { kind: 'transfer' }>>();
  const sorted = [...rows].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.id.localeCompare(b.id));

  for (const t of sorted) {
    const key = t.occurredAt.slice(0, 10);
    let day = days.get(key);
    if (!day) {
      day = { key, entries: [], totals: new Map() };
      days.set(key, day);
    }

    if (t.type === 'TRANSFER_OUT' || t.type === 'TRANSFER_IN') {
      const groupKey = t.transferId ?? t.id;
      let entry = transfers.get(groupKey);
      if (!entry) {
        entry = { kind: 'transfer', key: `transfer-${groupKey}`, at: t.occurredAt };
        transfers.set(groupKey, entry);
        day.entries.push(entry);
      }
      if (t.type === 'TRANSFER_OUT') entry.out = t;
      else entry.in = t;
      continue;
    }

    day.entries.push({ kind: 'tx', key: t.id, at: t.occurredAt, tx: t });
    const totals = day.totals.get(t.currency) ?? { income: 0n, expense: 0n };
    if (t.type === 'INCOME') totals.income += moneyToScaled(t.amount);
    else totals.expense += moneyToScaled(t.amount);
    day.totals.set(t.currency, totals);
  }
  return days;
}

function dayKey(year: number, month: number, date: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
}

function parseMonth(value: string | null, fallback: Date): { year: number; month: number } {
  const match = /^(\d{4})-(\d{2})$/.exec(value ?? '');
  // Wall-clock model: the default month is the viewer's local current month.
  if (!match) return { year: fallback.getFullYear(), month: fallback.getMonth() };
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  if (year < 2000 || year > 2100 || month < 0 || month > 11) return { year: fallback.getFullYear(), month: fallback.getMonth() };
  return { year, month };
}

/** "9:30 AM", read as the wall-clock time the user entered. */
function time(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
}

/** "+₱1,200" / "−₱350" with a true minus sign. */
function signed(value: string, currency: string, short = true): string {
  const negative = value.startsWith('-');
  const abs = negative ? value.slice(1) : value;
  const text = short ? formatMoneyShort(abs, currency) : formatMoney(abs, currency);
  return /^0(\.0+)?$/.test(abs) ? text : `${negative ? '−' : '+'}${text}`;
}

// Money stays in fixed-scale integers (4 dp) so day totals never use floats.
function moneyToScaled(value: string): bigint {
  const match = /^(\d+)(?:\.(\d{1,4}))?$/.exec(value);
  if (!match) return 0n;
  return BigInt(match[1] ?? '0') * MONEY_SCALE + BigInt((match[2] ?? '').padEnd(4, '0'));
}

function scaledToMoney(value: bigint): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  return `${negative ? '-' : ''}${(abs / MONEY_SCALE).toString()}.${(abs % MONEY_SCALE).toString().padStart(4, '0')}`;
}
