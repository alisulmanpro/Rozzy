import type { ProductRecord } from '@/core/database/repositories/productRepository';
import { formatQuantity } from '@/domain/quantity';
import type { ParsedItem } from '@/types';

import type { PendingCartItem } from './pendingCartBridge';
import { matchParsedItemToProduct } from './productMatcher';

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

  const match = matchParsedItemToProduct({ ...spoken, product: product.name }, [product]);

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
