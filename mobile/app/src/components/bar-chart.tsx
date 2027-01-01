import { StyleSheet, Text, View } from 'react-native';
import type { DashboardMonthDTO } from '@/lib/types';
import { formatMoney } from '@/lib/format';
import { useTheme } from '@/theme/theme';

/** Income vs expenses per month: two bars per month, scaled to the largest value. */
export function BarChart({ months, currency }: { months: DashboardMonthDTO[]; currency: string }) {
  const { colors } = useTheme();
  const max = Math.max(1, ...months.flatMap((m) => [Number(m.income), Number(m.expense)]));
  const height = (value: string) => `${Math.max(0, Math.min(100, (Number(value) / max) * 100))}%` as const;

  return (
    <View>
      <View style={styles.plot} accessible accessibilityLabel={`Income and expenses by month. Highest ${formatMoney(max, currency, { whole: true })}.`}>
        {months.map((m) => (
          <View key={m.key} style={styles.column}>
            <View style={styles.bars}>
              <View style={[styles.bar, { height: height(m.income), backgroundColor: colors.chart }]} />
              <View style={[styles.bar, { height: height(m.expense), backgroundColor: colors.down }]} />
            </View>
            <Text style={[styles.label, { color: colors.muted }]} numberOfLines={1}>{m.label}</Text>
          </View>
        ))}
      </View>
      <View style={styles.legend}>
        <Legend color={colors.chart} label="Income" />
        <Legend color={colors.down} label="Expenses" />
        <Text style={[styles.label, { color: colors.muted, marginLeft: 'auto' }]}>max {formatMoney(max, currency, { whole: true })}</Text>
      </View>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.label, { color: colors.muted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  plot: { flexDirection: 'row', height: 160, alignItems: 'flex-end', gap: 4 },
  column: { flex: 1, height: '100%', alignItems: 'center', gap: 4 },
  bars: { flex: 1, width: '100%', flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 2 },
  bar: { width: '38%', maxWidth: 9, borderTopLeftRadius: 3, borderTopRightRadius: 3, minHeight: 1 },
  label: { fontSize: 11 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
