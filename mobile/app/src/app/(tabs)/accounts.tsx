import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/lib/endpoints';
import { useLoader } from '@/lib/use-loader';
import { formatMoney } from '@/lib/format';
import { ACCOUNT_TYPE_LABEL } from '@/lib/app-types';
import { useSession } from '@/state/session';
import { useData } from '@/state/data';
import { useTheme } from '@/theme/theme';
import { Page, IconButton } from '@/components/page';
import { Card, Message, Muted } from '@/components/ui';

export default function AccountsScreen() {
  const session = useSession();
  const data = useData();
  const { colors } = useTheme();
  const { data: loadedAccounts, error, loading, reload } = useLoader(() => api.accounts.summary(), [data.revision], 'Couldn’t load accounts.');
  const accounts = loadedAccounts ?? [];
  const loaded = loadedAccounts !== undefined;

  const baseCurrency = session.user?.baseCurrency ?? 'PHP';

  return (
    <Page
      title="Accounts"
      right={<IconButton icon="add" label="Add account" onPress={() => router.push('/new-account')} />}
      refreshing={loading && loaded}
      onRefresh={reload}
    >
      {error && accounts.length === 0 ? <Message title="Couldn’t load accounts" body={error} onRetry={reload} /> : null}
      {loaded && !error && accounts.length === 0 ? <Message title="No accounts yet" body="Add your cash, savings or other accounts to start tracking." /> : null}

      {accounts.length > 0 ? (
        <Card style={{ paddingVertical: 4, gap: 0 }}>
          {accounts.map((account, index) => {
            const net = Number(account.netThisMonth);
            return (
              <Pressable
                key={account.id}
                accessibilityRole="button"
                accessibilityHint="Shows this account’s activity"
                onPress={() => router.push({ pathname: '/account/[id]', params: { id: account.id } })}
                style={({ pressed }) => [styles.row, index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }, { opacity: pressed ? 0.6 : 1 }]}
              >
                <View style={{ flex: 1, gap: 3 }}>
                  <View style={styles.line}>
                    <Text style={[styles.name, { color: colors.ink }]} numberOfLines={1}>{account.name}</Text>
                    <Text style={[styles.name, { color: colors.ink }]}>{formatMoney(account.currentBalance, account.currency)}</Text>
                  </View>
                  <View style={styles.line}>
                    <Muted>{ACCOUNT_TYPE_LABEL[account.type] ?? account.type} · {account.currency}</Muted>
                    {account.baseCurrencyBalance ? <Muted>≈ {formatMoney(account.baseCurrencyBalance, baseCurrency)}</Muted> : null}
                  </View>
                  <Text style={{ fontSize: 12, color: net < 0 ? colors.down : colors.money }}>
                    This month {formatMoney(account.netThisMonth, account.currency, { signed: true })}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </Pressable>
            );
          })}
        </Card>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  name: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
