import { useEffect, useRef, useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { api } from '@/lib/endpoints';
import { ApiError } from '@/lib/api';
import type { AccountDTO, CategoryDTO } from '@/lib/types';
import { formatMoney, formatRateDate, toDateTimeLocalValue, dateTimeLocalToISO } from '@/lib/format';
import { roundToCurrency } from '@/lib/money';

/**
 * The add-transaction dialog: income, expense, or a transfer between accounts.
 * `defaultDay` ("YYYY-MM-DD") starts the date on that day at the current time,
 * e.g. when opened from a day in the calendar.
 */
export function TransactionForm({ accounts, categories, defaultDay, onClose, onSaved }: {
  accounts: AccountDTO[];
  categories: CategoryDTO[];
  defaultDay?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [toAccountId, setToAccountId] = useState(accounts[1]?.id ?? '');
  const [type, setType] = useState('EXPENSE');
  // One key per open form = one logical create. Retries of this submit (double-
  // click, refresh, timeout) reuse it so the server dedupes instead of inserting
  // a duplicate transaction (or transfer).
  const idempotencyKey = useRef('');
  if (!idempotencyKey.current) idempotencyKey.current = crypto.randomUUID();
  const isTransfer = type === 'TRANSFER';
  const visibleCategories = categories.filter((category) => category.kind === type);
  const selectedCurrency = accounts.find((account) => account.id === accountId)?.currency ?? '';
  // The destination must differ from the source; keep the selection valid.
  const toOptions = accounts.filter((account) => account.id !== accountId);
  const effectiveToAccountId = toOptions.some((account) => account.id === toAccountId)
    ? toAccountId
    : (toOptions[0]?.id ?? '');
  const toCurrency = accounts.find((account) => account.id === effectiveToAccountId)?.currency ?? '';
  // Between accounts in different currencies, the user records the amount that
  // actually arrived. It is prefilled with an estimate until they edit it.
  const crossCurrency = isTransfer && Boolean(selectedCurrency) && Boolean(toCurrency) && selectedCurrency !== toCurrency;
  const [amount, setAmount] = useState('');
  const [toAmount, setToAmount] = useState('');
  const [toAmountEdited, setToAmountEdited] = useState(false);
  const [estimate, setEstimate] = useState<{ amount: string; ratesAsOf: string | null } | null>(null);
  const [estimateError, setEstimateError] = useState<string | null>(null);

  useEffect(() => {
    setToAmountEdited(false);
    setToAmount('');
    setEstimate(null);
  }, [selectedCurrency, toCurrency]);

  useEffect(() => {
    setEstimateError(null);
    if (!crossCurrency || !/^\d{1,15}(\.\d{1,4})?$/.test(amount.trim())) {
      setEstimate(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      api.fx.convert({ amount: amount.trim(), from: selectedCurrency, to: toCurrency })
        .then((result) => {
          if (cancelled) return;
          const rounded = roundToCurrency(result.amount, toCurrency);
          setEstimate({ amount: rounded, ratesAsOf: result.ratesAsOf });
          if (!toAmountEdited) setToAmount(rounded);
        })
        .catch((err) => {
          if (!cancelled) setEstimateError(err instanceof ApiError ? err.message : 'Could not estimate the exchange rate.');
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [amount, crossCurrency, selectedCurrency, toCurrency, toAmountEdited]);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !pending) onClose();
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [onClose, pending]);

  function close() {
    if (!pending) {
      setError(null);
      onClose();
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    const f = new FormData(e.currentTarget);
    const categoryId = String(f.get('categoryId') || '');
    // A category is required for income/expense (transfers don't use one). Don't
    // proceed until one is picked.
    if (!isTransfer && !categoryId) {
      setError('Please select a category.');
      return;
    }
    setPending(true);
    try {
      if (isTransfer) {
        await api.transactions.transfer({
          fromAccountId: accountId,
          toAccountId: effectiveToAccountId,
          amount: String(f.get('amount')),
          toAmount: crossCurrency ? toAmount.trim() : undefined,
          description: String(f.get('description') || '') || undefined,
          occurredAt: dateTimeLocalToISO(String(f.get('occurredAt'))),
          idempotencyKey: idempotencyKey.current,
        });
      } else {
        await api.transactions.create({
          accountId: String(f.get('accountId')),
          type: String(f.get('type')),
          amount: String(f.get('amount')),
          categoryId: categoryId || undefined,
          description: String(f.get('description') || '') || undefined,
          occurredAt: dateTimeLocalToISO(String(f.get('occurredAt'))),
          idempotencyKey: idempotencyKey.current,
        });
      }
      onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save.');
    } finally {
      setPending(false);
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-6">
      <button type="button" className="absolute inset-0 cursor-default bg-neutral-950/45 backdrop-blur-[2px]" onClick={close} aria-label="Close add transaction dialog" />
      <section role="dialog" aria-modal="true" aria-labelledby="add-transaction-title" className="relative max-h-[calc(100dvh-0.5rem)] w-full overflow-y-auto overscroll-contain rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] shadow-2xl sm:max-h-[92vh] sm:max-w-lg sm:rounded-2xl sm:pb-0">
        <div className="flex items-start justify-between border-b border-neutral-100 bg-gradient-to-r from-white to-emerald-50/50 px-6 py-5">
          <div><p className="mb-1 text-xs font-semibold uppercase tracking-[0.16em] text-emerald-600">New activity</p><h2 id="add-transaction-title" className="text-lg font-semibold text-neutral-900">Add a transaction</h2></div>
          <button type="button" onClick={close} disabled={pending} className="grid min-h-11 min-w-11 place-items-center rounded-full text-xl leading-none text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700 disabled:opacity-50 sm:min-h-9 sm:min-w-9" aria-label="Close">×</button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4 px-6 py-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block"><span className="mb-1.5 block text-sm font-medium text-neutral-700">{isTransfer ? 'From account' : 'Account'}</span><select name="accountId" value={accountId} onChange={(event) => setAccountId(event.target.value)} required className="min-h-12 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-neutral-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100">{accounts.map((account) => <option key={account.id} value={account.id}>{account.name} ({account.currency})</option>)}</select></label>
            <label className="block"><span className="mb-1.5 block text-sm font-medium text-neutral-700">Type</span><select name="type" value={type} onChange={(event) => setType(event.target.value)} className="min-h-12 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-neutral-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"><option value="EXPENSE">Expense · money out</option><option value="INCOME">Income · money in</option>{accounts.length >= 2 && <option value="TRANSFER">Transfer · between accounts</option>}</select></label>
          </div>

          {isTransfer ? (
            <label className="block"><span className="mb-1.5 block text-sm font-medium text-neutral-700">To account</span><select value={effectiveToAccountId} onChange={(event) => setToAccountId(event.target.value)} required className="min-h-12 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-neutral-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100">{toOptions.map((account) => <option key={account.id} value={account.id}>{account.name} ({account.currency})</option>)}</select></label>
          ) : (
            <label className="block"><span className="mb-1.5 flex items-center justify-between gap-3 text-sm font-medium text-neutral-700"><span>Category</span><Link to="/settings/categories" className="text-xs font-semibold text-emerald-600 transition hover:text-emerald-700 hover:underline">Add or edit categories in Settings →</Link></span><select name="categoryId" defaultValue="" className="min-h-12 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-neutral-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100">{visibleCategories.length === 0 ? <option value="">No categories available — add one in Settings</option> : <option value="">Select a category</option>}{visibleCategories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          )}

          <label className="block"><span className="mb-1.5 block text-sm font-medium text-neutral-700">Amount</span><div className="flex min-h-12 items-center rounded-xl border border-neutral-300 px-3 transition focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-100"><span className="select-none pr-2 text-sm font-semibold text-neutral-400">{selectedCurrency || '—'}</span><input name="amount" inputMode="decimal" placeholder="0.00" autoFocus required value={amount} onChange={(event) => setAmount(event.target.value)} className="min-w-0 flex-1 bg-transparent py-2.5 text-neutral-900 outline-none" /></div></label>
          {crossCurrency && (
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-neutral-700">Amount received</span>
              <div className="flex min-h-12 items-center rounded-xl border border-neutral-300 px-3 transition focus-within:border-emerald-500 focus-within:ring-2 focus-within:ring-emerald-100"><span className="select-none pr-2 text-sm font-semibold text-neutral-400">{toCurrency}</span><input name="toAmount" inputMode="decimal" placeholder="0.00" required value={toAmount} onChange={(event) => { setToAmount(event.target.value); setToAmountEdited(true); }} className="min-w-0 flex-1 bg-transparent py-2.5 text-neutral-900 outline-none" /></div>
              <span className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-normal text-neutral-400">
                {estimateError
                  ? <span className="text-amber-700">{estimateError} Enter the amount received.</span>
                  : estimate
                    ? <span>Estimated {formatMoney(estimate.amount, toCurrency)}{estimate.ratesAsOf ? ` at the ${formatRateDate(estimate.ratesAsOf)} reference rate` : ''}. Enter what actually arrived if your bank used a different rate.</span>
                    : <span>Enter the amount that arrived in {toCurrency}.</span>}
                {estimate && toAmountEdited && toAmount !== estimate.amount && <button type="button" onClick={() => { setToAmount(estimate.amount); setToAmountEdited(false); }} className="min-h-6 font-semibold text-emerald-600 hover:underline">Use estimate</button>}
              </span>
            </label>
          )}
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-neutral-700">Description <span className="font-normal text-neutral-400">(optional)</span></span><input name="description" placeholder="What was this for?" maxLength={200} className="min-h-12 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" /></label>
          <label className="block"><span className="mb-1.5 block text-sm font-medium text-neutral-700">Date and time</span><input name="occurredAt" type="datetime-local" required defaultValue={defaultDateTime(defaultDay)} className="min-h-12 w-full rounded-xl border border-neutral-300 px-3 py-2.5 text-neutral-900 outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" /></label>
          {error && <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          <div className="flex justify-end gap-3 border-t border-neutral-100 pt-4"><button type="button" onClick={close} disabled={pending} className="min-h-11 rounded-xl border border-neutral-300 px-4 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50 disabled:opacity-50">Cancel</button><button type="submit" disabled={pending} className="min-h-11 rounded-xl bg-emerald-600 px-5 text-sm font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50">{pending ? 'Adding…' : 'Add transaction'}</button></div>
        </form>
      </section>
    </div>,
    document.body,
  );
}

/** Now, or the current time of day on `day` when one is given. */
function defaultDateTime(day?: string): string {
  const now = toDateTimeLocalValue(new Date());
  return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? `${day}${now.slice(10)}` : now;
}
