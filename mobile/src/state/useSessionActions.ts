/**
 * Log in, set up a shop, log out (Task 8). Each one updates the database AND the stores,
 * so no screen forgets one half (e.g. logging out but leaving the old shop's cart on screen).
 */
import { useMemo } from 'react';

import { useServices } from '@/data/ServicesProvider';
import type { CreateShopInput, Shop } from '@/domain/records';

import { stopCartDraftSync } from './cartDraftSync';
import { useSessionStore } from './sessionStore';

export function useSessionActions() {
  const { shops } = useServices();

  return useMemo(() => {
    const setShop = (shop: Shop | null) => useSessionStore.getState().setShop(shop);

    return {
      /** At start: is a shop signed in on this phone? */
      async check(): Promise<Shop | null> {
        const shop = await shops.getActive();
        setShop(shop);
        return shop;
      },
      /** B16: opens the shop that is already on this phone, never a new empty one. */
      async login(): Promise<Shop | null> {
        const shop = await shops.startSession();
        setShop(shop);
        return shop;
      },
      async createShop(input: CreateShopInput): Promise<Shop> {
        const shop = await shops.create(input);
        setShop(shop);
        return shop;
      },
      /** The cart draft stays in the database for next time; the screen starts empty. */
      async logout(): Promise<void> {
        stopCartDraftSync();
        try {
          await shops.endSession();
        } finally {
          setShop(null);
        }
      },
    };
  }, [shops]);
}
