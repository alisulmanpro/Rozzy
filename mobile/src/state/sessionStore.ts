/**
 * The signed-in shop (Task 8). Read once at start, set on login / shop setup, cleared on logout.
 * Screens read the shop from here instead of asking the database on every focus.
 */
import { create } from 'zustand';

import type { Shop } from '@/domain/records';

type SessionStore = {
  shop: Shop | null;
  accountId: string | null;
  setSession(accountId: string | null, shop: Shop | null): void;
  /** false until the first read at start is done. */
  checked: boolean;
  setShop(shop: Shop | null): void;
};

export const useSessionStore = create<SessionStore>()((set) => ({
  shop: null,
  accountId: null,
  setSession: (accountId, shop) => set({
    accountId,
    shop: accountId ? shop : null,
    checked: true,
  }),
  checked: false,
  setShop: (shop) => set({ shop, checked: true }),
}));

export function useActiveShop(): Shop | null {
  return useSessionStore((s) => s.shop);
}
