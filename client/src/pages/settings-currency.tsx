import { useEffect, useState } from 'react';
import { api } from '@/lib/endpoints';
import { ApiError } from '@/lib/api';
import { SUPPORTED_CURRENCIES } from '@/lib/currencies';
import { formatRateDate } from '@/lib/format';
import type { FxRatesDTO } from '@/lib/types';
import { useAuth } from '@/auth/auth-context';
import { SettingsBackLink } from '@/pages/settings';

const inputClass = 'mt-1.5 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-neutral-900 outline-none focus:border-emerald-600 focus:ring-2 focus:ring-emerald-100';

export function SettingsCurrencyPage() {
  const { user, refresh } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [rates, setRates] = useState<FxRatesDTO | null>(null);
  const [ratesError, setRatesError] = useState<string | null>(null);
  const baseCurrency = user?.baseCurrency ?? 'AUD';

  useEffect(() => {
    let cancelled = false;
    setRatesError(null);
    api.fx.rates(baseCurrency)
      .then((next) => { if (!cancelled) setRates(next); })
      .catch((err) => { if (!cancelled) setRatesError(err instanceof ApiError ? err.message : 'Exchange rates are unavailable right now.'); });
    return () => { cancelled = true; };
  }, [baseCurrency]);

  async function updateCurrency(currency: string) {
    setPending(true);
    setError(null);
    try {
      await api.users.updateCurrency({ currency });
      await refresh();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to update currency.');
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-6 pb-10">
      <SettingsBackLink />
      <div><h1 className="text-2xl font-semibold tracking-tight text-neutral-900 sm:text-3xl">Base currency</h1><p className="mt-1 text-sm text-neutral-500">Dashboard, budget, and all-account totals are shown in this currency. Each account keeps its own currency.</p></div>

      {error && <p className="rounded-lg bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>}

      <section className="overflow-hidden rounded-3xl border border-neutral-200/80 bg-white shadow-sm"><div className="p-5 sm:p-6">
        <select
          value={baseCurrency}
          disabled={pending}
          onChange={(event) => void updateCurrency(event.target.value)}
          className={`${inputClass} max-w-md`}
        >
          {SUPPORTED_CURRENCIES.map((currency) => (
            <option key={currency.code} value={currency.code}>{currency.code} — {currency.name} ({currency.symbol})</option>
          ))}
        </select>
        <p className="mt-3 text-xs text-neutral-400">Budget limits and monthly starting-balance overrides are read in this currency; changing it does not convert them.</p>
      </div></section>

      <section className="overflow-hidden rounded-3xl border border-neutral-200/80 bg-white shadow-sm">
        <div className="border-b border-neutral-100 px-5 py-4 sm:px-6">
          <h2 className="text-sm font-semibold text-neutral-800">Exchange rates</h2>
          <p className="mt-0.5 text-xs text-neutral-500">Accounts in other currencies are converted to {baseCurrency} at the latest reference rate. Converted totals are estimates; your recorded amounts never change.</p>
        </div>
        {ratesError ? <p className="px-5 py-4 text-sm text-amber-700 sm:px-6">{ratesError}</p>
          : !rates ? <p className="px-5 py-4 text-sm text-neutral-400 sm:px-6">Loading rates…</p>
          : <>
            <ul className="grid grid-cols-1 divide-y divide-neutral-100 sm:grid-cols-2 sm:divide-y-0">
              {SUPPORTED_CURRENCIES.filter((currency) => currency.code !== rates.base && rates.rates[currency.code]).map((currency) => (
                <li key={currency.code} className="flex min-w-0 items-center justify-between gap-3 px-5 py-2.5 text-sm sm:px-6">
                  <span className="min-w-0 truncate text-neutral-600"><span className="font-semibold text-neutral-800">{currency.code}</span> {currency.name}</span>
                  <span className="shrink-0 tabular-nums text-neutral-800">1 {rates.base} = {rates.rates[currency.code]}</span>
                </li>
              ))}
            </ul>
            <p className="border-t border-neutral-100 px-5 py-3 text-[11px] text-neutral-400 sm:px-6">{rates.source}, published {formatRateDate(rates.asOf)}.</p>
          </>}
      </section>
    </div>
  );
}
