import { matchParsedItemToProduct, normalizeName } from '@/shared/utils/productMatcher';
import type { ProductRecord } from '@/core/database/repositories/productRepository';

import { makeParsedItem } from './helpers/fixtures';

const mockCatalogue: ProductRecord[] = [
  {
    id: 'prod-1',
    shop_id: 'shop-1',
    name: 'Ata',
    aliases: ['aata', 'atta'],
    barcode: null,
    unit: 'kg',
    pricePaisa: 4000,
    stockMilli: 100000,
    lowStockMilli: 5000,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod-2',
    shop_id: 'shop-1',
    name: 'Basmati Chawal',
    aliases: ['basmati', 'chawal basmati'],
    barcode: null,
    unit: 'kg',
    pricePaisa: 32000,
    stockMilli: 50000,
    lowStockMilli: 5000,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod-3',
    shop_id: 'shop-1',
    name: 'Sella Chawal',
    aliases: ['sella', 'chawal sella'],
    barcode: null,
    unit: 'kg',
    pricePaisa: 26000,
    stockMilli: 40000,
    lowStockMilli: 5000,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'prod-4',
    shop_id: 'shop-1',
    name: 'Doodh',
    aliases: ['dudh'],
    barcode: null,
    unit: 'litre',
    pricePaisa: 20000,
    stockMilli: 20000,
    lowStockMilli: 2000,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

describe('normalizeName', () => {
  it('normalizes whitespace', () => {
    expect(normalizeName('  Ata  ')).toBe('ata');
  });

  it('normalizes punctuation', () => {
    expect(normalizeName('Daal-Masoor!')).toBe('daal masoor');
  });
});

describe('matchParsedItemToProduct', () => {
  it('matches exactly and keeps the spoken unit (500g Ata stays 500 gram)', () => {
    const item = makeParsedItem({ product: 'ata', qty: 500, unit: 'g', confidence: 0.95, needs_review: false });
    const res = matchParsedItemToProduct(item, mockCatalogue);
    expect(res.status).toBe('exact');
    expect(res.product?.id).toBe('prod-1');
    expect(res.unit).toBe('gram');
    expect(res.quantityMilli).toBe(500);
  });

  it('matches by alias (aata -> Ata)', () => {
    const item = makeParsedItem({ product: 'aata', qty: 2, unit: 'kg', confidence: 0.98, needs_review: false });
    const res = matchParsedItemToProduct(item, mockCatalogue);
    expect(res.status).toBe('exact');
    expect(res.product?.id).toBe('prod-1');
    expect(res.quantityMilli).toBe(2000);
    expect(res.unit).toBe('kg');
  });

  it("is ambiguous when 'chawal' matches both Basmati and Sella, and never picks silently", () => {
    const item = makeParsedItem({ product: 'chawal', qty: 1, unit: 'kg', confidence: 0.9, needs_review: false });
    const res = matchParsedItemToProduct(item, mockCatalogue);
    expect(res.status).toBe('ambiguous');
    expect(res.candidateProducts).toHaveLength(2);
    expect(res.product).toBeNull();
    expect(res.clarificationMessage).toBeTruthy();
  });

  it('rejects an incompatible unit (Doodh is litre, requested piece)', () => {
    const item = makeParsedItem({ product: 'doodh', qty: 2, unit: 'piece', confidence: 0.9, needs_review: false });
    const res = matchParsedItemToProduct(item, mockCatalogue);
    expect(res.status).toBe('incompatible_unit');
    expect(res.product?.id).toBe('prod-4');
    expect(res.clarificationMessage).toBeTruthy();
  });

  it('returns not_found for an unknown product', () => {
    const item = makeParsedItem({ product: 'unknown', qty: 1, unit: 'kg', confidence: 0.1, needs_review: true });
    const res = matchParsedItemToProduct(item, mockCatalogue);
    expect(res.status).toBe('not_found');
  });

  it('rejects unsupported regional units (mann)', () => {
    const item = makeParsedItem({ product: 'ata', qty: 1, unit: 'mann', confidence: 0.85, needs_review: true });
    const res = matchParsedItemToProduct(item, mockCatalogue);
    expect(res.status).toBe('incompatible_unit');
    expect(res.clarificationMessage).toContain('kilo ya gram mein batayein');
  });

  it.each(['seer', 'chhatank'] as const)('asks for kilo or gram when the shopkeeper says %s', (unit) => {
    const item = makeParsedItem({ product: 'ata', qty: 2, unit, confidence: 1, needs_review: false });
    const res = matchParsedItemToProduct(item, mockCatalogue);
    expect(res.status).toBe('incompatible_unit');
    expect(res.clarificationMessage).toContain(`${unit} har ilaqay mein alag hota hai`);
  });
});
