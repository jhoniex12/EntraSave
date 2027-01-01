import type { ReactNode } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme/theme';
import { haptics } from '@/components/ui';

/** A tab screen: large title, optional actions, scrolling content with pull to refresh. */
export function Page({ title, left, right, refreshing = false, onRefresh, children }: {
  title: string;
  left?: ReactNode;
  right?: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.page }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 8 }]}
      refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={() => { haptics.tap(); onRefresh(); }} tintColor={colors.money} /> : undefined}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.bar}>
        <View style={styles.side}>{left}</View>
        <View style={[styles.side, { alignItems: 'flex-end' }]}>{right}</View>
      </View>
      <Text style={[styles.title, { color: colors.ink }]} accessibilityRole="header">{title}</Text>
      {children}
    </ScrollView>
  );
}

/** Round icon button for page actions (add, filter). */
export function IconButton({ icon, label, onPress, disabled }: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      style={({ pressed }) => [styles.iconButton, { backgroundColor: colors.card, borderColor: colors.line, opacity: disabled ? 0.4 : pressed ? 0.7 : 1 }]}
    >
      <Ionicons name={icon} size={22} color={colors.money} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 16, paddingBottom: 120, gap: 14 },
  bar: { flexDirection: 'row', justifyContent: 'space-between', minHeight: 44 },
  side: { flex: 1, justifyContent: 'center' },
  title: { fontSize: 34, fontWeight: '800', letterSpacing: -0.6 },
  iconButton: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
});
