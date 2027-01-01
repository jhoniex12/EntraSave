import { useState } from 'react';
import { Alert, Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { api } from '@/lib/endpoints';
import { errorMessage } from '@/lib/api';
import { APP_VERSION, MANAGE_ACCOUNT_URL, PRIVACY_URL, TERMS_URL, WEBSITE } from '@/lib/config';
import { CURRENCIES } from '@/lib/app-types';
import { useSession } from '@/state/session';
import { useData } from '@/state/data';
import { useTheme, type AppearanceSetting } from '@/theme/theme';
import { Page } from '@/components/page';
import { Card, Chips, ErrorText, Muted, Segmented, Title, haptics } from '@/components/ui';

export default function MoreScreen() {
  const session = useSession();
  const data = useData();
  const { colors, appearance, setAppearance } = useTheme();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const user = session.user;
  if (!user) return null;
  const name = user.displayName || user.email.split('@')[0] || 'Account';

  const changeCurrency = async (currency: string) => {
    if (currency === user.baseCurrency || saving) return;
    setSaving(true);
    setError(null);
    try {
      await api.users.updateCurrency(currency);
      await session.refreshUser();
      await data.didChange();
      haptics.success();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setSaving(false);
    }
  };

  const signOut = () => {
    const go = () => void session.signOut();
    if (Platform.OS === 'web') return go();
    Alert.alert('Sign out of EntraSave?', 'You’ll be signed out on all your devices, including the website.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign out', style: 'destructive', onPress: go },
    ]);
  };

  return (
    <Page title="More">
      <Card>
        <View style={styles.profile}>
          <View style={[styles.avatar, { backgroundColor: colors.forest }]}>
            <Text style={{ color: colors.onForest, fontSize: 22, fontWeight: '800' }}>{name.charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.name, { color: colors.ink }]}>{name}</Text>
            <Muted style={{ fontSize: 14 }}>{user.email}</Muted>
          </View>
        </View>
      </Card>

      <Card>
        <Title>Appearance</Title>
        <Segmented<AppearanceSetting> value={appearance} onChange={setAppearance} options={[
          { value: 'system', label: 'System' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
        ]} />
      </Card>

      <Card>
        <Title>Base currency</Title>
        <Muted>Totals across accounts and budgets are shown in this currency. Amounts in other currencies are estimated.</Muted>
        <Chips value={user.baseCurrency} onChange={(code) => void changeCurrency(code)} options={CURRENCIES.map((c) => ({ value: c.code, label: c.code }))} />
        <ErrorText>{error}</ErrorText>
      </Card>

      <Card>
        <Title>Sign-in methods</Title>
        <Method label="Email and password" connected={user.hasPassword} />
        <Method label="Google" connected={user.googleLinked} />
        <Method label="Facebook" connected={user.facebookLinked} />
        <Method label="Apple" connected={user.appleLinked ?? false} />
        <LinkRow label="Manage sign-in methods on the website" url={MANAGE_ACCOUNT_URL} />
      </Card>

      <Card>
        <Title>About</Title>
        <LinkRow label="Privacy Policy" url={PRIVACY_URL} />
        <LinkRow label="Terms of Service" url={TERMS_URL} />
        <LinkRow label="entrasave.com" url={WEBSITE} />
        <View style={styles.method}><Text style={{ color: colors.ink2 }}>Version</Text><Muted style={{ fontSize: 14 }}>{APP_VERSION}</Muted></View>
      </Card>

      <Card>
        <Pressable accessibilityRole="button" onPress={signOut} style={styles.action}>
          <Text style={{ color: colors.money, fontSize: 16, fontWeight: '600' }}>Sign out</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => router.push('/delete-account')} style={[styles.action, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line }]}>
          <Text style={{ color: colors.down, fontSize: 16, fontWeight: '600' }}>Delete account</Text>
        </Pressable>
      </Card>
    </Page>
  );
}

function Method({ label, connected }: { label: string; connected: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={styles.method}>
      <Text style={{ color: colors.ink2, fontSize: 15 }}>{label}</Text>
      <Text style={{ color: connected ? colors.money : colors.muted, fontSize: 14 }}>{connected ? 'Connected' : 'Not connected'}</Text>
    </View>
  );
}

function LinkRow({ label, url }: { label: string; url: string }) {
  const { colors } = useTheme();
  return (
    <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(url)} style={styles.method}>
      <Text style={{ color: colors.money, fontSize: 15 }}>{label}</Text>
      <Ionicons name="open-outline" size={16} color={colors.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  profile: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  avatar: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 18, fontWeight: '700' },
  method: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 36 },
  action: { minHeight: 44, justifyContent: 'center' },
});
