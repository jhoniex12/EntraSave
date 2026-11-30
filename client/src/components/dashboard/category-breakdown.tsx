import { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatMoney, formatMoneyShort, formatShare } from '@/lib/format';
import { EmptyHint, Panel, Segmented, ShareBar } from '@/components/ui';

type Item = { categoryId: string | null; type: 'INCOME' | 'EXPENSE'; amount: string };
const MAX_ROWS = 7;

/**
 * Where the money went (or came from): a ranked list with slim share bars,
 * replacing the donut. Rows plus "Other" always add up to the period total.
 */
export function CategoryBreakdown({ items, names, currency, periodLabel, linkFor }: {
  items: Item[];
  names: Map<string, string>;
  currency: string;
  periodLabel: string;
  /** Transactions URL for one category in the current period. */
  linkFor: (categoryId: string | null) => string;
}) {
  const [kind, setKind] = useState<'EXPENSE' | 'INCOME'>('EXPENSE');
  const rows = items
    .filter((item) => item.type === kind && Number(item.amount) > 0)
    .map((item) => ({ id: item.categoryId, name: item.categoryId ? names.get(item.categoryId) ?? 'Category' : 'Uncategorized', value: Number(item.amount) }))
    .sort((a, b) => b.value - a.value);
  const total = rows.reduce((sum, row) => sum + row.value, 0);
  const visible = rows.length > MAX_ROWS ? rows.slice(0, MAX_ROWS - 1) : rows;
  const rest = rows.slice(visible.length);
  const other = rest.reduce((sum, row) => sum + row.value, 0);
  const max = rows[0]?.value ?? 1;

  return (
    <Panel
      title="Categories"
      meta={periodLabel}
      action={<div className="w-40"><Segmented size="sm" label="Category type" value={kind} onChange={setKind} options={[{ value: 'EXPENSE', label: 'Spending' }, { value: 'INCOME', label: 'Income' }]} /></div>}
    >
      {rows.length === 0
        ? <EmptyHint text={kind === 'EXPENSE' ? 'Spending by category shows here.' : 'Income by category shows here.'} to="/transactions?add=1" action="Add a transaction" />
        : <ul>
            <li className="flex justify-between px-3 pb-1 text-[12px] text-muted"><span>Category</span><span className="flex gap-3"><span>Amount</span><span className="w-10 text-right">Share</span></span></li>
            {visible.map((row) => (
              <li key={row.id ?? 'none'}>
                <Link
                  to={linkFor(row.id)}
                  data-tip={`${formatMoney(String(row.value), currency)} · open transactions`}
                  className="group relative flex h-11 items-center gap-3 rounded-[10px] px-3 pb-1.5 text-[14px] hover:bg-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-money/40"
                >
                  <ShareBar pct={(100 * row.value) / max} tone={kind === 'INCOME' ? 'money' : 'ink'} />
                  <span className="relative min-w-0 flex-1 truncate text-ink">{row.name}</span>
                  <span className="relative text-ink tnum">{formatMoneyShort(String(row.value), currency)}</span>
                  <span className="relative w-10 text-right text-[13px] text-muted tnum">{formatShare((100 * row.value) / total)}</span>
                </Link>
              </li>
            ))}
            {rest.length > 0 && (
              <li className="relative flex h-11 items-center gap-3 px-3 pb-1.5 text-[14px]" data-tip={rest.map((row) => row.name).join(', ')}>
                <ShareBar pct={(100 * other) / max} />
                <span className="relative min-w-0 flex-1 truncate text-ink-2">Other · {rest.length}</span>
                <span className="relative text-ink-2 tnum">{formatMoneyShort(String(other), currency)}</span>
                <span className="relative w-10 text-right text-[13px] text-muted tnum">{formatShare((100 * other) / total)}</span>
              </li>
            )}
          </ul>}
    </Panel>
  );
}
