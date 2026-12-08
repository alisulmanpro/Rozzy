/**
 * "Something changed, read again" (Task 8). Services bump a counter after each write;
 * screens that show that data reload when the counter moves. This replaces "reload on
 * every focus", so going back to a list that did not change costs nothing.
 */
import { create } from 'zustand';

export type DataKind = 'products' | 'customers' | 'bills' | 'shop';

type DataVersionStore = {
  versions: Record<DataKind, number>;
  bump(...kinds: DataKind[]): void;
};

export const useDataVersionStore = create<DataVersionStore>()((set) => ({
  versions: { products: 0, customers: 0, bills: 0, shop: 0 },
  bump: (...kinds) =>
    set((s) => {
      const versions = { ...s.versions };
      for (const kind of kinds) versions[kind] += 1;
      return { versions };
    }),
}));

/** The counter for one kind. Put it in a useEffect/useCallback dependency list to reload. */
export function useDataVersion(kind: DataKind): number {
  return useDataVersionStore((s) => s.versions[kind]);
}

export function bumpData(...kinds: DataKind[]): void {
  useDataVersionStore.getState().bump(...kinds);
}
