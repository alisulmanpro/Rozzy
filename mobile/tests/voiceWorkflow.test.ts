import { matchParsedItemToProduct } from '@/shared/utils/productMatcher';
import {
  setPendingCartItems,
  consumePendingCartItems,
  clearPendingCartItems,
  type PendingCartItem,
} from '@/shared/utils/pendingCartBridge';
import type { ProductRecord } from '@/core/database/repositories/productRepository';

import { makeParsedItem } from './helpers/fixtures';

const mockCatalogue: ProductRecord[] = [
  {
    id: 'p1',
    shop_id: 's1',
    name: 'Cheeni',
    aliases: ['chini', 'khand'],
    barcode: null,
    unit: 'kg',
    price: 150,
    stockQuantity: 25,
    lowStockThreshold: 5,
    isActive: true,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'p2',
    shop_id: 's1',
    name: 'Doodh',
    aliases: ['dudh'],
    barcode: null,
    unit: 'litre',
    price: 200,
    stockQuantity: 30,
    lowStockThreshold: 2,
    isActive: true,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'p3',
    shop_id: 's1',
    name: 'Ata',
    aliases: ['atta'],
    barcode: null,
    unit: 'kg',
    price: 40,
    stockQuantity: 50,
    lowStockThreshold: 10,
    isActive: true,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'p4',
    shop_id: 's1',
    name: 'Makki ka ata',
    aliases: ['makki'],
    barcode: null,
    unit: 'kg',
    price: 90,
    stockQuantity: 20,
    lowStockThreshold: 5,
    isActive: true,
    createdAt: '',
    updatedAt: '',
  },
];

describe('voice workflow & safety', () => {
  beforeEach(async () => {
    await clearPendingCartItems();
  });

  it('matches a single item and prepares it for the cart', () => {
    const parsed = makeParsedItem({ product: 'cheeni', qty: 2, unit: 'kg', confidence: 0.98, needs_review: false });
    const match = matchParsedItemToProduct(parsed, mockCatalogue);
    expect(match.status).toBe('exact');
    expect(match.product?.name).toBe('Cheeni');
    expect(match.matchedQuantity).toBe(2);
  });

  it('detects ambiguity (two oils) and asks a question instead of picking one', () => {
    const mockWithAmbiguous: ProductRecord[] = [
      { ...mockCatalogue[0], id: 'c1', name: 'Dalda Cooking Oil', aliases: ['oil'] },
      { ...mockCatalogue[0], id: 'c2', name: 'Mezan Cooking Oil', aliases: ['oil'] },
    ];
    const parsedAmbiguous = makeParsedItem({ product: 'oil', qty: 1, unit: 'L', confidence: 0.9, needs_review: false });
    const match = matchParsedItemToProduct(parsedAmbiguous, mockWithAmbiguous);
    expect(match.status).toBe('ambiguous');
    expect(match.candidateProducts).toHaveLength(2);
    expect(match.product).toBeNull();
    expect(match.clarificationMessage).toBeTruthy();
  });

  it('converts units (750 g -> 0.75 kg)', () => {
    const parsedGrams = makeParsedItem({ product: 'cheeni', qty: 750, unit: 'g', confidence: 0.95, needs_review: false });
    const match = matchParsedItemToProduct(parsedGrams, mockCatalogue);
    expect(match.status).toBe('exact');
    expect(match.matchedQuantity).toBe(0.75);
  });

  it('refuses an incompatible unit (cheeni in litres)', () => {
    const parsedIncompatible = makeParsedItem({ product: 'cheeni', qty: 2, unit: 'L', confidence: 0.9, needs_review: false });
    const match = matchParsedItemToProduct(parsedIncompatible, mockCatalogue);
    expect(match.status).toBe('incompatible_unit');
    expect(match.clarificationMessage).toBeTruthy();
  });

  it('populates the cart without finalizing a bill, and consumption is single-use', async () => {
    const pendingItems: PendingCartItem[] = [
      { product: mockCatalogue[0], quantity: 2, unitPrice: 150 },
      { product: mockCatalogue[1], quantity: 1, unitPrice: 200 },
    ];
    await setPendingCartItems(pendingItems);
    const consumed = await consumePendingCartItems();
    expect(consumed).toHaveLength(2);
    expect(consumed[0].product.name).toBe('Cheeni');
    expect(consumed[1].product.name).toBe('Doodh');

    // Duplicate transcript / repeat event: nothing left to consume.
    const secondConsumed = await consumePendingCartItems();
    expect(secondConsumed).toHaveLength(0);
  });

  it('leaves the cart empty after cancellation', async () => {
    const pendingItems: PendingCartItem[] = [
      { product: mockCatalogue[0], quantity: 2, unitPrice: 150 },
      { product: mockCatalogue[1], quantity: 1, unitPrice: 200 },
    ];
    await setPendingCartItems(pendingItems);
    await clearPendingCartItems();
    const cancelledConsumed = await consumePendingCartItems();
    expect(cancelledConsumed).toHaveLength(0);
  });
});
