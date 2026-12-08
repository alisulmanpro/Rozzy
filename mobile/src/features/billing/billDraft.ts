import type { BillPaymentMethod } from '@/core/database/repositories/billRepository';
import type { CustomerRecord } from '@/core/database/repositories/customerRepository';

import type { CartItem } from './cart';

/** What the Bill screen saves in cart_drafts (Task 6). */
export type BillDraft = {
  clientBillId: string;
  cart: CartItem[];
  customer: CustomerRecord | null;
  discount: string;
  paidAmount: string;
  paymentType: string;
  paymentMethod: BillPaymentMethod;
};

/** "line-7" -> 7, so new lines after a restore never reuse a key. */
export function cartKeyNumber(key: string): number {
  const n = Number(key.replace(/^line-/, ''));
  return Number.isFinite(n) ? n : 0;
}
