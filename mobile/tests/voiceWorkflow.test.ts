import { matchParsedItemToProduct } from '@/domain/productMatcher';
import type { PendingCartItem } from '@/domain/cart';
import { useCartStore } from '@/state/cartStore';
import type { ProductRecord } from '@/data/repositories/productRepository';

import { makeParsedItem } from './helpers/fixtures';

const mockCatalogue: ProductRecord[] = [
  {
    id: 'p1',
    shop_id: 's1',
    name: 'Cheeni',
    aliases: ['chini', 'khand'],
    barcode: null,
    unit: 'kg',
    pricePaisa: 15000,
    stockMilli: 25000,
    lowStockMilli: 5000,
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
    pricePaisa: 20000,
    stockMilli: 30000,
    lowStockMilli: 2000,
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
    pricePaisa: 4000,
    stockMilli: 50000,
    lowStockMilli: 10000,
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
    pricePaisa: 9000,
    stockMilli: 20000,
    lowStockMilli: 5000,
    isActive: true,
    createdAt: '',
    updatedAt: '',
  },
];

describe('voice workflow & safety', () => {
  beforeEach(() => {
    useCartStore.getState().reset();
  });

  it('matches a single item and prepares it for the cart', () => {
    const parsed = makeParsedItem({ product: 'cheeni', qty: 2, unit: 'kg', confidence: 0.98, needs_review: false });
    const match = matchParsedItemToProduct(parsed, mockCatalogue);
    expect(match.status).toBe('exact');
    expect(match.product?.name).toBe('Cheeni');
    expect(match.quantityMilli).toBe(2000);
    expect(match.unit).toBe('kg');
    // no price said: the catalogue price (Rs 150 per kg) is used
    expect(match.priceSource).toBe('catalogue');
    expect(match.pricing).toEqual({ kind: 'per_unit', pricePaisa: 15000, priceUnit: 'kg' });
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

  it('keeps the spoken unit (750 g stays 750 gram, nothing is converted or rounded)', () => {
    const parsedGrams = makeParsedItem({ product: 'cheeni', qty: 750, unit: 'g', confidence: 0.95, needs_review: false });
    const match = matchParsedItemToProduct(parsedGrams, mockCatalogue);
    expect(match.status).toBe('exact');
    expect(match.unit).toBe('gram');
    expect(match.quantityMilli).toBe(750);
  });

  it('refuses an incompatible unit (cheeni in litres)', () => {
    const parsedIncompatible = makeParsedItem({ product: 'cheeni', qty: 2, unit: 'L', confidence: 0.9, needs_review: false });
    const match = matchParsedItemToProduct(parsedIncompatible, mockCatalogue);
    expect(match.status).toBe('incompatible_unit');
    expect(match.clarificationMessage).toBeTruthy();
  });

  it('puts voice items straight into the cart store without saving a bill (B21)', () => {
    const pendingItems: PendingCartItem[] = [
      { product: mockCatalogue[0], quantityMilli: 2000, unit: 'kg', pricing: { kind: 'per_unit', pricePaisa: 15000, priceUnit: 'kg' } },
      { product: mockCatalogue[1], quantityMilli: 1000, unit: 'litre', pricing: { kind: 'per_unit', pricePaisa: 20000, priceUnit: 'litre' } },
    ];
    useCartStore.getState().addPending(pendingItems);

    const items = useCartStore.getState().items;
    expect(items.map((i) => i.product.name)).toEqual(['Cheeni', 'Doodh']);
    expect(items.map((i) => i.quantity)).toEqual(['2', '1']);
  });

  it('the same item said twice becomes one line with both quantities', () => {
    const cheeni: PendingCartItem = {
      product: mockCatalogue[0],
      quantityMilli: 2000,
      unit: 'kg',
      pricing: { kind: 'per_unit', pricePaisa: 15000, priceUnit: 'kg' },
    };
    useCartStore.getState().addPending([cheeni]);
    useCartStore.getState().addPending([cheeni]);

    const items = useCartStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0].quantity).toBe('4');
  });
});
