import { useEffect } from 'react';
import { Redirect, Tabs } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSession } from '@/state/session';
import { useData } from '@/state/data';
import { useTheme } from '@/theme/theme';
import { Message } from '@/components/ui';
import { View } from 'react-native';

/** The signed-in app. Signed-out visitors go to the sign-in screen. */
export default function TabsLayout() {
  const session = useSession();
  const data = useData();
  const { colors } = useTheme();

  useEffect(() => {
    if (session.state === 'signedIn') void data.loadLists();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.state]);

  if (session.state === 'loading') return <View style={{ flex: 1, backgroundColor: colors.page }} />;
  if (session.state === 'signedOut') return <Redirect href="/sign-in" />;
  if (session.state === 'unreachable') {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.page }}>
        <Message title="You’re offline" body="EntraSave couldn’t reach the server. Check your connection." onRetry={() => void session.bootstrap()} />
      </View>
    );
  }

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.money,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.line },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ focused, size }) => <Ionicons name="home-outline" color={focused ? colors.money : colors.muted} size={size} /> }} />
      <Tabs.Screen name="activity" options={{ title: 'Activity', tabBarIcon: ({ focused, size }) => <Ionicons name="swap-horizontal" color={focused ? colors.money : colors.muted} size={size} /> }} />
      <Tabs.Screen name="accounts" options={{ title: 'Accounts', tabBarIcon: ({ focused, size }) => <Ionicons name="card-outline" color={focused ? colors.money : colors.muted} size={size} /> }} />
      <Tabs.Screen name="more" options={{ title: 'More', tabBarIcon: ({ focused, size }) => <Ionicons name="ellipsis-horizontal-circle-outline" color={focused ? colors.money : colors.muted} size={size} /> }} />
    </Tabs>
  );
}
