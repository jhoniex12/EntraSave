import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/lib/endpoints';
import { errorMessage } from '@/lib/api';
import { useLoader } from '@/lib/use-loader';
import { dayTitle, formatMoney, monthTitle } from '@/lib/format';
import { useData } from '@/state/data';
import { useTheme } from '@/theme/theme';
import { Page, IconButton } from '@/components/page';
import { Card, Chips, Message, StatTile, haptics } from '@/components/ui';
import { ActivityRow, buildEntries, dayOf, primaryOf, type ActivityEntry } from '@/components/activity';
import { setEditTarget } from '@/lib/edit-target';

/** Pages of a month the app will follow (the server allows 120 list calls a minute). */
const MAX_PAGES = 20;

/**
 * A month of activity grouped by day, with the month's totals. Months step
 * across years. With `accountId` it shows one account (pushed from Accounts).
 */
export function ActivityScreen({ accountId: fixedAccountId, title }: { accountId?: string; title: string }) {
  const data = useData();
  const { colors } = useTheme();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [filter, setFilter] = useState<string>('all');
  const [actionError, setActionError] = useState<string | null>(null);
  const accountId = fixedAccountId ?? (filter === 'all' ? undefined : filter);
  const isCurrent = year === now.getFullYear() && month === now.getMonth();

  const month$ = useLoader(async () => {
    const first = await api.transactions.month({ year, month, accountId });
    const rows = [...first.items];
    let cursor = first.nextCursor;
    let pages = 1;
    while (cursor && pages < MAX_PAGES) {
      const next = await api.transactions.month({ year, month, accountId, cursor });
      rows.push(...next.items);
      cursor = next.nextCursor;
      pages += 1;
    }
    return { summary: first, entries: buildEntries(rows), truncated: Boolean(cursor) };
  }, [year, month, accountId, data.revision], 'Couldn’t load activity.');
  const summary = month$.loading ? null : month$.data?.summary ?? null;
  const entries = month$.loading ? [] : month$.data?.entries ?? [];
  const truncated = month$.data?.truncated ?? false;
  const loading = month$.loading;
  const error = month$.error ?? actionError;

  const shift = (delta: number) => {
    haptics.tap();
    const date = new Date(year, month + delta, 1);
    setYear(date.getFullYear());
    setMonth(date.getMonth());
  };

  const open = (entry: ActivityEntry) => {
    if (entry.kind === 'tx') {
      setEditTarget(entry.tx);
      router.push({ pathname: '/transaction', params: { id: entry.tx.id } });
      return;
    }
    confirmDelete(entry);
  };

  const confirmDelete = (entry: ActivityEntry) => {
    const transfer = entry.kind === 'transfer';
    Alert.alert(
      transfer ? 'Delete this transfer?' : 'Delete this transaction?',
      transfer ? 'Both sides of the transfer are removed. To change a transfer, delete it and add it again.' : 'It is removed from your totals.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void api.transactions.remove(primaryOf(entry).id)
            .then(() => { haptics.success(); setActionError(null); return data.didChange(); })
            .catch((failure) => { haptics.warning(); setActionError(errorMessage(failure)); }),
        },
      ],
    );
  };

  const days = [...new Set(entries.map(dayOf))];

  return (
    <Page
      title={title}
      left={fixedAccountId ? <IconButton icon="chevron-back" label="Back" onPress={() => router.back()} /> : undefined}
      right={<IconButton icon="add" label="Add transaction" disabled={data.activeAccounts.length === 0} onPress={() => router.push({ pathname: '/transaction', params: fixedAccountId ? { accountId: fixedAccountId } : {} })} />}
      refreshing={false}
      onRefresh={month$.reload}
    >
      <View style={[styles.switcher, { backgroundColor: colors.card, borderColor: colors.line }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Previous month" onPress={() => shift(-1)} style={styles.chevron} hitSlop={6}>
          <Ionicons name="chevron-back" size={20} color={colors.money} />
        </Pressable>
        <Text style={[styles.month, { color: colors.ink }]} accessibilityLiveRegion="polite">{monthTitle(year, month)}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => shift(1)} style={styles.chevron} hitSlop={6}>
          <Ionicons name="chevron-forward" size={20} color={colors.money} />
        </Pressable>
      </View>
      {!isCurrent ? (
        <Text accessibilityRole="button" onPress={() => { setYear(now.getFullYear()); setMonth(now.getMonth()); }} style={[styles.today, { color: colors.money }]}>Back to this month</Text>
      ) : null}

      {!fixedAccountId && data.accounts.length > 1 ? (
        <Chips value={filter} scroll onChange={setFilter} options={[{ value: 'all', label: 'All accounts' }, ...data.accounts.map((a) => ({ value: a.id, label: a.name }))]} />
      ) : null}

      {summary ? (
        <View style={styles.tiles}>
          <StatTile label="Income" value={formatMoney(summary.income, summary.currency, { whole: true })} tone="money" />
          <StatTile label="Expenses" value={formatMoney(summary.expense, summary.currency, { whole: true })} tone="down" />
          <StatTile label="Net" value={formatMoney(summary.net, summary.currency, { whole: true, signed: true })} tone={Number(summary.net) < 0 ? 'down' : 'money'} />
        </View>
      ) : null}

      {error ? <Message title="Couldn’t load activity" body={error} onRetry={() => { setActionError(null); month$.reload(); }} /> : null}
      {!loading && !error && entries.length === 0 ? <Message title="Nothing here yet" body="No income, expenses or transfers this month." /> : null}
      {truncated ? <Text style={{ color: colors.ink2, fontSize: 13 }}>This month has more transactions than the app can show. Filter by account to see them all.</Text> : null}

      {days.map((day) => (
        <View key={day} style={{ gap: 6 }}>
          <Text style={[styles.dayTitle, { color: colors.muted }]}>{dayTitle(day)}</Text>
          <Card style={{ paddingVertical: 6, gap: 0 }}>
            {entries.filter((entry) => dayOf(entry) === day).map((entry, index) => (
              <Pressable
                key={entry.key}
                onPress={() => open(entry)}
                onLongPress={() => { haptics.tap(); confirmDelete(entry); }}
                accessibilityHint={entry.kind === 'tx' ? 'Opens it to edit. Long press to delete.' : 'Offers to delete the transfer.'}
                style={({ pressed }) => [index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }, { opacity: pressed ? 0.6 : 1 }]}
              >
                <ActivityRow entry={entry} />
              </Pressable>
            ))}
          </Card>
        </View>
      ))}
    </Page>
  );
}

const styles = StyleSheet.create({
  switcher: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  chevron: { width: 48, height: 46, alignItems: 'center', justifyContent: 'center' },
  month: { flex: 1, textAlign: 'center', fontSize: 16, fontWeight: '700' },
  today: { alignSelf: 'center', fontWeight: '600', paddingVertical: 4 },
  tiles: { flexDirection: 'row', gap: 8 },
  dayTitle: { fontSize: 13, fontWeight: '600', marginLeft: 4 },
});
