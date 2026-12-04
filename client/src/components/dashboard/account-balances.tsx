import { Link } from 'react-router-dom';
import type { AccountSummaryDTO } from '@/lib/types';
import { accountTypeLabel, formatMoney, formatMoneyShort, formatRate, formatRateDate, formatShare } from '@/lib/format';
import { EmptyHint, Panel, PanelLink, ShareBar } from '@/components/ui';

const MAX_ROWS = 6;

/**
 * Current balances ranked by size, in the base currency so they compare (and
 * add up to the Balance tile). A foreign account shows "≈" in base, with its own
 * amount and the rate used on the second line ("A$1,200 · 1 AUD = ₱37.12");
 * without rates it keeps its own currency and no bar.
 */
export function AccountBalances({ accounts, baseCurrency }: { accounts: AccountSummaryDTO[]; baseCurrency: string }) {
  const rows = accounts
    .map((account) => {
      const foreign = account.currency !== baseCurrency;
      const base = foreign ? account.baseCurrencyBalance : account.currentBalance;
      return { account, foreign, base: base === null ? null : Number(base) };
    })
    .sort((a, b) => (b.base ?? -Infinity) - (a.base ?? -Infinity));
  const positive = rows.reduce((sum, row) => sum + Math.max(0, row.base ?? 0), 0);
  const max = Math.max(1, ...rows.map((row) => row.base ?? 0));
  const visible = rows.slice(0, MAX_ROWS);

  return (
    <Panel title="Accounts" meta={rows.length > 0 ? String(rows.length) : undefined} action={<PanelLink to="/accounts">Manage</PanelLink>}>
      {rows.length === 0
        ? <EmptyHint text="Your accounts and their balances show here." to="/accounts" action="Add an account" />
        : <ul>
            {visible.map(({ account, foreign, base }) => (
              <li key={account.id}>
                <Link
                  to={`/transactions?account=${account.id}`}
                  data-tip={foreignTip(account, baseCurrency)}
                  className="group relative flex h-14 items-center gap-3 rounded-[10px] px-3 pb-1.5 hover:bg-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-money/40"
                >
                  {base !== null && base > 0 && <ShareBar pct={(100 * base) / max} tone="money" />}
                  <span className="relative min-w-0 flex-1">
                    <span className="block truncate text-[14px] text-ink">{account.name}</span>
                    <span className="block truncate text-[12px] text-muted tnum">{foreign ? [formatMoneyShort(account.currentBalance, account.currency), account.exchangeRate && `1 ${account.currency} = ${formatRate(account.exchangeRate, baseCurrency)}`].filter(Boolean).join(' · ') : accountTypeLabel(account.type)}</span>
                  </span>
                  <span className={`relative text-[14px] tnum ${base !== null && base < 0 ? 'text-down' : 'text-ink'}`}>
                    {base === null ? formatMoneyShort(account.currentBalance, account.currency) : `${foreign ? '≈ ' : ''}${formatMoneyShort(String(base), baseCurrency)}`}
                  </span>
                  <span className="relative w-10 text-right text-[13px] text-muted tnum">{base !== null && base > 0 && positive > 0 ? formatShare((100 * base) / positive) : '—'}</span>
                </Link>
              </li>
            ))}
            {rows.length > MAX_ROWS && <li className="px-3 pt-1 text-[12px] text-muted"><Link to="/accounts" className="hover:text-ink">+{rows.length - MAX_ROWS} more</Link></li>}
          </ul>}
    </Panel>
  );
}

/** Exact own-currency balance; for a converted account, the estimate and where its rate came from. */
function foreignTip(account: AccountSummaryDTO, baseCurrency: string): string {
  const own = formatMoney(account.currentBalance, account.currency);
  if (account.currency === baseCurrency || account.baseCurrencyBalance === null || account.exchangeRate === null) return own;
  const date = account.ratesAsOf ? `, ${formatRateDate(account.ratesAsOf)}` : '';
  return `${own} ≈ ${formatMoney(account.baseCurrencyBalance, baseCurrency)} at 1 ${account.currency} = ${formatRate(account.exchangeRate, baseCurrency)} (ECB reference rate${date}). An estimate.`;
}
