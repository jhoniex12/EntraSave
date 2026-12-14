import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PageHeader, Skeleton, primaryAction } from '@/components/ui';
import { Modal } from '@/components/modal';
import { TransactionForm } from '@/components/transaction-form';
import { useAuth } from '@/auth/auth-context';
import { ApiError } from '@/lib/api';
import { api } from '@/lib/endpoints';
import { formatMoney, formatMoneyShort, formatRateDate } from '@/lib/format';
import type { AccountDTO, CategoryDTO, MonthResponse, NoteOccurrenceDTO, TransactionDTO } from '@/lib/types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// Weeks start on Monday.
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const MONEY_SCALE = 10_000n;
/**
 * The month endpoint pages at 100 rows; stop after this many pages (2,000 rows)
 * to stay well inside its 120-requests-a-minute rate limit.
 */
const MAX_PAGES = 20;
/** Lines listed inside a desktop day cell (notes first) before "+N more". */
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
 * Month calendar of everything recorded on each day, plus the user's notes and
 * monthly reminders. Selecting a day opens a dialog with the full detail of its
 * notes, transactions and transfers, where notes can be added and edited.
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
  const [notes, setNotes] = useState<NoteOccurrenceDTO[]>([]);
  const [truncated, setTruncated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [openDay, setOpenDay] = useState<string | null>(null);
  // The add-transaction dialog, opened here rather than on the Transactions
  // page: `day` presets its date, `reopen` returns to that day's dialog after.
  const [adding, setAdding] = useState<{ day?: string; reopen: boolean } | null>(null);
  const [reload, setReload] = useState(0);
  // The last day tapped. "+ Add transaction" (header or mobile +) starts on it
  // while it is in the month on screen, otherwise on today in the current month.
  const [pickedDay, setPickedDay] = useState<string | null>(null);
  const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  const addDay = pickedDay?.startsWith(monthPrefix) ? pickedDay : todayKey.startsWith(monthPrefix) ? todayKey : undefined;
  function openDayAt(key: string) {
    setOpenDay(key);
    setPickedDay(key);
  }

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
  }, [year, month, accountId, reload]);

  useEffect(() => { setOpenDay(null); }, [year, month, accountId]);

  // Notes are not tied to an account, so they reload on month change only.
  const loadNotes = useCallback(async () => {
    setNotesError(null);
    try {
      setNotes(await api.notes.list({ year, month }));
    } catch (err) {
      setNotes([]);
      setNotesError(err instanceof ApiError ? err.message : 'Failed to load notes.');
    }
  }, [year, month]);

  useEffect(() => { void loadNotes(); }, [loadNotes]);

  // Ticking is optimistic: the note strikes through at once and reverts if the
  // server refuses. Taps on an occurrence whose request is still in flight are
  // ignored, so two quick taps cannot reach the server out of order.
  const pendingTicks = useRef(new Set<string>());
  const toggleDone = useCallback(async (note: NoteOccurrenceDTO) => {
    const key = `${note.id}|${note.date}`;
    if (pendingTicks.current.has(key)) return;
    pendingTicks.current.add(key);
    const set = (done: boolean) => setNotes((list) => list.map((n) => (n.id === note.id && n.date === note.date ? { ...n, done } : n)));
    set(!note.done);
    setNotesError(null);
    try {
      await api.notes.setDone({ id: note.id, date: note.date, done: !note.done });
    } catch (err) {
      set(note.done);
      setNotesError(err instanceof ApiError ? err.message : 'Failed to update the note.');
    } finally {
      pendingTicks.current.delete(key);
    }
  }, []);
  const doneCount = notes.filter((n) => n.done).length;

  const monthQuery = useCallback(() => {
    const next = new URLSearchParams();
    next.set('month', `${year}-${String(month + 1).padStart(2, '0')}`);
    if (accountId) next.set('account', accountId);
    return next;
  }, [year, month, accountId]);

  // `?add=1` (the mobile + button) opens the add dialog on this page.
  useEffect(() => {
    if (searchParams.get('add') !== '1') return;
    setOpenDay(null);
    setAdding({ day: addDay, reopen: false });
    setSearchParams(monthQuery(), { replace: true });
  }, [searchParams, setSearchParams, monthQuery, addDay]);

  useEffect(() => {
    setSearchParams(monthQuery(), { replace: true });
  }, [monthQuery, setSearchParams]);

  const activeAccounts = accounts.filter((a) => !a.isArchived);
  function closeAdd(saved: boolean) {
    const back = adding?.reopen ? adding.day : undefined;
    setAdding(null);
    if (back) setOpenDay(back);
    if (saved) setReload((n) => n + 1);
  }

  const accountName = useMemo(() => new Map(accounts.map((a) => [a.id, a.name])), [accounts]);
  const categoryById = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const days = useMemo(() => groupByDay(items), [items]);
  const notesByDay = useMemo(() => {
    const map = new Map<string, NoteOccurrenceDTO[]>();
    for (const note of notes) map.set(note.date, [...(map.get(note.date) ?? []), note]);
    return map;
  }, [notes]);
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
        description="See what happened each day and keep notes and reminders. Select a day for the details."
        action={<button type="button" onClick={() => setAdding({ day: addDay, reopen: false })} disabled={activeAccounts.length === 0} className={primaryAction}>+ Add transaction</button>}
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
          {notes.length > 0 && ` · ${notes.length} note${notes.length === 1 ? '' : 's'}${doneCount ? `, ${doneCount} done` : ''}`}
          {summary?.ratesAsOf && ` · Month totals in ${currency}, other currencies estimated at rates from ${formatRateDate(summary.ratesAsOf)}.`}
        </p>
      </section>

      {error && <p role="alert" className="rounded-xl bg-down/10 px-4 py-3 text-sm text-down">{error}</p>}
      {notesError && <p role="alert" className="rounded-xl bg-down/10 px-4 py-3 text-sm text-down">{notesError}</p>}
      {truncated && <p className="rounded-xl bg-warn/10 px-4 py-3 text-sm text-ink-2">This month has more transactions than the calendar can show. Filter by account to see them all.</p>}

      {/* Desktop: the month grid with the notes beside it; smaller screens stack them. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
        <div className="min-w-0 space-y-6">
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
                    notes={notesByDay.get(cell.key) ?? []}
                    isToday={cell.key === todayKey}
                    isFuture={cell.key > todayKey}
                    loading={loading}
                    borders={borders}
                    describe={describe}
                    onOpen={() => openDayAt(cell.key)}
                  />
                );
              })}
            </div>
          </section>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1 text-xs text-muted">
            <Legend className="bg-warn" label="Note" />
            <Legend className="bg-money" label="Income" />
            <Legend className="bg-down" label="Expense" />
            <Legend className="bg-ink-2/50" label="Transfer" />
            <span>Day totals are shown in each transaction's own currency.</span>
          </div>
        </div>

        <NotesPanel notes={notes} month={month} onOpen={openDayAt} onToggleDone={toggleDone} />
      </div>

      {selected && (
        <DayDialog
          day={selected}
          notes={notesByDay.get(selected.key) ?? []}
          describe={describe}
          accountId={accountId}
          onToggleDone={toggleDone}
          onNotesChanged={loadNotes}
          onAddTransaction={activeAccounts.length ? () => { setOpenDay(null); setAdding({ day: selected.key, reopen: true }); } : undefined}
          onClose={() => setOpenDay(null)}
        />
      )}

      {adding && (
        <TransactionForm
          accounts={activeAccounts}
          categories={categories}
          defaultDay={adding.day}
          onClose={() => closeAdd(false)}
          onSaved={() => closeAdd(true)}
        />
      )}
    </div>
  );
}

function DayCell({ cell, day, notes, isToday, isFuture, loading, borders, describe, onOpen }: {
  cell: Cell;
  day: Day | undefined;
  notes: NoteOccurrenceDTO[];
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
  const lines: Array<{ tone: Tone | 'note'; title: string; repeat?: boolean; done?: boolean }> = [
    ...notes.map((n) => ({ tone: 'note' as const, title: n.title, repeat: n.repeat === 'MONTHLY', done: n.done })),
    ...withoutNoted(entries.map(describe), notes),
  ];
  const parts = [
    notes.length ? `${notes.length} note${notes.length === 1 ? '' : 's'}` : '',
    entries.length ? `${entries.length} item${entries.length === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  const label = `${cell.date} ${MONTHS[cell.month]}, ${parts.length ? parts.join(', ') : 'nothing recorded'}`;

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

      {lines.length > 0 && (
        <>
          {/* Phone: coloured dots, one per line. */}
          <span className="flex flex-wrap gap-0.5 px-0.5 sm:hidden" aria-hidden>
            {lines.slice(0, 4).map((v, i) => <span key={i} className={`size-1.5 rounded-full ${v.done ? 'bg-muted/40' : DOT[v.tone]}`} />)}
          </span>
          {/* Larger screens: notes, then the first entries by name. */}
          <ul className="hidden min-w-0 space-y-0.5 sm:block">
            {lines.slice(0, CELL_PREVIEW).map((v, i) => v.tone === 'note' ? (
              <li key={i} className={`flex min-w-0 items-center gap-1 rounded-md px-1 text-[12px] font-medium leading-5 ${v.done ? 'bg-soft text-muted' : 'bg-warn/15 text-ink'}`}>
                {v.done ? <CheckIcon className="size-3 shrink-0 text-money" /> : v.repeat ? <RepeatIcon className="size-3 shrink-0 text-warn" /> : <NoteIcon className="size-3 shrink-0 text-warn" />}
                <span className={`truncate ${v.done ? 'line-through' : ''}`}>{v.title}</span>
              </li>
            ) : (
              <li key={i} className="flex min-w-0 items-center gap-1.5 text-[12px] leading-5 text-ink-2">
                <span aria-hidden className={`size-1.5 shrink-0 rounded-full ${DOT[v.tone]}`} />
                <span className="truncate">{v.title}</span>
              </li>
            ))}
            {lines.length > CELL_PREVIEW && <li className="pl-3 text-[11px] font-medium text-muted">+{lines.length - CELL_PREVIEW} more</li>}
          </ul>
        </>
      )}
      {loading ? (
        <Skeleton className="mt-auto hidden h-3 w-1/2 self-end sm:block" />
      ) : (
        <span className="mt-auto hidden min-w-0 truncate text-right text-[12px] font-semibold tabular-nums sm:block">
          {single
            ? net !== 0n && <span className={net < 0n ? 'text-down' : 'text-money'}>{signed(scaledToMoney(net), single[0])}</span>
            : totals.length > 1 && <span className="font-medium text-muted">{totals.length} currencies</span>}
        </span>
      )}
    </button>
  );
}

/**
 * The month's notes as a list: beside the calendar on desktop, below it on
 * smaller screens (the readable view on phones, where cells show dots).
 */
function NotesPanel({ notes, month, onOpen, onToggleDone }: { notes: NoteOccurrenceDTO[]; month: number; onOpen: (day: string) => void; onToggleDone: (note: NoteOccurrenceDTO) => void }) {
  return (
    <section className="rounded-[20px] border border-line bg-card shadow-panel">
      <header className="px-4 pt-4 sm:px-5">
        <h2 className="text-lg font-semibold tracking-tight text-ink">Notes and reminders</h2>
        <p className="mt-0.5 pb-4 text-[13px] text-muted">{notes.length ? MONTHS[month] : 'Select any day in the calendar to add a note or a monthly reminder.'}</p>
      </header>
      {notes.length > 0 && (
        <ul className="-mt-2 divide-y divide-line px-2 pb-2 sm:px-3">
          {notes.map((note) => (
            <li key={`${note.id}-${note.date}`} className="flex items-center gap-1">
              <DoneToggle note={note} onToggle={() => onToggleDone(note)} />
              <button type="button" onClick={() => onOpen(note.date)} className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-soft">
                <span className="w-10 shrink-0 text-center">
                  <span className="block text-[10px] font-semibold uppercase tracking-wide text-muted">{shortWeekday(note.date)}</span>
                  <span className="block text-lg font-semibold leading-none tabular-nums text-ink">{Number(note.date.slice(8))}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block truncate text-sm font-medium ${note.done ? 'text-muted line-through' : 'text-ink'}`}>{note.title}</span>
                  {note.details && <span className={`block truncate text-[13px] text-muted ${note.done ? 'line-through' : ''}`}>{note.details}</span>}
                </span>
                {/* In the narrow desktop column the badge shrinks to its icon. */}
                {note.repeat === 'MONTHLY' && <span title="Repeats monthly" className="inline-flex shrink-0 items-center gap-1 rounded-full bg-warn/15 px-2 py-0.5 text-[11px] font-semibold text-ink-2 lg:px-1.5"><RepeatIcon className="size-3 text-warn" /><span className="lg:sr-only">Monthly</span></span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

type NoteDraft = { title: string; details: string };
type DialogMode = { kind: 'view' } | { kind: 'new'; draft?: NoteDraft } | { kind: 'edit'; note: NoteOccurrenceDTO } | { kind: 'delete'; note: NoteOccurrenceDTO };

function DayDialog({ day, notes, describe, accountId, onToggleDone, onNotesChanged, onAddTransaction, onClose }: {
  day: Day;
  notes: NoteOccurrenceDTO[];
  describe: (entry: DayEntry) => EntryView;
  accountId: string;
  onToggleDone: (note: NoteOccurrenceDTO) => void;
  onNotesChanged: () => Promise<void>;
  /** Opens the add-transaction dialog on this day; absent when there is no active account. */
  onAddTransaction?: () => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState<DialogMode>({ kind: 'view' });
  const [y, m, d] = day.key.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  const title = date.toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const count = day.entries.length;
  const totals = [...day.totals];
  const monthParam = `${y}-${String(m).padStart(2, '0')}`;
  const transactionsLink = `/transactions?month=${monthParam}${accountId ? `&account=${accountId}` : ''}`;
  const subtitle = [
    notes.length ? `${notes.length} note${notes.length === 1 ? '' : 's'}` : '',
    count ? `${count} transaction${count === 1 ? '' : 's'}` : '',
  ].filter(Boolean).join(' · ') || 'Nothing recorded';

  async function saved() {
    await onNotesChanged();
    setMode({ kind: 'view' });
  }

  if (mode.kind === 'new' || mode.kind === 'edit') {
    return (
      <Modal title={mode.kind === 'new' ? 'New note' : 'Edit note'} subtitle={title} onClose={onClose}>
        <NoteForm day={day.key} note={mode.kind === 'edit' ? mode.note : undefined} draft={mode.kind === 'new' ? mode.draft : undefined} onCancel={() => setMode({ kind: 'view' })} onSaved={saved} />
      </Modal>
    );
  }

  if (mode.kind === 'delete') {
    return (
      <Modal title="Delete note?" subtitle={mode.note.title} onClose={onClose}>
        <DeleteNote note={mode.note} onCancel={() => setMode({ kind: 'view' })} onDeleted={saved} />
      </Modal>
    );
  }

  return (
    <Modal title={title} subtitle={subtitle} size="lg" onClose={onClose}>
      <div className="space-y-6">
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-ink">Notes and reminders</h3>
            <button type="button" onClick={() => setMode({ kind: 'new' })} className="inline-flex min-h-10 shrink-0 items-center rounded-full bg-warn/15 px-4 text-[13px] font-semibold text-ink hover:bg-warn/25">+ Add note</button>
          </div>
          {notes.length === 0 ? (
            <p className="text-[13px] text-muted">No notes on this day.</p>
          ) : (
            <ul className="space-y-2">
              {notes.map((note) => (
                <li key={note.id} className={`rounded-2xl border p-3 sm:p-4 ${note.done ? 'border-line bg-soft/60' : 'border-warn/30 bg-warn/[0.07]'}`}>
                  <div className="flex items-start gap-2">
                    <DoneToggle note={note} onToggle={() => onToggleDone(note)} />
                    <div className="min-w-0 flex-1 pt-2.5">
                      <p className={`break-words text-sm font-semibold ${note.done ? 'text-muted line-through' : 'text-ink'}`}>{note.title}</p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-muted">
                        {note.done && <span className="font-semibold text-money">Done</span>}
                        <span className="inline-flex items-center gap-1">{note.repeat === 'MONTHLY' && <RepeatIcon className="size-3 text-warn" />}{repeatLabel(note)}</span>
                      </p>
                      {note.details && <p className={`mt-2 whitespace-pre-wrap break-words text-[13px] ${note.done ? 'text-muted line-through' : 'text-ink-2'}`}>{note.details}</p>}
                    </div>
                  </div>
                  <div className="mt-2 flex justify-end gap-1">
                    <button type="button" onClick={() => setMode({ kind: 'edit', note })} className="min-h-10 rounded-full px-3 text-[13px] font-semibold text-money hover:bg-money/10">Edit</button>
                    <button type="button" onClick={() => setMode({ kind: 'delete', note })} className="min-h-10 rounded-full px-3 text-[13px] font-semibold text-down hover:bg-down/10">Delete</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-3 border-t border-line pt-5">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-ink">Transactions</h3>
            {onAddTransaction && <button type="button" onClick={onAddTransaction} className="inline-flex min-h-10 shrink-0 items-center rounded-full bg-money/10 px-4 text-[13px] font-semibold text-money hover:bg-money/15">+ Add transaction</button>}
          </div>
          {count === 0 ? (
            <p className="text-[13px] text-muted">No income, expenses or transfers on this day.</p>
          ) : (
            <>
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
                        <div className="mt-1 flex justify-end">
                          <button
                            type="button"
                            onClick={() => setMode({ kind: 'new', draft: noteDraft(v) })}
                            aria-label={`Add ${v.title} as a note`}
                            className="-mr-2 inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold text-ink-2 hover:bg-warn/15"
                          >
                            <NoteIcon className="size-3.5 text-warn" />Add as note
                          </button>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="flex justify-end">
                <Link to={transactionsLink} className="inline-flex min-h-11 items-center rounded-full bg-money/5 px-4 text-sm font-semibold text-money hover:bg-money/10">Edit in Transactions →</Link>
              </div>
            </>
          )}
        </section>
      </div>
    </Modal>
  );
}

const inputClass = 'mt-1.5 block min-h-11 w-full rounded-xl border border-line-strong bg-card px-3 text-sm text-ink outline-none focus:border-money focus:ring-2 focus:ring-money/20';

function NoteForm({ day, note, draft, onCancel, onSaved }: {
  day: string;
  note?: NoteOccurrenceDTO;
  /** Starting text for a new note, e.g. copied from one of the day's transactions. */
  draft?: NoteDraft;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  // Editing a monthly reminder edits the whole series, so its date is the start date.
  const [date, setDate] = useState(note ? note.startDate : day);
  const [title, setTitle] = useState(note?.title ?? draft?.title ?? '');
  const [details, setDetails] = useState(note?.details ?? draft?.details ?? '');
  const [monthly, setMonthly] = useState(note?.repeat === 'MONTHLY');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  async function submit(e: FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setFieldErrors({});
    const repeat = monthly ? 'MONTHLY' as const : 'NONE' as const;
    try {
      if (note) await api.notes.update({ id: note.id, date, title, details: details.trim() || null, repeat });
      else await api.notes.create({ date, title, details: details.trim() || undefined, repeat });
      await onSaved();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.fieldErrors ? null : err.message);
        setFieldErrors(err.fieldErrors ?? {});
      } else {
        setError('Failed to save the note.');
      }
      setPending(false);
    }
  }

  const fieldError = (name: string) => fieldErrors[name]?.[0] && <span className="mt-1 block text-[12px] font-normal text-down">{fieldErrors[name]?.[0]}</span>;
  const dayOfMonth = Number(date.slice(8)) || 1;

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block text-sm font-medium text-ink-2">Title
        <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} autoFocus placeholder="e.g. Pay electricity bill" className={inputClass} />
        {fieldError('title')}
      </label>
      <label className="block text-sm font-medium text-ink-2">Details <span className="font-normal text-muted">(optional)</span>
        <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={1000} rows={3} className={`${inputClass} py-2.5`} />
        {fieldError('details')}
      </label>
      <label className="block text-sm font-medium text-ink-2">{monthly ? 'Starts on' : 'Date'}
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required min="2000-01-01" max="2100-12-31" className={inputClass} />
        {fieldError('date')}
      </label>
      <label className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-line-strong px-3 py-3">
        <input type="checkbox" checked={monthly} onChange={(e) => setMonthly(e.target.checked)} className="mt-0.5 size-4 accent-money" />
        <span className="text-sm">
          <span className="block font-medium text-ink">Repeat every month</span>
          <span className="block text-[12px] text-muted">On day {dayOfMonth} of each month{dayOfMonth > 28 ? ', or the last day in shorter months' : ''}.</span>
        </span>
      </label>
      {error && <p role="alert" className="rounded-xl bg-down/10 px-3 py-2 text-sm text-down">{error}</p>}
      <div className="flex gap-3 border-t border-line pt-4 sm:justify-end">
        <button type="button" onClick={onCancel} disabled={pending} className="min-h-11 flex-1 rounded-full border border-line-strong px-5 text-sm font-semibold text-ink-2 hover:bg-soft sm:flex-none">Cancel</button>
        <button disabled={pending || !title.trim()} className={`${primaryAction} flex-1 sm:flex-none`}>{pending ? 'Saving…' : 'Save note'}</button>
      </div>
    </form>
  );
}

function DeleteNote({ note, onCancel, onDeleted }: { note: NoteOccurrenceDTO; onCancel: () => void; onDeleted: () => Promise<void> }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setPending(true);
    setError(null);
    try {
      await api.notes.remove(note.id);
      await onDeleted();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to delete the note.');
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-2">
        {note.repeat === 'MONTHLY'
          ? 'This is a monthly reminder. Deleting it removes it from every month, past and future.'
          : 'This note will be deleted.'}
      </p>
      {error && <p role="alert" className="rounded-xl bg-down/10 px-3 py-2 text-sm text-down">{error}</p>}
      <div className="flex gap-3 border-t border-line pt-4 sm:justify-end">
        <button type="button" onClick={onCancel} disabled={pending} className="min-h-11 flex-1 rounded-full border border-line-strong px-5 text-sm font-semibold text-ink-2 hover:bg-soft sm:flex-none">Cancel</button>
        <button type="button" onClick={() => void confirm()} disabled={pending} className="min-h-11 flex-1 rounded-full bg-down px-5 text-sm font-semibold text-white disabled:opacity-50 sm:flex-none">{pending ? 'Deleting…' : 'Delete'}</button>
      </div>
    </div>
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

const DOT: Record<Tone | 'note', string> = { note: 'bg-warn', income: 'bg-money', expense: 'bg-down', transfer: 'bg-ink-2/50' };
const CHIP: Record<Tone, string> = { income: 'bg-money/10 text-money', expense: 'bg-down/10 text-down', transfer: 'bg-soft text-ink-2' };
const AMOUNT: Record<Tone, string> = { income: 'text-money', expense: 'text-down', transfer: 'text-ink-2' };

/**
 * The day's entries minus those a note on the same day already stands for: a
 * note made with "Add as note" carries the transaction's name, and the cell
 * would otherwise list the same thing twice. Each note hides at most one entry.
 */
function withoutNoted(views: EntryView[], notes: NoteOccurrenceDTO[]): EntryView[] {
  const key = (title: string) => title.trim().slice(0, 120).toLowerCase();
  const noted = new Map<string, number>();
  for (const n of notes) noted.set(key(n.title), (noted.get(key(n.title)) ?? 0) + 1);
  return views.filter((v) => {
    const left = noted.get(key(v.title)) ?? 0;
    if (left === 0) return true;
    noted.set(key(v.title), left - 1);
    return false;
  });
}

/**
 * A new note's starting text from a transaction: its name as the title, and its
 * amount, category/accounts and notes as the details. Lengths match the form's
 * limits; the user can edit everything before saving.
 */
function noteDraft(v: EntryView): NoteDraft {
  const facts = v.details
    .filter(([term]) => term !== 'Type' && term !== 'Time')
    .map(([term, value]) => (term === 'From' ? `from ${value}` : term === 'To' ? `to ${value}` : term === 'Received' ? `received ${value}` : value));
  const details = [[v.amount, ...facts].join(' · '), v.notes?.trim()].filter(Boolean).join('\n');
  return { title: v.title.slice(0, 120), details: details.slice(0, 1000) };
}

function repeatLabel(note: NoteOccurrenceDTO): string {
  if (note.repeat !== 'MONTHLY') return 'One-off note';
  const day = Number(note.startDate.slice(8));
  return `Repeats monthly on day ${day}${day > 28 ? ' (or the last day)' : ''}, since ${formatDay(note.startDate)}`;
}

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

/** Round tick box for a note occurrence; a 44px target around a 24px circle. */
function DoneToggle({ note, onToggle }: { note: NoteOccurrenceDTO; onToggle: () => void }) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={note.done}
      aria-label={`Done: ${note.title}`}
      title={note.done ? 'Mark as not done' : 'Mark as done'}
      onClick={onToggle}
      className="group/tick grid size-11 shrink-0 touch-manipulation place-items-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-money/50"
    >
      <span className={`grid size-6 place-items-center rounded-full border-2 transition ${note.done ? 'border-money bg-money text-on-money' : 'border-warn/70 bg-card text-transparent group-hover/tick:text-warn'}`}>
        <CheckIcon className="size-3.5" />
      </span>
    </button>
  );
}

function CheckIcon({ className }: { className: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>;
}

function NoteIcon({ className }: { className: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h14v11l-5 5H5zM14 20v-5h5M8 9h8M8 13h4" /></svg>;
}

function RepeatIcon({ className }: { className: string }) {
  return <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3" /></svg>;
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

/** Whole weeks (Monday first) covering the month, padded with neighbouring days. */
function monthCells(year: number, month: number): Cell[] {
  // Days between the Monday that starts the first week and the 1st (0 to 6).
  const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() + 6) % 7;
  const start = new Date(Date.UTC(year, month, 1 - lead));
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const total = Math.ceil((lead + daysInMonth) / 7) * 7;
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

/** "YYYY-MM-DD" -> "5 Dec 2026". */
function formatDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}

/** "YYYY-MM-DD" -> "Fri". */
function shortWeekday(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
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
