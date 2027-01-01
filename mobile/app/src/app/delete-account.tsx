import { useState } from 'react';
import { router } from 'expo-router';
import { Text } from 'react-native';
import { errorMessage } from '@/lib/api';
import { useSession } from '@/state/session';
import { useTheme } from '@/theme/theme';
import { Page, IconButton } from '@/components/page';
import { Card, ErrorText, Field, PrimaryButton, haptics } from '@/components/ui';

/** In-app account deletion (App Store guideline 5.1.1(v); Google Play's account deletion rule). */
export default function DeleteAccountScreen() {
  const session = useSession();
  const { colors } = useTheme();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasPassword = session.user?.hasPassword ?? false;
  const ready = confirm === 'DELETE' && (!hasPassword || password.length > 0);

  const submit = async () => {
    setPending(true);
    setError(null);
    try {
      await session.deleteAccount(hasPassword ? password : undefined);
    } catch (failure) {
      haptics.warning();
      setError(errorMessage(failure, 'Couldn’t delete the account. Please try again.'));
      setPending(false);
    }
  };

  return (
    <Page title="Delete account" left={<IconButton icon="chevron-back" label="Back" onPress={() => router.back()} />}>
      <Card>
        <Text style={{ color: colors.ink2, fontSize: 15, lineHeight: 21 }}>
          This permanently erases your EntraSave account and everything in it: accounts, transactions, categories,
          budgets, calendar notes and your password vault. You’ll be signed out everywhere. It can’t be undone.
        </Text>
      </Card>
      {hasPassword ? <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry textContentType="password" autoComplete="current-password" /> : null}
      <Field label="Type DELETE to confirm" value={confirm} onChangeText={setConfirm} autoCapitalize="characters" autoCorrect={false} />
      <ErrorText>{error}</ErrorText>
      <PrimaryButton title="Delete my account" tone="down" onPress={() => void submit()} pending={pending} disabled={!ready} />
    </Page>
  );
}
