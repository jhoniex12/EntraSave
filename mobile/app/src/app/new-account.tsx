import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/endpoints';
import { errorMessage } from '@/lib/api';
import { parseAmount } from '@/lib/format';
import { ACCOUNT_TYPE_LABEL, CURRENCIES } from '@/lib/app-types';
import { useSession } from '@/state/session';
import { useData } from '@/state/data';
import { useTheme } from '@/theme/theme';
import { Chips, ErrorText, Field, PrimaryButton, Segmented, haptics } from '@/components/ui';

type AccountType = 'SAVINGS' | 'CASH' | 'OTHER';

export default function NewAccountScreen() {
  const session = useSession();
  const data = useData();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountType>('SAVINGS');
  const [currency, setCurrency] = useState(session.user?.baseCurrency ?? 'PHP');
  const [opening, setOpening] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const idempotencyKey = useMemo(() => Crypto.randomUUID(), []);

  const save = async () => {
    const trimmed = name.trim();
    if (!trimmed) return setError('Enter a name.');
    const openingBalance = opening.trim() ? parseAmount(opening, true) : '0';
    if (openingBalance === null) return setError('Enter the opening balance as a number, like 1500.50.');
    setPending(true);
    setError(null);
    try {
      await api.accounts.create({ name: trimmed, type, currency, openingBalance, idempotencyKey });
      haptics.success();
      await data.didChange();
      router.back();
    } catch (failure) {
      setError(errorMessage(failure, 'Couldn’t save. Please try again.'));
      setPending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.page }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.bar, { paddingTop: Platform.OS === 'ios' ? 14 : insets.top + 8, borderBottomColor: colors.line }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} disabled={pending} hitSlop={8}>
          <Text style={{ color: colors.money, fontSize: 17 }}>Cancel</Text>
        </Pressable>
        <Text style={[styles.title, { color: colors.ink }]}>New account</Text>
        <View style={{ width: 56 }} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
        <Field label="Name" value={name} onChangeText={setName} placeholder="e.g. BDO Savings" maxLength={80} autoFocus />
        <View style={{ gap: 8 }}>
          <Text style={[styles.label, { color: colors.ink2 }]}>Type</Text>
          <Segmented<AccountType> value={type} onChange={setType} options={(['SAVINGS', 'CASH', 'OTHER'] as const).map((t) => ({ value: t, label: ACCOUNT_TYPE_LABEL[t] ?? t }))} />
        </View>
        <View style={{ gap: 8 }}>
          <Text style={[styles.label, { color: colors.ink2 }]}>Currency</Text>
          <Chips value={currency} onChange={setCurrency} options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))} />
        </View>
        <Field label="Opening balance" value={opening} onChangeText={setOpening} placeholder="0.00" keyboardType="numbers-and-punctuation" />
        <Text style={{ color: colors.muted, fontSize: 13 }}>What the account held before you started tracking it here.</Text>
        <ErrorText>{error}</ErrorText>
        <PrimaryButton title="Save" onPress={() => void save()} pending={pending} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  title: { fontSize: 17, fontWeight: '700' },
  content: { padding: 16, gap: 18 },
  label: { fontSize: 14, fontWeight: '600' },
});
