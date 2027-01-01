import { useLocalSearchParams } from 'expo-router';
import { ActivityScreen } from '@/components/activity-screen';
import { useData } from '@/state/data';

/** One account's activity, pushed from the Accounts tab. */
export default function AccountActivity() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const data = useData();
  return <ActivityScreen accountId={id} title={data.account(id)?.name ?? 'Account'} />;
}
