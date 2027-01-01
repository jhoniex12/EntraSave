import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { TransactionDTO } from '@/lib/types';
import { formatMoney, shortDay, timeOf } from '@/lib/format';
import { useData } from '@/state/data';
import { useTheme } from '@/theme/theme';

/**
 * One line of activity: an income/expense, or a transfer shown once although it
 * is stored as two legs (TRANSFER_OUT + TRANSFER_IN).
 */
export type ActivityEntry =
  | { kind: 'tx'; key: string; tx: TransactionDTO }
  | { kind: 'transfer'; key: string; out?: TransactionDTO; in?: TransactionDTO };

export function primaryOf(entry: ActivityEntry): TransactionDTO {
  return entry.kind === 'tx' ? entry.tx : (entry.out ?? entry.in)!;
}

export function dayOf(entry: ActivityEntry): string {
  return primaryOf(entry).occurredAt.slice(0, 10);
}

/** Pairs transfer legs; newest first. */
export function buildEntries(rows: TransactionDTO[]): ActivityEntry[] {
  const entries: ActivityEntry[] = [];
  const transfers = new Map<string, Extract<ActivityEntry, { kind: 'transfer' }>>();
  for (const tx of rows) {
    if ((tx.type === 'TRANSFER_OUT' || tx.type === 'TRANSFER_IN') && tx.transferId) {
      let entry = transfers.get(tx.transferId);
      if (!entry) {
        entry = { kind: 'transfer', key: `transfer-${tx.transferId}` };
        transfers.set(tx.transferId, entry);
        entries.push(entry);
      }
      if (tx.type === 'TRANSFER_OUT') entry.out = tx;
      else entry.in = tx;
    } else {
      entries.push({ kind: 'tx', key: tx.id, tx });
    }
  }
  return entries.sort((a, b) => primaryOf(b).occurredAt.localeCompare(primaryOf(a).occurredAt));
}

export function ActivityRow({ entry, showDate = false }: { entry: ActivityEntry; showDate?: boolean }) {
  const { colors } = useTheme();
  const data = useData();
  const primary = primaryOf(entry);

  let title: string;
  let subtitle: string;
  let amount: string;
  let tone: string;
  let icon: keyof typeof Ionicons.glyphMap;
  if (entry.kind === 'tx') {
    const income = entry.tx.type === 'INCOME';
    const category = data.category(entry.tx.categoryId)?.name;
    title = entry.tx.description || category || (income ? 'Income' : 'Expense');
    subtitle = `${category ?? 'Uncategorized'} · ${data.account(entry.tx.accountId)?.name ?? 'Account'}`;
    amount = formatMoney(income ? entry.tx.amount : `-${entry.tx.amount}`, entry.tx.currency, { signed: true });
    tone = income ? colors.money : colors.down;
    icon = income ? 'arrow-down' : 'arrow-up';
  } else {
    const from = entry.out ? data.account(entry.out.accountId)?.name : undefined;
    const to = entry.in ? data.account(entry.in.accountId)?.name : undefined;
    title = primary.description || 'Transfer';
    subtitle = [from, to].filter(Boolean).join(' → ');
    amount = entry.out && entry.in
      ? formatMoney(entry.out.amount, entry.out.currency)
      : entry.out ? formatMoney(`-${entry.out.amount}`, entry.out.currency, { signed: true })
      : formatMoney(entry.in!.amount, entry.in!.currency, { signed: true });
    tone = colors.ink2;
    icon = 'swap-horizontal';
  }
  const when = showDate ? `${shortDay(primary.occurredAt.slice(0, 10))}, ${timeOf(primary.occurredAt)}` : timeOf(primary.occurredAt);

  return (
    <View style={styles.row} accessible accessibilityLabel={`${title}, ${amount}, ${subtitle}, ${when}`}>
      <View style={[styles.icon, { backgroundColor: entry.kind === 'transfer' ? colors.soft : `${tone}1F` }]}>
        <Ionicons name={icon} size={17} color={tone} />
      </View>
      <View style={styles.texts}>
        <Text style={[styles.title, { color: colors.ink }]} numberOfLines={1}>{title}</Text>
        <Text style={[styles.subtitle, { color: colors.muted }]} numberOfLines={1}>{subtitle}</Text>
      </View>
      <View style={styles.amounts}>
        <Text style={[styles.amount, { color: tone }]}>{amount}</Text>
        <Text style={[styles.subtitle, { color: colors.muted }]}>{when}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  icon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, minWidth: 0, gap: 2 },
  title: { fontSize: 15, fontWeight: '600' },
  subtitle: { fontSize: 12 },
  amounts: { alignItems: 'flex-end', gap: 2 },
  amount: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
