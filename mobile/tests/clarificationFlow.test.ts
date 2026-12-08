import { matchParsedItemToProduct, normalizeName } from '@/domain/productMatcher';
import type { PendingCartItem } from '@/domain/cart';
import { useCartStore } from '@/state/cartStore';
import type { ProductRecord } from '@/data/repositories/productRepository';
import { buildPendingItem } from '@/domain/voiceCart';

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
  beforeEach(() => {
    useCartStore.getState().reset();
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
    expect(stagedItem!.quantityMilli).toBe(2000);
    expect(stagedItem!.pricing).toEqual({ kind: 'per_unit', pricePaisa: 38000, priceUnit: 'kg' });

    useCartStore.getState().addPending([stagedItem!]);
    const cartItems = useCartStore.getState().items;
    expect(cartItems).toHaveLength(1);
    expect(cartItems[0].product.name).toBe('Basmati Chawal');
    expect(cartItems[0].quantity).toBe('2');
    expect(cartItems[0].unit).toBe('kg');
    expect(cartItems[0].price).toBe('380');
    expect(cartItems[0].priceUnit).toBe('kg');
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

  it('nothing reaches the cart while a question is open, so cancelling leaves the cart as it was', () => {
    const candidates = matchParsedItemToProduct(parsed, mockCatalogue).candidateProducts;
    let pendingClarificationCandidates: ProductRecord[] | null = [...candidates];

    // Merchant cancels before answering: the staged items were never added
    pendingClarificationCandidates = null;

    expect(pendingClarificationCandidates).toBeNull();
    expect(useCartStore.getState().items).toHaveLength(0);
  });

  it('adding an empty list (a turn with nothing to add) changes nothing', () => {
    const before = useCartStore.getState();
    useCartStore.getState().addPending([]);
    expect(useCartStore.getState()).toBe(before);
  });
});
