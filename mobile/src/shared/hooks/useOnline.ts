/**
 * Can the app reach the Rozzy server? (Task 10 banner, Task 13 hook.)
 *
 * Two checks: the phone's own network state (expo-network, instant, tells us "airplane mode / no wifi"),
 * then the server's /health when the phone says it is online (the server itself may be down).
 * Re-checked every 30 s and when the app comes back to the front.
 * Billing works offline; only voice needs the server, so this only changes what we show.
 */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import * as Network from 'expo-network';

import { useServices } from '@/data/ServicesProvider';

export const ONLINE_CHECK_MS = 30_000;

/** The decision, apart from the hook so it is tested: null while unknown. */
export function isOnline(networkConnected: boolean | undefined, serverOk: boolean | null): boolean | null {
  if (networkConnected === false) return false;
  return serverOk;
}

export function useOnline(): boolean | null {
  const { server } = useServices();
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    const check = async () => {
      const state = await Network.getNetworkStateAsync().catch(() => null);
      if (state?.isConnected === false) {
        if (active) setOnline(false);
        return;
      }
      const result = await server.test().catch(() => ({ ok: false }));
      if (active) setOnline(isOnline(state?.isConnected, result.ok));
    };

    void check();
    const timer = setInterval(() => void check(), ONLINE_CHECK_MS);
    const appSub = AppState.addEventListener('change', (s) => s === 'active' && void check());
    const netSub = Network.addNetworkStateListener((s) => {
      if (s.isConnected === false) setOnline(false);
      else void check();
    });
    return () => {
      active = false;
      clearInterval(timer);
      appSub.remove();
      netSub.remove();
    };
  }, [server]);

  return online;
}
