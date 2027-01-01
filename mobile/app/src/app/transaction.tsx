import { useEffect, useMemo, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Crypto from 'expo-crypto';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { api } from '@/lib/endpoints';
import { errorMessage } from '@/lib/api';
import { fromWallClockISO, parseAmount, toWallClockISO, trimAmount } from '@/lib/format';
import type { TransactionDTO } from '@/lib/types';
import { useData } from '@/state/data';
import { useTheme } from '@/theme/theme';
import { Chips, ErrorText, Field, PrimaryButton, Segmented, haptics } from '@/components/ui';
import { DateTimeField } from '@/components/date-time-field';
import { takeEditTarget } from '@/lib/edit-target';

type Kind = 'EXPENSE' | 'INCOME' | 'TRANSFER';

/** Add an income, expense or transfer (`?accountId=` presets the account), or edit one (`?id=`). */
export default function TransactionScreen() {
  const params = useLocalSearchParams<{ id?: string; accountId?: string }>();
  const data = useData();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // Editing: the list hands over the row it opened (read once, on first render);
  // a recent-list lookup is the fallback when the screen was opened another way.
  const [handed] = useState<TransactionDTO | null>(() => (params.id ? takeEditTarget(params.id) : null));
  const [fetched, setFetched] = useState<TransactionDTO | null>(null);
  const editing = handed ?? fetched;

  const [kind, setKind] = useState<Kind>(handed?.type === 'INCOME' ? 'INCOME' : 'EXPENSE');
  const [chosenAccount, setChosenAccount] = useState<string | null>(null);
  const [chosenTo, setChosenTo] = useState<string | null>(null);
  const [chosenCategory, setChosenCategory] = useState<string | null>(handed?.categoryId ?? null);
  const [amount, setAmount] = useState(handed ? trimAmount(handed.amount) : '');
  const [toAmount, setToAmount] = useState('');
  const [description, setDescription] = useState(handed?.description ?? '');
  const [date, setDate] = useState(() => (handed ? fromWallClockISO(handed.occurredAt) : new Date()));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // One key per open form: a retried save returns the first result instead of a duplicate.
  const idempotencyKey = useMemo(() => Crypto.randomUUID(), []);

  useEffect(() => {
    // Opened on its own (a link, or after the app restored this screen): load the lists.
    if (data.accounts.length === 0) void data.loadLists();
    if (!params.id || handed) return;
    let active = true;
    void api.transactions.recent(100).catch(() => null).then((page) => {
      if (!active) return;
      const found = page?.items.find((tx) => tx.id === params.id);
      if (!found) {
        setError('This transaction couldn’t be found. It may have been deleted.');
        return;
      }
      setFetched(found);
      setKind(found.type === 'INCOME' ? 'INCOME' : 'EXPENSE');
      setChosenCategory(found.categoryId);
      setAmount(trimAmount(found.amount));
      setDescription(found.description ?? '');
      setDate(fromWallClockISO(found.occurredAt));
    });
    return () => { active = false; };
    // Runs once for the opened form.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Defaults follow the data instead of being copied into state: the edited
  // row's account, else the chosen one, else the preset (?accountId=), else the first.
  const presetAccount = params.accountId && data.account(params.accountId) ? params.accountId : data.activeAccounts[0]?.id ?? null;
  const accountId = editing?.accountId ?? chosenAccount ?? presetAccount;
  const others = data.activeAccounts.filter((a) => a.id !== accountId);
  const toAccountId = chosenTo && chosenTo !== accountId ? chosenTo : others[0]?.id ?? null;
  const categoryId = chosenCategory && data.category(chosenCategory)?.kind === kind ? chosenCategory : null;
  const account = data.account(accountId);
  const toAccount = data.account(toAccountId);
  const crossCurrency = kind === 'TRANSFER' && account && toAccount && account.currency !== toAccount.currency;

  const save = async () => {
    const value = parseAmount(amount);
    if (!value || Number(value) <= 0) return setError('Enter an amount greater than zero.');
    if (!accountId) return setError('Choose an account.');
    if (kind !== 'TRANSFER' && !categoryId) return setError('Choose a category.');
    if (kind === 'TRANSFER' && !toAccountId) return setError('Choose the account the money goes to.');
    let received: string | undefined;
    if (crossCurrency) {
      const parsed = parseAmount(toAmount);
      if (!parsed || Number(parsed) <= 0) return setError('Enter the amount received.');
      received = parsed;
    }
    const note = description.trim();
    const occurredAt = toWallClockISO(date);

    setPending(true);
    setError(null);
    try {
      if (editing) {
        await api.transactions.update({ id: editing.id, categoryId, amount: value, description: note || null, occurredAt });
      } else if (kind === 'TRANSFER') {
        await api.transactions.transfer({ fromAccountId: accountId, toAccountId: toAccountId!, amount: value, toAmount: received, description: note || undefined, occurredAt, idempotencyKey });
      } else {
        await api.transactions.create({ accountId, categoryId: categoryId!, type: kind, amount: value, description: note || undefined, occurredAt, idempotencyKey });
      }
      haptics.success();
      await data.didChange();
      router.back();
    } catch (failure) {
      haptics.warning();
      setError(errorMessage(failure, 'Couldn’t save. Please try again.'));
      setPending(false);
    }
  };

  const remove = () => {
    if (!editing) return;
    const go = async () => {
      setPending(true);
      try {
        await api.transactions.remove(editing.id);
        haptics.success();
        await data.didChange();
        router.back();
      } catch (failure) {
        setError(errorMessage(failure, 'Couldn’t delete. Please try again.'));
        setPending(false);
      }
    };
    if (Platform.OS === 'web') return void go();
    Alert.alert('Delete this transaction?', 'It is removed from your totals.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void go() },
    ]);
  };

  const label = kind === 'TRANSFER' ? 'transfer' : kind === 'INCOME' ? 'income' : 'expense';

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.page }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.bar, { paddingTop: Platform.OS === 'ios' ? 14 : insets.top + 8, borderBottomColor: colors.line }]}>
        <Pressable accessibilityRole="button" onPress={() => router.back()} disabled={pending} hitSlop={8}>
          <Text style={{ color: colors.money, fontSize: 17 }}>Cancel</Text>
        </Pressable>
        <Text style={[styles.barTitle, { color: colors.ink }]}>{editing ? `Edit ${label}` : `New ${label}`}</Text>
        <View style={{ width: 56 }} />
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]} keyboardShouldPersistTaps="handled">
        {!editing ? (
          <Segmented<Kind>
            value={kind}
            onChange={setKind}
            options={[
              { value: 'EXPENSE', label: 'Expense' },
              { value: 'INCOME', label: 'Income' },
              ...(data.activeAccounts.length >= 2 ? [{ value: 'TRANSFER' as const, label: 'Transfer' }] : []),
            ]}
          />
        ) : null}

        <Field
          label={kind === 'TRANSFER' ? `Amount sent${account ? ` (${account.currency})` : ''}` : `Amount${account ? ` (${account.currency})` : ''}`}
          value={amount}
          onChangeText={setAmount}
          placeholder="0.00"
          keyboardType="decimal-pad"
          autoFocus={!params.id}
          style={styles.amount}
        />

        {editing ? (
          <Text style={{ color: colors.ink2 }}>Account: {account?.name ?? '—'}</Text>
        ) : (
          <Section label={kind === 'TRANSFER' ? 'From' : 'Account'}>
            <Chips value={accountId} onChange={setChosenAccount} options={data.activeAccounts.map((a) => ({ value: a.id, label: `${a.name} · ${a.currency}` }))} />
          </Section>
        )}

        {kind === 'TRANSFER' ? (
          <Section label="To">
            <Chips value={toAccountId} onChange={setChosenTo} options={others.map((a) => ({ value: a.id, label: `${a.name} · ${a.currency}` }))} />
          </Section>
        ) : (
          <Section label="Category">
            <Chips value={categoryId} onChange={setChosenCategory} options={data.categories.filter((c) => c.kind === kind).map((c) => ({ value: c.id, label: c.name }))} />
          </Section>
        )}

        {crossCurrency && toAccount ? (
          <Field label={`Amount received (${toAccount.currency})`} value={toAmount} onChangeText={setToAmount} placeholder="0.00" keyboardType="decimal-pad" />
        ) : null}

        <Field label="Description (optional)" value={description} onChangeText={setDescription} maxLength={200} placeholder="What was this for?" />
        <DateTimeField value={date} onChange={setDate} />

        <ErrorText>{error}</ErrorText>
        <PrimaryButton title="Save" onPress={() => void save()} pending={pending} />
        {editing ? <PrimaryButton title="Delete transaction" tone="down" onPress={remove} disabled={pending} /> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Text style={{ color: colors.ink2, fontSize: 14, fontWeight: '600' }}>{label}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  barTitle: { fontSize: 17, fontWeight: '700' },
  content: { padding: 16, gap: 18 },
  amount: { fontSize: 24, fontWeight: '700' },
});
