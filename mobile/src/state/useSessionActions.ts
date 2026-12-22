import { useMemo } from 'react';

import { useServices } from '@/data/ServicesProvider';
import type { CreateShopInput, Shop } from '@/domain/records';

import { stopCartDraftSync } from './cartDraftSync';
import { useSessionStore } from './sessionStore';

export function useSessionActions() {
  const { shops, auth } = useServices();

  return useMemo(() => {
    const setSession = (accountId: string | null, shop: Shop | null) =>
      useSessionStore.getState().setSession(accountId, shop);

    return {
      async check(): Promise<Shop | null> {
        const accountId = await auth.getSession();

        if (!accountId) {
          await shops.endSession();
          setSession(null, null);
          return null;
        }

        const shop = await shops.startGoogleSession(accountId);
        setSession(accountId, shop);
        return shop;
      },

      async loginWithGoogle(): Promise<{
        shop: Shop | null;
      } | null> {
        const account = await auth.signInWithGoogle();

        if (!account) return null;

        await stopCartDraftSync();
        setSession(null, null);
        await shops.endSession();
        await auth.clearSession();

        try {
          const shop = await shops.startGoogleSession(
            account.account_id,
          );

          await auth.saveSession(account.account_id);
          setSession(account.account_id, shop);

          return { shop };
        } catch (error) {
          await shops.endSession();
          await auth.clearSession();
          throw error;
        }
      },

      async createShop(input: CreateShopInput): Promise<Shop> {
        const accountId = await auth.getSession();

        if (!accountId) {
          throw new Error('Please sign in with Google first.');
        }

        const existing = await shops.startGoogleSession(accountId);

        if (existing) {
          setSession(accountId, existing);
          return existing;
        }

        const shop = await shops.create(input, accountId);
        setSession(accountId, shop);
        return shop;
      },

      async logout(): Promise<void> {
        await stopCartDraftSync();
        setSession(null, null);

        try {
          await auth.clearSession();
        } finally {
          try {
            await shops.endSession();
          } finally {
            try {
              await auth.signOutGoogle();
            } finally {
              setSession(null, null);
            }
          }
        }
      },
    };
  }, [shops, auth]);
}
