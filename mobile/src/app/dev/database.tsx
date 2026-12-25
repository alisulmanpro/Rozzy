import { Redirect } from 'expo-router';
import DatabaseScreen from '@/features/dev/DatabaseScreen';

export default function DatabaseRoute() {
  if (!__DEV__) return <Redirect href="/home" />;
  return <DatabaseScreen />;
}
