import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/lib/endpoints';
import { useLoader } from '@/lib/use-loader';
import { formatMoney } from '@/lib/format';
import { ACCOUNT_TYPE_LABEL } from '@/lib/app-types';
import type { DashboardSummaryDTO } from '@/lib/types';
import { useSession } from '@/state/session';
import { useData } from '@/state/data';
import { useTheme } from '@/theme/theme';
import { Page, IconButton } from '@/components/page';
import { Card, Message, Muted, StatTile, Title, haptics } from '@/components/ui';
import { ActivityRow, buildEntries } from '@/components/activity';
import { BarChart } from '@/components/bar-chart';

const THIS_YEAR = new Date().getFullYear();

/** Total balance, this month, a year's trend (any past year), accounts and recent activity. */
export default function HomeScreen() {
  const session = useSession();
  const data = useData();
  const { colors } = useTheme();
  const [chartYear, setChartYear] = useState(THIS_YEAR);
  const home = useLoader(async () => {
    const [summary, accounts, recent] = await Promise.all([
      api.dashboard.summary(),
      api.accounts.summary(),
      api.transactions.recent(8),
    ]);
    return { summary, accounts, recent: buildEntries(recent.items).slice(0, 6) };
  }, [data.revision], 'Couldn’t load your summary.');
  // A past year's trend (the current year comes with the summary above).
  const pastYear = useLoader(
    () => (chartYear === THIS_YEAR ? Promise.resolve(null) : api.dashboard.summary({ year: chartYear })),
    [chartYear, data.revision],
  );
  const summary = home.data?.summary ?? null;
  const accounts = home.data?.accounts ?? [];
  const recent = home.data?.recent ?? [];
  const error = home.error;

  const first = session.user?.displayName?.trim().split(/\s+/)[0] || session.user?.email.split('@')[0] || '';
  const trend = chartYear === THIS_YEAR ? summary : pastYear.data ?? null;
  const firstYear = Math.min(summary?.firstYear ?? THIS_YEAR, chartYear);

  return (
    <Page
      title={first ? `Hi, ${first}` : 'Home'}
      right={<IconButton icon="add" label="Add transaction" disabled={data.activeAccounts.length === 0} onPress={() => router.push('/transaction')} />}
      refreshing={home.loading && Boolean(summary)}
      onRefresh={home.reload}
    >
      {error && !summary ? <Message title="Couldn’t load your summary" body={error} onRetry={home.reload} /> : null}

      {summary ? (
        <>
          <Card>
            <Muted style={{ fontSize: 15 }}>Total balance</Muted>
            <Text style={[styles.balance, { color: colors.ink }]} numberOfLines={1} adjustsFontSizeToFit>{formatMoney(summary.totalBalance, summary.currency)}</Text>
            <View style={styles.tiles}>
              <StatTile label="Income" value={formatMoney(summary.incomeThisMonth, summary.currency, { whole: true })} tone="money" />
              <StatTile label="Expenses" value={formatMoney(summary.expenseThisMonth, summary.currency, { whole: true })} tone="down" />
              <StatTile label="Net" value={formatMoney(summary.netThisMonth, summary.currency, { whole: true, signed: true })} tone={Number(summary.netThisMonth) < 0 ? 'down' : 'money'} />
            </View>
            <Muted>
              This month · {summary.accountCount} account{summary.accountCount === 1 ? '' : 's'}
              {summary.ratesAsOf ? ` · other currencies estimated at rates from ${summary.ratesAsOf}` : ''}
            </Muted>
          </Card>

          {trend ? (
            <Card>
              <View style={styles.row}>
                <Title>{chartYear === THIS_YEAR ? 'This year' : String(chartYear)}</Title>
                <View style={styles.arrows}>
                  <YearArrow icon="chevron-back" label="Previous year" disabled={chartYear <= firstYear} onPress={() => setChartYear((y) => y - 1)} />
                  <YearArrow icon="chevron-forward" label="Next year" disabled={chartYear >= THIS_YEAR} onPress={() => setChartYear((y) => y + 1)} />
                </View>
              </View>
              {chartYear !== THIS_YEAR ? (
                <Muted>
                  Income {formatMoney(sum(trend, 'income'), trend.currency, { whole: true })} · Expenses {formatMoney(sum(trend, 'expense'), trend.currency, { whole: true })}
                </Muted>
              ) : null}
              <BarChart months={trend.monthly} currency={trend.currency} />
            </Card>
          ) : null}

          <Card>
            <Title>Accounts</Title>
            {accounts.length === 0 ? <Muted style={{ fontSize: 15 }}>Add an account in the Accounts tab to start tracking.</Muted> : null}
            {accounts.map((account, index) => (
              <View key={account.id} style={[styles.accountRow, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.strong, { color: colors.ink }]}>{account.name}</Text>
                  <Muted>{ACCOUNT_TYPE_LABEL[account.type] ?? account.type}</Muted>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={[styles.strong, { color: colors.ink }]}>{formatMoney(account.currentBalance, account.currency)}</Text>
                  {account.baseCurrencyBalance ? <Muted>≈ {formatMoney(account.baseCurrencyBalance, summary.currency)}</Muted> : null}
                </View>
              </View>
            ))}
          </Card>

          <Card>
            <Title>Recent activity</Title>
            {recent.length === 0 ? <Muted style={{ fontSize: 15 }}>Your latest income and spending show here.</Muted> : null}
            {recent.map((entry) => <ActivityRow key={entry.key} entry={entry} showDate />)}
          </Card>
        </>
      ) : null}
    </Page>
  );
}

function sum(summary: DashboardSummaryDTO, field: 'income' | 'expense'): number {
  return summary.monthly.reduce((total, month) => total + Number(month[field]), 0);
}

function YearArrow({ icon, label, disabled, onPress }: { icon: 'chevron-back' | 'chevron-forward'; label: string; disabled: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={disabled}
      onPress={() => { haptics.tap(); onPress(); }}
      hitSlop={8}
      style={[styles.arrow, { opacity: disabled ? 0.3 : 1 }]}
    >
      <Ionicons name={icon} size={20} color={colors.money} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  balance: { fontSize: 36, fontWeight: '800', fontVariant: ['tabular-nums'] },
  tiles: { flexDirection: 'row', gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  arrows: { flexDirection: 'row', gap: 4 },
  arrow: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  accountRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, gap: 12 },
  strong: { fontSize: 15, fontWeight: '600', fontVariant: ['tabular-nums'] },
});
