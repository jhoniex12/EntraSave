import { useEffect, useState } from 'react';
import { Image, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import * as AppleAuthentication from 'expo-apple-authentication';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSession } from '@/state/session';
import { useTheme } from '@/theme/theme';
import { api } from '@/lib/endpoints';
import { appleNonce } from '@/lib/oauth';
import { PRIVACY_URL, TERMS_URL } from '@/lib/config';
import type { SignInProvider } from '@/lib/app-types';
import type { AuthProvidersDTO } from '@/lib/types';
import { ErrorText, Field, PrimaryButton, Segmented, haptics } from '@/components/ui';
import { AppleLogo, FacebookLogo, GoogleLogo } from '@/components/logos';

type Mode = 'signIn' | 'signUp';

export default function SignInScreen() {
  const session = useSession();
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('signIn');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [providers, setProviders] = useState<AuthProvidersDTO | null>(null);
  const [nativeApple, setNativeApple] = useState(false);

  useEffect(() => {
    void api.auth.providers().then(setProviders).catch(() => undefined);
    if (Platform.OS === 'ios') void AppleAuthentication.isAvailableAsync().then(setNativeApple);
  }, []);

  if (session.state === 'signedIn') return <Redirect href="/" />;

  const run = async (work: () => Promise<void>) => {
    setPending(true);
    setError(null);
    try {
      await work();
      haptics.success();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Something went wrong. Please try again.');
      haptics.warning();
    } finally {
      setPending(false);
    }
  };

  const submit = () => {
    if (pending || !email.trim() || password.length < 8) return;
    const name = displayName.trim();
    void run(() => mode === 'signIn'
      ? session.signIn(email.trim(), password)
      : session.signUp(email.trim(), password, name || undefined));
  };

  const signInWithApple = () => run(async () => {
    const nonce = await appleNonce();
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
        nonce: nonce.hashed,
      });
      await session.signInWithApple(credential, nonce.raw);
    } catch (failure) {
      if ((failure as { code?: string }).code === 'ERR_REQUEST_CANCELED') return;
      throw failure;
    }
  });

  // Sign in with Apple is offered whenever other providers are (App Review 4.8):
  // natively on iPhone, through Apple's web sign-in elsewhere.
  const appleNative = nativeApple && (providers?.appleNativeEnabled ?? false);
  const appleWeb = !appleNative && (providers?.appleEnabled ?? false);

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.page }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={[styles.content, { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 24 }]} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <Image source={require('../../assets/brand/splash-logo.png')} style={styles.logo} accessibilityIgnoresInvertColors />
          <Text style={[styles.name, { color: colors.ink }]}>EntraSave</Text>
          <Text style={{ color: colors.muted, fontSize: 15 }}>Your money, made simple.</Text>
        </View>

        {session.notice ? (
          <View style={[styles.notice, { backgroundColor: colors.soft }]}>
            <Text style={{ color: colors.ink2, fontSize: 14 }}>{session.notice}</Text>
          </View>
        ) : null}

        <View style={{ gap: 10 }}>
          {appleNative ? (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={scheme === 'dark' ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={26}
              style={styles.appleButton}
              onPress={() => void signInWithApple()}
            />
          ) : null}
          {appleWeb ? <ProviderButton label="Continue with Apple" provider="apple" disabled={pending} onPress={() => void run(() => session.signInWith('apple'))} /> : null}
          {providers?.googleEnabled ? <ProviderButton label="Continue with Google" provider="google" disabled={pending} onPress={() => void run(() => session.signInWith('google'))} /> : null}
          {providers?.facebookEnabled ? <ProviderButton label="Continue with Facebook" provider="facebook" disabled={pending} onPress={() => void run(() => session.signInWith('facebook'))} /> : null}
        </View>

        <Segmented<Mode> value={mode} onChange={(next) => { setMode(next); setError(null); }} options={[{ value: 'signIn', label: 'Sign in' }, { value: 'signUp', label: 'Create account' }]} />

        <View style={{ gap: 12 }}>
          {mode === 'signUp' ? <Field placeholder="Display name (optional)" value={displayName} onChangeText={setDisplayName} autoComplete="name" textContentType="name" maxLength={100} /> : null}
          <Field placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="username" maxLength={254} />
          <Field
            placeholder="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete={mode === 'signIn' ? 'current-password' : 'new-password'}
            textContentType={mode === 'signIn' ? 'password' : 'newPassword'}
            returnKeyType="go"
            onSubmitEditing={submit}
            maxLength={128}
          />
          {mode === 'signUp' ? (
            <Text style={{ color: colors.muted, fontSize: 12 }}>At least 8 characters, with uppercase and lowercase letters, a number and a special character.</Text>
          ) : null}
        </View>

        <ErrorText>{error}</ErrorText>
        <PrimaryButton title={mode === 'signIn' ? 'Sign in' : 'Create account'} onPress={submit} pending={pending} disabled={!email.trim() || password.length < 8} />

        <View style={styles.links}>
          <Text style={{ color: colors.money }} accessibilityRole="link" onPress={() => void Linking.openURL(PRIVACY_URL)}>Privacy</Text>
          <Text style={{ color: colors.money }} accessibilityRole="link" onPress={() => void Linking.openURL(TERMS_URL)}>Terms</Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ProviderButton({ label, provider, onPress, disabled }: { label: string; provider: SignInProvider; onPress: () => void; disabled: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.provider, { backgroundColor: colors.card, borderColor: colors.lineStrong, opacity: disabled ? 0.6 : pressed ? 0.8 : 1 }]}
    >
      {provider === 'google' ? <GoogleLogo /> : provider === 'facebook' ? <FacebookLogo /> : <AppleLogo color={colors.ink} />}
      <Text style={[styles.providerText, { color: colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 24, gap: 20, maxWidth: 520, width: '100%', alignSelf: 'center' },
  header: { alignItems: 'center', gap: 8 },
  logo: { width: 76, height: 76 },
  name: { fontSize: 34, fontWeight: '800', letterSpacing: -0.6 },
  notice: { borderRadius: 12, padding: 12 },
  appleButton: { height: 52, width: '100%' },
  provider: { minHeight: 52, borderRadius: 26, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  providerText: { fontSize: 17, fontWeight: '600' },
  links: { flexDirection: 'row', justifyContent: 'center', gap: 20 },
});
