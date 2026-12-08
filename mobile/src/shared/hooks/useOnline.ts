/**
 * Is the Rozzy server reachable? (Task 10: offline banner.)
 * Asks /health every 30 s while the app is open, and again when the app comes back to the front.
 * Billing works offline; only voice needs the server, so this only changes what we show.
 */
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { useServices } from '@/data/ServicesProvider';

export const ONLINE_CHECK_MS = 30_000;

export function useOnline(): boolean | null {
  const { server } = useServices();
  const [online, setOnline] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    const check = () =>
      server
        .test()
        .then((r) => active && setOnline(r.ok))
        .catch(() => active && setOnline(false));

    void check();
    const timer = setInterval(check, ONLINE_CHECK_MS);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && void check());
    return () => {
      active = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [server]);

  return online;
}
