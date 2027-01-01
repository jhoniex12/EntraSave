import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '@/lib/endpoints';
import { ApiError } from '@/lib/api';
import type { SharedAccountMonthDTO } from '@/lib/types';
import { accountTypeLabel, formatMoney, formatSignedMoney } from '@/lib/format';
import { Modal } from '@/components/modal';
import { Skeleton } from '@/components/ui';
import { useAuth } from '@/auth/auth-context';

/**
 * Read-only view of an account someone shared with you: one month at a time,
 * with its balances, money in and out, and transactions. There is nothing to
 * edit here; the server refuses changes to shared accounts regardless.
 */
export function SharedAccountPage() {
  const { shareId = '' } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const now = new Date();
  const thisYear = now.getUTCFullYear();
  const thisMonth = now.getUTCMonth();
  const [year, setYear] = useState(thisYear);
  const [month, setMonth] = useState(thisMonth);
  const [data, setData] = useState<SharedAccountMonthDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    const n = ++seq.current;
    setLoading(true);
    api.shares.month({ shareId, year, month })
      .then((next) => {
        if (n !== seq.current) return;
        setData(next);
        setError(null);
      })
      .catch((err) => {
        if (n !== seq.current) return;
        if (err instanceof ApiError && err.code === 'NOT_FOUND') setMissing(true);
        else setError(err instanceof ApiError ? err.message : 'Couldn’t load this account.');
      })
      .finally(() => { if (n === seq.current) setLoading(false); });
  }, [shareId, year, month]);

  useEffect(() => {
    if (data) document.title = `${data.account.name} (shared) | EntraSave`;
  }, [data]);

  function step(delta: number) {
    const date = new Date(Date.UTC(year, month + delta, 1));
    setYear(date.getUTCFullYear());
    setMonth(date.getUTCMonth());
  }

  if (missing) {
    return (
      <div className="mx-auto max-w-md space-y-4 py-12 text-center">
        <h1 className="text-xl font-semibold text-ink">This account isn’t shared with you any more</h1>
        <p className="text-sm text-muted">The owner may have stopped sharing it, archived it or deleted it.</p>
        <Link to="/accounts" className="inline-flex min-h-11 items-center rounded-full bg-forest px-5 text-sm font-semibold text-on-forest">Back to accounts</Link>
      </div>
    );
  }

  const account = data?.account;
  const currency = account?.currency ?? 'AUD';
  const isLatest = year === thisYear && month === thisMonth;
  const label = new Date(Date.UTC(year, month, 1)).toLocaleDateString('en-AU', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  return (
    <div className="min-w-0 space-y-5 pb-10">
      <Link to="/accounts" className="-ml-2 inline-flex min-h-11 items-center gap-1 rounded-full px-2 text-sm text-muted hover:text-ink">
        <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        Accounts
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-semibold tracking-[-0.04em] text-ink sm:text-[32px]">{account?.name ?? 'Shared account'}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            <span className="rounded-full bg-soft px-2.5 py-0.5 text-[12px] font-medium text-ink-2">View only</span>
            {account && <span className="min-w-0 truncate">Shared by {account.owner.name} ({account.owner.email}) · {accountTypeLabel(account.type)} · {account.currency}</span>}
          </p>
        </div>
        {account && <button type="button" onClick={() => setConfirmLeave(true)} className="min-h-11 shrink-0 self-start rounded-full border border-line px-4 text-sm font-medium text-ink-2 hover:bg-soft">Leave</button>}
      </div>

      {error && <p role="alert" className="rounded-xl border border-down/20 bg-down/[.06] px-4 py-3 text-[13px] text-ink">{error}</p>}

      <div className="-ml-2 flex items-center gap-0.5 text-sm">
        <button type="button" onClick={() => step(-1)} aria-label="Previous month" className="grid size-11 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink">
          <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
        </button>
        <span className="min-w-[8.5rem] text-center font-medium text-ink-2" aria-live="polite">{label}</span>
        <button type="button" onClick={() => step(1)} disabled={isLatest} aria-label="Next month" className="grid size-11 place-items-center rounded-full text-muted hover:bg-soft hover:text-ink disabled:opacity-30 disabled:hover:bg-transparent">
          <svg aria-hidden viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><path d="m9 18 6-6-6-6" /></svg>
        </button>
        {!isLatest && <button type="button" onClick={() => { setYear(thisYear); setMonth(thisMonth); }} className="ml-1 min-h-11 rounded-full px-3 text-[13px] font-semibold text-money hover:bg-money/10">Today</button>}
      </div>

      <div className={`space-y-5 transition-opacity ${loading && data ? 'opacity-40' : ''}`} aria-busy={loading}>
        <section aria-label="Month figures" className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Figure label="Current balance" value={account ? formatMoney(account.currentBalance, currency) : null} sub={account?.baseCurrencyBalance ? `≈ ${formatMoney(account.baseCurrencyBalance, user?.baseCurrency ?? 'AUD')}` : undefined} />
          <Figure label={`Money in · ${shortMonth(year, month)}`} value={data ? formatMoney(data.income, currency) : null} tone="money" />
          <Figure label={`Money out · ${shortMonth(year, month)}`} value={data ? formatMoney(data.expense, currency) : null} />
          <Figure label="Net" value={data ? formatSignedMoney(data.net, currency, false) : null} tone={data && data.net.startsWith('-') ? 'down' : undefined} />
        </section>
        {data && (
          <p className="text-[13px] text-muted tnum">
            Started {label} at {formatMoney(data.startingBalance, currency)}; {isLatest ? 'now' : 'ended at'} {formatMoney(data.endingBalance, currency)}. Money in and out include transfers.
          </p>
        )}

        <section className="rounded-2xl border border-line bg-card p-2 shadow-panel sm:p-3">
          <h2 className="px-2 pb-1 pt-1 text-[15px] font-semibold text-ink">Transactions</h2>
          {!data ? (
            <div className="space-y-2 p-2">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : data.transactions.length === 0 ? (
            <p className="px-2 py-6 text-center text-sm text-muted">No transactions in {label}.</p>
          ) : (
            <ul>
              {data.transactions.map((t) => {
                const inflow = t.type === 'INCOME' || t.type === 'TRANSFER_IN';
                const transfer = t.type === 'TRANSFER_IN' || t.type === 'TRANSFER_OUT';
                const date = new Date(t.occurredAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
                const what = t.description || (transfer ? 'Transfer' : t.categoryName ?? 'Transaction');
                const detail = transfer ? (inflow ? 'Transfer in' : 'Transfer out') : t.categoryName ?? 'Uncategorised';
                return (
                  <li key={t.id} className="flex min-h-14 items-center gap-3 rounded-[10px] px-2 py-1.5 sm:px-3">
                    <span className="w-12 shrink-0 text-[12px] text-muted tnum">{date}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] text-ink">{what}</span>
                      <span className="block truncate text-[12px] text-muted">{detail}</span>
                    </span>
                    <span className={`shrink-0 text-[14px] font-medium tnum ${transfer ? 'text-ink-2' : t.type === 'INCOME' ? 'text-money' : 'text-ink'}`}>
                      {inflow ? '+' : '−'}{formatMoney(t.amount, t.currency)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
          {data?.truncated && <p className="px-2 pb-2 text-[12px] text-muted">Showing the latest {data.transactions.length} transactions of this month.</p>}
        </section>
      </div>

      {confirmLeave && account && (
        <LeaveDialog
          shareId={shareId}
          accountName={account.name}
          ownerName={account.owner.name}
          onClose={() => setConfirmLeave(false)}
          onLeft={() => navigate('/accounts', { replace: true })}
        />
      )}
    </div>
  );
}

function LeaveDialog({ shareId, accountName, ownerName, onClose, onLeft }: { shareId: string; accountName: string; ownerName: string; onClose: () => void; onLeft: () => void }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function leave() {
    setPending(true);
    setError(null);
    try {
      await api.shares.leave(shareId);
      onLeft();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Couldn’t leave. Please try again.');
      setPending(false);
    }
  }
  return (
    <Modal title={`Leave “${accountName}”?`} subtitle={`You’ll stop seeing it. ${ownerName} can share it with you again with a new link.`} onClose={onClose}>
      {error && <p role="alert" className="mb-3 rounded-xl border border-down/20 bg-down/[.06] px-3 py-2 text-[13px] text-ink">{error}</p>}
      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="min-h-11 rounded-full border border-line px-5 text-sm font-semibold text-ink-2 hover:bg-soft">Cancel</button>
        <button type="button" disabled={pending} onClick={() => void leave()} className="min-h-11 rounded-full bg-down px-5 text-sm font-semibold text-white hover:bg-down/90 disabled:opacity-60">{pending ? 'Leaving…' : 'Leave'}</button>
      </div>
    </Modal>
  );
}

function Figure({ label, value, sub, tone }: { label: string; value: string | null; sub?: string; tone?: 'money' | 'down' }) {
  return (
    <div className="min-w-0 rounded-2xl border border-line bg-card px-4 py-3.5 shadow-panel">
      <p className="truncate text-[12px] font-medium text-muted">{label}</p>
      {value === null
        ? <Skeleton className="mt-2 h-6 w-24" />
        : <p className={`mt-1 truncate text-lg font-semibold tracking-tight tnum ${tone === 'money' ? 'text-money' : tone === 'down' ? 'text-down' : 'text-ink'}`} title={value}>{value}</p>}
      {sub && <p className="mt-0.5 truncate text-[12px] text-muted tnum">{sub}</p>}
    </div>
  );
}

function shortMonth(year: number, month: number): string {
  return new Date(Date.UTC(year, month, 1)).toLocaleDateString('en-AU', { month: 'short', timeZone: 'UTC' });
}
