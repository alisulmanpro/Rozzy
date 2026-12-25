/** Sends waiting profile events at start, when the app returns, when the network returns and every minute. */
import { useEffect } from 'react';
import { AppState } from 'react-native';
import * as Network from 'expo-network';

import { useServices } from '@/data/ServicesProvider';

export function useEventSync(): void {
  const { profile } = useServices();

  useEffect(() => {
    const run = () => void profile.flush().catch(() => {});
    run();
    const timer = setInterval(run, 60_000);
    const appSub = AppState.addEventListener('change', (s) => s === 'active' && run());
    const netSub = Network.addNetworkStateListener((s) => s.isConnected !== false && run());
    return () => {
      clearInterval(timer);
      appSub.remove();
      netSub.remove();
    };
  }, [profile]);
}
