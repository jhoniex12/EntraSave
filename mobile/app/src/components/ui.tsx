import type { ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps, type ViewStyle } from 'react-native';
import * as ExpoHaptics from 'expo-haptics';
import { useTheme } from '@/theme/theme';

export const haptics = {
  tap: () => Platform.OS !== 'web' && void ExpoHaptics.impactAsync(ExpoHaptics.ImpactFeedbackStyle.Light),
  success: () => Platform.OS !== 'web' && void ExpoHaptics.notificationAsync(ExpoHaptics.NotificationFeedbackType.Success),
  warning: () => Platform.OS !== 'web' && void ExpoHaptics.notificationAsync(ExpoHaptics.NotificationFeedbackType.Warning),
};

/** A rounded panel on the page background, like the website's cards. */
export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const { colors } = useTheme();
  return <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.line }, style]}>{children}</View>;
}

export function Title({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <Text style={[styles.title, { color: colors.ink }]}>{children}</Text>;
}

export function Muted({ children, style }: { children: ReactNode; style?: object }) {
  const { colors } = useTheme();
  return <Text style={[styles.muted, { color: colors.muted }, style]}>{children}</Text>;
}

/** Label + amount tile (Income / Expenses / Net). */
export function StatTile({ label, value, tone }: { label: string; value: string; tone: 'money' | 'down' }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.tile, { backgroundColor: colors.soft }]} accessible accessibilityLabel={`${label} ${value}`}>
      <Text style={[styles.tileLabel, { color: colors.muted }]}>{label}</Text>
      <Text style={[styles.tileValue, { color: colors[tone] }]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
    </View>
  );
}

export function PrimaryButton({ title, onPress, disabled, pending, tone = 'forest' }: {
  title: string;
  onPress: () => void;
  disabled?: boolean;
  pending?: boolean;
  tone?: 'forest' | 'down';
}) {
  const { colors } = useTheme();
  const background = tone === 'down' ? colors.down : colors.forest;
  const foreground = tone === 'down' ? '#FFFFFF' : colors.onForest;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || pending }}
      onPress={onPress}
      disabled={disabled || pending}
      style={({ pressed }) => [styles.primary, { backgroundColor: background, opacity: disabled ? 0.4 : pressed ? 0.85 : 1 }]}
    >
      {pending ? <ActivityIndicator color={foreground} /> : <Text style={[styles.primaryText, { color: foreground }]}>{title}</Text>}
    </Pressable>
  );
}

export function Field(props: TextInputProps & { label?: string }) {
  const { colors } = useTheme();
  const { label, style, ...input } = props;
  return (
    <View style={styles.fieldWrap}>
      {label ? <Text style={[styles.fieldLabel, { color: colors.ink2 }]}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={colors.muted}
        {...input}
        style={[styles.field, { backgroundColor: colors.card, borderColor: colors.lineStrong, color: colors.ink }, style]}
      />
    </View>
  );
}

/** Empty or failed state, with an optional retry. */
export function Message({ title, body, onRetry }: { title: string; body: string; onRetry?: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={styles.message}>
      <Text style={[styles.messageTitle, { color: colors.ink }]}>{title}</Text>
      <Text style={[styles.muted, { color: colors.muted, textAlign: 'center' }]}>{body}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} style={[styles.retry, { backgroundColor: colors.soft }]} accessibilityRole="button">
          <Text style={{ color: colors.money, fontWeight: '600' }}>Try again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  if (!children) return null;
  return <Text accessibilityRole="alert" style={{ color: colors.down, fontSize: 14 }}>{children}</Text>;
}

/** Segmented control (two to four options). */
export function Segmented<T extends string>({ value, options, onChange }: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.segmented, { backgroundColor: colors.soft }]} accessibilityRole="tablist">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => { haptics.tap(); onChange(option.value); }}
            style={[styles.segment, selected && { backgroundColor: colors.card }]}
          >
            <Text style={{ color: selected ? colors.ink : colors.muted, fontWeight: selected ? '600' : '500', fontSize: 14 }}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, padding: 16, gap: 12 },
  title: { fontSize: 17, fontWeight: '700' },
  muted: { fontSize: 13 },
  tile: { flex: 1, borderRadius: 12, padding: 10, gap: 4 },
  tileLabel: { fontSize: 12 },
  tileValue: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  primary: { minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  primaryText: { fontSize: 17, fontWeight: '700' },
  fieldWrap: { gap: 6 },
  fieldLabel: { fontSize: 14, fontWeight: '600' },
  field: { minHeight: 50, borderRadius: 14, borderWidth: 1, paddingHorizontal: 14, fontSize: 16 },
  message: { alignItems: 'center', gap: 8, paddingVertical: 32, paddingHorizontal: 24 },
  messageTitle: { fontSize: 17, fontWeight: '700' },
  retry: { marginTop: 8, borderRadius: 20, paddingHorizontal: 18, paddingVertical: 10 },
  segmented: { flexDirection: 'row', borderRadius: 12, padding: 3 },
  segment: { flex: 1, minHeight: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});

/** Pick one from a short list (accounts, categories, currencies) as wrapping chips. */
export function Chips<T extends string>({ value, options, onChange, scroll = false }: {
  value: T | null;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
  scroll?: boolean;
}) {
  const { colors } = useTheme();
  const chips = options.map((option) => {
    const selected = option.value === value;
    return (
      <Pressable
        key={option.value}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        onPress={() => { haptics.tap(); onChange(option.value); }}
        style={[chipStyles.chip, { borderColor: selected ? colors.money : colors.lineStrong, backgroundColor: selected ? `${colors.money}1F` : colors.card }]}
      >
        <Text style={{ color: selected ? colors.money : colors.ink2, fontWeight: selected ? '700' : '500', fontSize: 14 }}>{option.label}</Text>
      </Pressable>
    );
  });
  if (scroll) {
    return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={chipStyles.row}>{chips}</ScrollView>;
  }
  return <View style={chipStyles.wrap}>{chips}</View>;
}

const chipStyles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  row: { flexDirection: 'row', gap: 8, paddingRight: 16 },
  chip: { minHeight: 40, borderRadius: 20, borderWidth: 1, paddingHorizontal: 14, justifyContent: 'center' },
});
