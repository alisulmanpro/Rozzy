import type { ProductRecord } from '@/core/database/repositories/productRepository';
import { formatQuantity } from '@/domain/quantity';
import type { ParsedItem } from '@/types';

import type { PendingCartItem } from './pendingCartBridge';
import { matchParsedItemToProduct, normalizeName } from './productMatcher';

/**
 * Builds the cart line for a product the shopkeeper picked after a clarification
 * question ("Ata ya Makki ka ata?"), using the quantity, unit and price from the
 * sentence that was ambiguous. Returns null when that sentence cannot be priced.
 */
export function buildPendingItem(
  product: ProductRecord,
  spoken: ParsedItem | null,
): PendingCartItem | null {
  if (!spoken) return null;

  // The shopkeeper already picked or confirmed this product, so it is not asked about again.
  const match = matchParsedItemToProduct({ ...spoken, product: product.name }, [product], {
    reviewConfirmed: true,
  });

  if (match.status !== 'exact' || !match.unit || !match.pricing) {
    return null;
  }

  return {
    product,
    quantityMilli: match.quantityMilli,
    unit: match.unit,
    pricing: match.pricing,
  };
}

/** "2 piece Anday" - what the app says out loud and shows in the message line. */
export function describePendingItem(item: PendingCartItem): string {
  return `${formatQuantity(item.quantityMilli, item.unit)} ${item.unit} ${item.product.name}`;
}

const YES_WORDS = new Set(['haan', 'han', 'haa', 'ha', 'ji', 'jee', 'yes', 'yeah', 'theek', 'thik', 'sahi', 'bilkul', 'ok', 'okay']);
const NO_WORDS = new Set(['nahi', 'nahin', 'nai', 'nhi', 'na', 'no', 'nope', 'galat']);

export type ClarificationReply =
  | { kind: 'product'; product: ProductRecord }
  | { kind: 'no' }
  | { kind: 'unclear' };

/**
 * Reads the shopkeeper's answer to "Ata ya Makki ka ata?" or "Kya aap ka matlab Ata hai?".
 * - A product name in the answer picks that product (only when exactly one candidate fits).
 * - "haan" accepts the one suggested product; "nahi" means none of them (-> custom item).
 */
export function interpretClarificationReply(
  reply: string,
  candidates: readonly ProductRecord[],
): ClarificationReply {
  const normalized = normalizeName(reply);

  const named = candidates.filter((candidate) => {
    const matchesWord = (text: string) =>
      normalizeName(text)
        .split(' ')
        .some((word) => word.length > 2 && normalized.includes(word));

    return matchesWord(candidate.name) || candidate.aliases.some(matchesWord);
  });

  if (named.length === 1) return { kind: 'product', product: named[0] };
  if (named.length > 1) return { kind: 'unclear' };

  const words = normalized.split(' ');
  const yes = words.some((word) => YES_WORDS.has(word));
  const no = words.some((word) => NO_WORDS.has(word));

  if (no && !yes) return { kind: 'no' };
  if (yes && !no && candidates.length === 1) return { kind: 'product', product: candidates[0] };

  return { kind: 'unclear' };
}
