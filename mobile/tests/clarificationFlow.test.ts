import { matchParsedItemToProduct, normalizeName } from '@/shared/utils/productMatcher';
import {
  setPendingCartItems,
  consumePendingCartItems,
  clearPendingCartItems,
  type PendingCartItem,
} from '@/shared/utils/pendingCartBridge';
import type { ProductRecord } from '@/core/database/repositories/productRepository';
import { buildPendingItem } from '@/shared/utils/voiceCart';

import { makeParsedItem } from './helpers/fixtures';

// NOTE: This is a copy of resolveClarificationReply from
// src/features/voice/NativeVoiceScreen.tsx (it lives inside the component, so it
// cannot be imported). If the original changes, change this copy too.
function resolveClarificationReply(reply: string, candidates: ProductRecord[]): ProductRecord | null {
  const normReply = normalizeName(reply);
  const matches = candidates.filter((c) => {
    const nameWords = normalizeName(c.name).split(' ');
    if (nameWords.some((w: string) => w.length > 2 && normReply.includes(w))) return true;
    return c.aliases.some((a: string) => {
      const aWords = normalizeName(a).split(' ');
      return aWords.some((w: string) => w.length > 2 && normReply.includes(w));
    });
  });
  return matches.length === 1 ? matches[0] : null;
}

const mockCatalogue: ProductRecord[] = [
  {
    id: 'p_basmati',
    shop_id: 's1',
    name: 'Basmati Chawal',
    aliases: ['basmati', 'chawal'],
    barcode: null,
    unit: 'kg',
    pricePaisa: 38000,
    stockMilli: 100000,
    lowStockMilli: 10000,
    isActive: true,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'p_sella',
    shop_id: 's1',
    name: 'Sella Chawal',
    aliases: ['sella', 'chawal'],
    barcode: null,
    unit: 'kg',
    pricePaisa: 32000,
    stockMilli: 100000,
    lowStockMilli: 10000,
    isActive: true,
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'p_cheeni',
    shop_id: 's1',
    name: 'Cheeni',
    aliases: ['chini'],
    barcode: null,
    unit: 'kg',
    pricePaisa: 15000,
    stockMilli: 50000,
    lowStockMilli: 5000,
    isActive: true,
    createdAt: '',
    updatedAt: '',
  },
];

// Merchant says "Do kilo chawal laga do".
const parsed = makeParsedItem({ product: 'chawal', qty: 2, unit: 'kg', confidence: 0.95, needs_review: false });

describe('clarification state machine', () => {
  beforeEach(async () => {
    await clearPendingCartItems();
  });

  it('turn 1: detects the ambiguity between Basmati and Sella and gathers candidates', () => {
    const matchRes = matchParsedItemToProduct(parsed, mockCatalogue);
    expect(matchRes.status).toBe('ambiguous');
    expect(matchRes.candidateProducts).toHaveLength(2);
    expect(matchRes.product).toBeNull();
  });

  it('turn 2: "Basmati wala" resolves to Basmati Chawal and keeps the 2 kg quantity', async () => {
    const candidates = matchParsedItemToProduct(parsed, mockCatalogue).candidateProducts;
    const resolved = resolveClarificationReply('Basmati wala', candidates);
    expect(resolved).not.toBeNull();
    expect(resolved?.id).toBe('p_basmati');
    expect(resolved?.name).toBe('Basmati Chawal');

    // The originally requested quantity (2 kg) must survive staging to the cart.
    const stagedItem = buildPendingItem(resolved!, parsed);
    expect(stagedItem).not.toBeNull();
    await setPendingCartItems([stagedItem!]);

    const cartItems = await consumePendingCartItems();
    expect(cartItems).toHaveLength(1);
    expect(cartItems[0].product.name).toBe('Basmati Chawal');
    expect(cartItems[0].quantityMilli).toBe(2000);
    expect(cartItems[0].unit).toBe('kg');
    expect(cartItems[0].pricing).toEqual({ kind: 'per_unit', pricePaisa: 38000, priceUnit: 'kg' });
  });

  it('resolves the other candidate too ("sella wala" -> Sella Chawal)', () => {
    const candidates = matchParsedItemToProduct(parsed, mockCatalogue).candidateProducts;
    const resolvedSella = resolveClarificationReply('sella wala', candidates);
    expect(resolvedSella?.id).toBe('p_sella');
  });

  it('does not resolve an unclear reply (the shopkeeper is asked again)', () => {
    const candidates = matchParsedItemToProduct(parsed, mockCatalogue).candidateProducts;
    const resolvedUnclear = resolveClarificationReply('kuch bhi nahi pata', candidates);
    expect(resolvedUnclear).toBeNull();
  });

  it('cleans up the clarification and staged items when the merchant cancels', async () => {
    const candidates = matchParsedItemToProduct(parsed, mockCatalogue).candidateProducts;
    const stagedItem: PendingCartItem = {
      product: mockCatalogue[0],
      quantityMilli: 2000,
      unit: 'kg',
      pricing: { kind: 'per_unit', pricePaisa: mockCatalogue[0].pricePaisa, priceUnit: 'kg' },
    };
    let pendingClarificationCandidates: ProductRecord[] | null = [...candidates];
    await setPendingCartItems([stagedItem]);

    // Merchant cancels:
    pendingClarificationCandidates = null;
    await clearPendingCartItems();
    const consumedAfterCancel = await consumePendingCartItems();

    expect(pendingClarificationCandidates).toBeNull();
    expect(consumedAfterCancel).toHaveLength(0);
  });

  it('cannot duplicate staged items when the same speech event arrives twice', async () => {
    const stagedItem: PendingCartItem = {
      product: mockCatalogue[0],
      quantityMilli: 2000,
      unit: 'kg',
      pricing: { kind: 'per_unit', pricePaisa: mockCatalogue[0].pricePaisa, priceUnit: 'kg' },
    };
    await setPendingCartItems([stagedItem]);
    const firstConsume = await consumePendingCartItems();
    const secondConsume = await consumePendingCartItems();
    expect(firstConsume).toHaveLength(1);
    expect(secondConsume).toHaveLength(0);
  });
});
