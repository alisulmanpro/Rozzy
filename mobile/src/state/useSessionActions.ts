import { useMemo } from 'react';

import { useServices } from '@/data/ServicesProvider';
import type { CreateShopInput, Shop } from '@/domain/records';

import { stopCartDraftSync } from './cartDraftSync';
import { useSessionStore } from './sessionStore';

export function useSessionActions() {
  const { shops, auth, account: cloudAccount, device, cloud, database } = useServices();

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
          let shop = await shops.startGoogleSession(
            account.account_id,
          );

          // new phone or reinstall: the account already has a shop, so do not ask for it again
          if (!shop) {
            const saved = await cloudAccount.getShop();
            if (saved) {
              shop = await shops.create({ id: saved.id, name: saved.name }, account.account_id);
            }
          }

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

        const name = input.name.trim();
        if (!name) throw new Error('Shop name is required.');

        const location = await device.detectLocation();
        const saved = await cloudAccount.getShop();
        const id = saved?.id;
        // the account and its location are registered first, so a shop never exists only half
        await cloudAccount.saveShop({ id, name, location });
        const shop = await shops.create(
          { ...input, id: id ?? (await cloudAccount.getShop())?.id, name, city: location.city ?? undefined },
          accountId,
        );
        setSession(accountId, shop);
        return shop;
      },

      async updateShopName(name: string): Promise<void> {
        const { shop, accountId, setShop } = useSessionStore.getState();
        if (!shop || !accountId) throw new Error('Shop not found.');
        const saved = await cloudAccount.getShop();
        await cloudAccount.saveShop({ id: saved?.id ?? shop.id, name });
        await shops.updateName(shop.id, name);
        setShop({ ...shop, name: name.trim() });
      },

      async deleteAccount(): Promise<void> {
        const status = await cloud.status();
        if (status.enabled) await cloud.disable(true);
        await cloudAccount.delete();

        await stopCartDraftSync();
        setSession(null, null);
        await auth.clearSession();
        await database.wipe();
        await auth.signOutGoogle().catch(() => {});
        setSession(null, null);
      },

      async logout(): Promise<void> {
        await stopCartDraftSync();
        setSession(null, null);

        try {
          await cloudAccount.signOut().catch(() => {});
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
  }, [shops, auth, cloudAccount, device, cloud, database]);
}
