import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ThemeProvider, useTheme } from '@/theme/theme';
import { SessionProvider, useSession } from '@/state/session';
import { DataProvider, useData } from '@/state/data';
import { AnimatedSplash } from '@/components/splash';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);

/** The animated splash stays at least this long, so it never just flickers. */
const MINIMUM_SPLASH_MS = 1300;

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <SessionProvider>
          <DataProvider>
            <Shell />
          </DataProvider>
        </SessionProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function Shell() {
  const { colors, scheme } = useTheme();
  const session = useSession();
  const data = useData();
  const [splashing, setSplashing] = useState(true);

  useEffect(() => {
    const started = Date.now();
    void session.bootstrap().finally(() => {
      setTimeout(() => setSplashing(false), Math.max(0, MINIMUM_SPLASH_MS - (Date.now() - started)));
    });
    // Runs once at launch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Signing out (or a deleted account) clears every shared list.
  useEffect(() => {
    if (session.state === 'signedOut') data.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.state]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.page }}>
      <StatusBar style={splashing || scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.page },
          headerStyle: { backgroundColor: colors.page },
          headerTintColor: colors.money,
          headerTitleStyle: { color: colors.ink },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
        <Stack.Screen name="transaction" options={{ presentation: 'modal' }} />
        <Stack.Screen name="new-account" options={{ presentation: 'modal' }} />
        <Stack.Screen name="account/[id]" />
        <Stack.Screen name="delete-account" />
      </Stack>
      <AnimatedSplash visible={splashing} onFirstFrame={() => void SplashScreen.hideAsync().catch(() => undefined)} />
    </View>
  );
}
