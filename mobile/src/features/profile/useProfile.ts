/** Loads the signed-in account's profile; `error` is set when it cannot be reached (e.g. offline). */
import { useCallback, useEffect, useState } from 'react';

import { useServices } from '@/data/ServicesProvider';
import type { AccountProfile } from '@/domain/account';

export function useProfile() {
  const { account } = useServices();
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setProfile(await account.getProfile());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Profile load nahi ho saki.');
    }
  }, [account]);

  useEffect(() => {
    // the state is set after the request answers, not during the effect
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void reload();
  }, [reload]);

  return { profile, error, reload };
}
