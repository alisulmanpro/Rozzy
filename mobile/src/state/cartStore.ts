/**
 * The bill being made (Task 8). One store for the whole app, so the Voice screen
 * adds lines straight into it and the Bill screen just reads it. No hand-off through
 * AsyncStorage any more, so a voice line can no longer be lost or added twice (B21).
 *
 * The store holds what the shopkeeper typed (text), like the old screen state did;
 * domain/cart.ts turns it into paisa and milli-units.
 */
import { randomUUID } from 'expo-crypto';
import { create } from 'zustand';

import {
  addPendingToCart,
  addProductToCart,
  releaseFixedTotal,
  type CartItem,
  type PendingCartItem,
} from '@/domain/cart';
import type { BillPaymentMethod, CustomerRecord, ProductRecord } from '@/domain/records';

export type PaymentType = 'Cash' | 'Udhaar';

/** What gets saved in cart_drafts (Task 6). Same shape as before, so old drafts still load. */
export type BillDraft = {
  clientBillId: string;
  cart: CartItem[];
  customer: CustomerRecord | null;
  discount: string;
  paidAmount: string;
  paymentType: string;
  paymentMethod: BillPaymentMethod;
};

export type CartState = {
  /** B14: one id per bill. Saving twice with it gives back the same bill. */
  clientBillId: string;
  items: CartItem[];
  customer: CustomerRecord | null;
  discount: string;
  paidAmount: string;
  paymentType: string;
  paymentMethod: BillPaymentMethod;
  /** Last number used in a line key ("line-7"). */
  lastKey: number;
  /** Bumps on every change the draft should save. */
  revision: number;
  /** Task 16: voice lines the shopkeeper deleted (for the accuracy metric; not saved in the draft). */
  voiceRemoved: number;
  /** Task 17: sentences the shopkeeper said for this bill (only used if they agreed to share voice samples). */
  heard: string[];
};

export type CartActions = {
  addProduct(product: ProductRecord): void;
  addPending(items: readonly PendingCartItem[]): void;
  noteHeard(sentence: string): void;
  updateItem(key: string, field: 'quantity' | 'price', value: string): void;
  removeItem(key: string): void;
  setCustomer(customer: CustomerRecord | null): void;
  setDiscount(text: string): void;
  setPaidAmount(text: string): void;
  setPaymentType(type: string): void;
  setPaymentMethod(method: BillPaymentMethod): void;
  /** Puts a saved draft back, keeping lines added before it loaded. */
  restore(draft: BillDraft): void;
  /** A new empty bill with a new id (after save, or on logout). */
  reset(): void;
};

export type CartStore = CartState & CartActions;

/** Only digits and one dot, or blank while typing. */
const NUMBER_TEXT = /^\d*\.?\d*$/;

/** "line-7" -> 7, so new lines after a restore never reuse a key. */
export function cartKeyNumber(key: string): number {
  const n = Number(key.replace(/^line-/, ''));
  return Number.isFinite(n) ? n : 0;
}

export function emptyCart(): CartState {
  return {
    clientBillId: randomUUID(),
    items: [],
    customer: null,
    discount: '0',
    paidAmount: '',
    paymentType: 'Cash',
    paymentMethod: 'cash',
    lastKey: 0,
    revision: 0,
    voiceRemoved: 0,
    heard: [],
  };
}

export function draftFromCart(state: CartState): BillDraft {
  return {
    clientBillId: state.clientBillId,
    cart: state.items,
    customer: state.customer,
    discount: state.discount,
    paidAmount: state.paidAmount,
    paymentType: state.paymentType,
    paymentMethod: state.paymentMethod,
  };
}

export const useCartStore = create<CartStore>()((set) => {
  /** Runs a cart change with a key maker that counts on from lastKey. */
  const withKeys = (state: CartState, change: (nextKey: () => string) => CartItem[]) => {
    let last = state.lastKey;
    const items = change(() => `line-${(last += 1)}`);
    return { items, lastKey: last, revision: state.revision + 1 };
  };

  return {
    ...emptyCart(),

    addProduct: (product) =>
      set((s) => withKeys(s, (next) => addProductToCart(s.items, product, next))),

    addPending: (pending) => {
      if (pending.length === 0) return;
      set((s) => withKeys(s, (next) => addPendingToCart(s.items, pending, next)));
    },

    noteHeard: (sentence) => set((s) => ({ heard: [...s.heard, sentence].slice(-10) })),

    updateItem: (key, field, value) => {
      if (value !== '' && !NUMBER_TEXT.test(value)) return;
      set((s) => ({
        items: s.items.map((item) =>
          item.key === key
            ? { ...releaseFixedTotal(item), [field]: value, ...(item.voice ? { voice: 'edited' as const } : {}) }
            : item,
        ),
        revision: s.revision + 1,
      }));
    },

    removeItem: (key) =>
      set((s) => ({
        items: s.items.filter((i) => i.key !== key),
        voiceRemoved: s.voiceRemoved + (s.items.some((i) => i.key === key && i.voice) ? 1 : 0),
        revision: s.revision + 1,
      })),

    setCustomer: (customer) => set((s) => ({ customer, revision: s.revision + 1 })),
    setDiscount: (discount) => set((s) => ({ discount, revision: s.revision + 1 })),
    setPaidAmount: (paidAmount) => set((s) => ({ paidAmount, revision: s.revision + 1 })),
    setPaymentType: (paymentType) => set((s) => ({ paymentType, revision: s.revision + 1 })),
    setPaymentMethod: (paymentMethod) => set((s) => ({ paymentMethod, revision: s.revision + 1 })),

    restore: (draft) =>
      set((s) => {
        if (draft.cart.length === 0) return s;
        const lastKey = Math.max(s.lastKey, ...draft.cart.map((i) => cartKeyNumber(i.key)));
        // lines added before the draft loaded (e.g. by voice) keep their place after it,
        // with fresh keys so they never clash with the draft's keys
        let next = lastKey;
        const extra = s.items.map((i) => ({ ...i, key: `line-${(next += 1)}` }));
        return {
          clientBillId: draft.clientBillId,
          items: [...draft.cart, ...extra],
          customer: draft.customer,
          discount: draft.discount,
          paidAmount: draft.paidAmount,
          paymentType: draft.paymentType,
          paymentMethod: draft.paymentMethod,
          lastKey: next,
          revision: s.revision + 1,
        };
      }),

    reset: () => set((s) => ({ ...emptyCart(), revision: s.revision + 1 })),
  };
});
