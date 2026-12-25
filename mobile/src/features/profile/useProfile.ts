/**
 * The profile from the phone (instant, works offline). The cloud copy is fetched behind it;
 * if that fails nothing is lost, the phone's copy stays on screen.
 */
import { useCallback, useEffect, useState } from 'react';

import { useServices } from '@/data/ServicesProvider';
import type { LocalProfile } from '@/domain/account';
import { useSessionStore } from '@/state/sessionStore';

export function useProfile() {
  const { account, profile: local } = useServices();
  const accountId = useSessionStore((s) => s.accountId);
  const [profile, setProfile] = useState<LocalProfile | null>(null);

  const reload = useCallback(async () => {
    if (accountId) setProfile(await local.get(accountId));
  }, [accountId, local]);

  useEffect(() => {
    if (!accountId) return undefined;
    let active = true;
    const show = async () => {
      const value = await local.get(accountId);
      if (active) setProfile(value);
    };
    const refresh = async () => {
      await show();
      await local.cache(accountId, await account.getProfile());
      await show();
    };
    void refresh().catch(() => {});
    const unsubscribe = local.subscribe(() => void show().catch(() => {}));
    return () => {
      active = false;
      unsubscribe();
    };
  }, [accountId, account, local]);

  return { profile, reload };
}
