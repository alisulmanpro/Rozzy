import { prepareDirectVoiceBill } from '@/domain/voice/directBilling';
import type { ParsedItem } from '@/domain/nlu';

function item(overrides: Partial<ParsedItem> = {}): ParsedItem {
  return {
    product: 'ghee',
    surface: 'ghee',
    qty: 2,
    unit: 'kg',
    price: 540,
    price_type: 'per_unit',
    price_per: 'kg',
    confidence: 1,
    needs_review: false,
    qty_base: null,
    unit_price: null,
    line_total: null,
    ...overrides,
  };
}

describe('Direct voice billing', () => {
  test('creates Rs 1260 bill without catalogue products', () => {
    const result = prepareDirectVoiceBill([
      item(),
      item({
        product: 'namak',
        surface: 'namak',
        qty: 3,
        price: 60,
      }),
    ]);

    expect(result.ok).toBe(true);

    if (result.ok) {
      expect(result.totalPaisa).toBe(126000);
      expect(result.items).toHaveLength(2);
      expect(result.items[0].productId).toBeNull();
      expect(result.items[1].productId).toBeNull();
    }
  });

  test('supports fractional quantities', () => {
    const result = prepareDirectVoiceBill([
      item({ qty: 1.5, price: 200 }),
    ]);

    expect(result.ok && result.totalPaisa).toBe(30000);
  });

  test('supports pao at a kilogram rate', () => {
    const result = prepareDirectVoiceBill([
      item({ qty: 2, unit: 'pao', price: 200 }),
    ]);

    expect(result.ok && result.totalPaisa).toBe(10000);
  });

  test('supports pieces at a dozen rate', () => {
    const result = prepareDirectVoiceBill([
      item({
        qty: 6,
        unit: 'piece',
        price: 240,
        price_per: 'dozen',
      }),
    ]);

    expect(result.ok && result.totalPaisa).toBe(12000);
  });

  test('supports an explicitly spoken line total', () => {
    const result = prepareDirectVoiceBill([
      item({ price: 300, price_type: 'total' }),
    ]);

    expect(result.ok && result.totalPaisa).toBe(30000);
  });

  test('rejects incompatible units', () => {
    expect(
      prepareDirectVoiceBill([
        item({ price_per: 'L' }),
      ]).ok,
    ).toBe(false);
  });

  test('rejects missing price', () => {
    expect(
      prepareDirectVoiceBill([
        item({ price: null }),
      ]).ok,
    ).toBe(false);
  });

  test('rejects low confidence', () => {
    expect(
      prepareDirectVoiceBill([
        item({ confidence: 0.5 }),
      ]).ok,
    ).toBe(false);
  });

  test('rejects unsupported regional units', () => {
    expect(
      prepareDirectVoiceBill([
        item({ unit: 'seer' }),
      ]).ok,
    ).toBe(false);
  });

  test('rejects items requiring review', () => {
    expect(
      prepareDirectVoiceBill([
        item({ needs_review: true }),
      ]).ok,
    ).toBe(false);
  });

  test('rejects empty orders', () => {
    expect(prepareDirectVoiceBill([]).ok).toBe(false);
  });
});
