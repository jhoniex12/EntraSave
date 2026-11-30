import type { TransactionDTO } from '@/lib/types';
import { formatMoney, formatMoneyShort } from '@/lib/format';
import { EmptyHint, Panel, PanelLink } from '@/components/ui';

/**
 * Latest movements: date, what, where, amount. Income takes the money hue;
 * expenses stay ink (spending is normal, not an alarm); transfers are muted.
 */
export function RecentActivity({ items, categoryName, accountName }: {
  items: TransactionDTO[];
  categoryName: Map<string, string>;
  accountName: Map<string, string>;
}) {
  return (
    <Panel title="Recent activity" action={<PanelLink to="/transactions">All</PanelLink>}>
      {items.length === 0
        ? <EmptyHint text="Your latest income and spending show here." to="/transactions?add=1" action="Add a transaction" />
        : <ul>
            {items.map((t) => {
              const inflow = t.type === 'INCOME' || t.type === 'TRANSFER_IN';
              const transfer = t.type === 'TRANSFER_IN' || t.type === 'TRANSFER_OUT';
              const category = t.categoryId ? categoryName.get(t.categoryId) : undefined;
              const date = new Date(t.occurredAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', timeZone: 'UTC' });
              const amountClass = transfer ? 'text-ink-2' : t.type === 'INCOME' ? 'text-money' : 'text-ink';
              return (
                <li key={t.id} className="flex h-14 items-center gap-3 rounded-[10px] px-3 hover:bg-soft/70">
                  <span className="w-12 shrink-0 text-[12px] text-muted tnum">{date}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[14px] text-ink">{t.description || (transfer ? 'Transfer' : category ?? 'Transaction')}</span>
                    <span className="block truncate text-[12px] text-muted">{[transfer ? 'Transfer' : category, accountName.get(t.accountId)].filter(Boolean).join(' · ')}</span>
                  </span>
                  <span className={`shrink-0 text-[14px] font-medium tnum ${amountClass}`} data-tip={formatMoney(t.amount, t.currency)}>
                    {inflow ? '+' : '−'}{formatMoneyShort(t.amount, t.currency)}
                  </span>
                </li>
              );
            })}
          </ul>}
    </Panel>
  );
}
