/**
 * Keeps the cart store saved in cart_drafts (Task 6 + Task 8).
 * Loads the draft once, then saves 400 ms after the last change.
 * An empty cart clears the draft. After a bill is saved, createBill already
 * deleted the draft; reset() then makes an empty cart, which clears it again (harmless).
 */
import type { CartDraftService } from '@/data/services';

import { draftFromCart, useCartStore, type BillDraft } from './cartStore';

export const DRAFT_SAVE_DELAY_MS = 400;

export type DraftSync = {
  /** Resolves when the saved draft is in the store. */
  ready: Promise<void>;
  /** Stops saving (and drops a save that was waiting). */
  stop(): void;
  /** Writes now instead of waiting (used before the app goes to the background). */
  flush(): Promise<void>;
};

export function startCartDraftSync(drafts: CartDraftService, delayMs = DRAFT_SAVE_DELAY_MS): DraftSync {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let loaded = false;
  let stopped = false;
  let lastWrite: Promise<void> = Promise.resolve();

  const write = () => {
    timer = null;
    if (stopped) return lastWrite;
    const state = useCartStore.getState();
    const job = state.items.length === 0 ? drafts.clear() : drafts.save<BillDraft>(draftFromCart(state));
    lastWrite = job.catch((err: unknown) => console.warn('Cart draft save failed:', err));
    return lastWrite;
  };

  const ready = drafts
    .load<BillDraft>()
    .then((draft) => {
      if (draft && !stopped) useCartStore.getState().restore(draft);
    })
    .catch((err: unknown) => console.warn('Cart draft load failed:', err))
    .finally(() => {
      loaded = true;
    });

  const unsubscribe = useCartStore.subscribe((state, previous) => {
    if (!loaded || stopped || state.revision === previous.revision) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void write(), delayMs);
  });

  return {
    ready,
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      timer = null;
      unsubscribe();
    },
    flush() {
      if (!timer) return lastWrite;
      clearTimeout(timer);
      return write();
    },
  };
}

let running: DraftSync | null = null;

/** Starts the sync once (the Bill screen calls this). Returns when the draft is loaded. */
export function ensureCartDraftSync(drafts: CartDraftService): Promise<void> {
  running ??= startCartDraftSync(drafts);
  return running.ready;
}

/** On logout: stop saving and start a fresh empty cart. The next shop loads its own draft. */
export async function stopCartDraftSync(): Promise<void> {
  const previous = running;
  previous?.stop();
  running = null;
  useCartStore.getState().reset();

  if (previous) {
    await previous.ready;
    await previous.flush();
  }
}
