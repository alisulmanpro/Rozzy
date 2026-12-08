/**
 * Spoken price, spoken unit and the cart: what the shopkeeper SAYS is what gets billed.
 */
import { computeLine } from '@/domain/billing';
import { formatPaisa } from '@/domain/money';
import {
  addPendingToCart,
  addProductToCart,
  cartCreateBillItem,
  cartItemFromPending,
  cartLineInput,
  newCartItem,
  parseMoneyText,
  previewCart,
  releaseFixedTotal,
} from '@/features/billing/cart';
import { matchParsedItemToProduct } from '@/shared/utils/productMatcher';
import { buildPendingItem, describePendingItem } from '@/shared/utils/voiceCart';

import { makeParsedItem, makeProduct } from './helpers/fixtures';

const ata = makeProduct({ id: 'ata', name: 'Ata', unit: 'kg', pricePaisa: 4000 });
const anday = makeProduct({ id: 'anday', name: 'Anday', unit: 'dozen', pricePaisa: 36000, aliases: ['egg'] });
const doodh = makeProduct({ id: 'doodh', name: 'Doodh', unit: 'litre', pricePaisa: 20000 });
const catalogue = [ata, anday, doodh];

function say(fields: Partial<Parameters<typeof makeParsedItem>[0]> & { product: string }) {
  return makeParsedItem({
    qty: 1,
    unit: null,
    confidence: 0.95,
    needs_review: false,
    ...fields,
  });
}

function lineTotalOf(match: ReturnType<typeof matchParsedItemToProduct>): number {
  if (match.status !== 'exact' || !match.unit || !match.pricing) {
    throw new Error(`not an exact match: ${match.status}`);
  }
  return computeLine({
    quantityMilli: match.quantityMilli,
    unit: match.unit,
    pricing: match.pricing,
  }).lineTotalPaisa;
}

describe('matcher: spoken price beats the catalogue price', () => {
  it('"3 kilo atta 100 rupee kilo k hisab se" -> Rs 300.00 (catalogue says Rs 40)', () => {
    const match = matchParsedItemToProduct(
      say({ product: 'ata', qty: 3, unit: 'kg', price: 100, price_type: 'per_unit', price_per: 'kg' }),
      [ata],
    );

    expect(match.status).toBe('exact');
    expect(match.priceSource).toBe('spoken');
    expect(match.quantityMilli).toBe(3000);
    expect(match.unit).toBe('kg');
    expect(formatPaisa(lineTotalOf(match))).toBe('Rs. 300.00');
  });

  it('"2 anday 120 rupe dargen k hisab se" -> Rs 20.00 and the unit stays piece', () => {
    const match = matchParsedItemToProduct(
      say({ product: 'anday', qty: 2, unit: 'piece', price: 120, price_type: 'per_unit', price_per: 'dozen' }),
      [anday],
    );

    expect(match.status).toBe('exact');
    expect(match.unit).toBe('piece');
    expect(match.quantityMilli).toBe(2000);
    expect(match.pricing).toEqual({ kind: 'per_unit', pricePaisa: 12000, priceUnit: 'dozen' });
    expect(formatPaisa(lineTotalOf(match))).toBe('Rs. 20.00');
  });

  it('a per_unit price with no "per" word is per the unit that was said', () => {
    const match = matchParsedItemToProduct(
      say({ product: 'ata', qty: 2, unit: 'kg', price: 90, price_type: 'per_unit', price_per: null }),
      [ata],
    );

    expect(match.pricing).toEqual({ kind: 'per_unit', pricePaisa: 9000, priceUnit: 'kg' });
    expect(formatPaisa(lineTotalOf(match))).toBe('Rs. 180.00');
  });

  it('a spoken price with decimals stays exact (Rs 99.50 per kg x 3 = Rs 298.50)', () => {
    const match = matchParsedItemToProduct(
      say({ product: 'ata', qty: 3, unit: 'kg', price: 99.5, price_type: 'per_unit', price_per: 'kg' }),
      [ata],
    );

    expect(formatPaisa(lineTotalOf(match))).toBe('Rs. 298.50');
  });

  it('price in kg, quantity in gram: 250 gram at Rs 200/kg = Rs 50.00', () => {
    const match = matchParsedItemToProduct(
      say({ product: 'ata', qty: 250, unit: 'g', price: 200, price_type: 'per_unit', price_per: 'kg' }),
      [ata],
    );

    expect(match.unit).toBe('gram');
    expect(match.quantityMilli).toBe(250);
    expect(formatPaisa(lineTotalOf(match))).toBe('Rs. 50.00');
  });

  it('price type "total" bills exactly that total ("3 kilo atta 100 rupay ka")', () => {
    const match = matchParsedItemToProduct(
      say({ product: 'ata', qty: 3, unit: 'kg', price: 100, price_type: 'total', price_per: null }),
      [ata],
    );

    expect(match.pricing).toEqual({ kind: 'total', totalPaisa: 10000 });
    expect(formatPaisa(lineTotalOf(match))).toBe('Rs. 100.00');
  });

  it('a total that does not divide evenly is still billed exactly (7 anday for Rs 100)', () => {
    const match = matchParsedItemToProduct(
      say({ product: 'anday', qty: 7, unit: 'piece', price: 100, price_type: 'total' }),
      [anday],
    );

    expect(lineTotalOf(match)).toBe(10000);
  });

  it('uses the catalogue price only when no price was said', () => {
    const match = matchParsedItemToProduct(say({ product: 'ata', qty: 2, unit: 'kg' }), [ata]);

    expect(match.priceSource).toBe('catalogue');
    expect(match.pricing).toEqual({ kind: 'per_unit', pricePaisa: 4000, priceUnit: 'kg' });
    expect(formatPaisa(lineTotalOf(match))).toBe('Rs. 80.00');
  });

  it('catalogue price in dozen, quantity said in pieces: 2 anday = Rs 60.00 (not 60.01)', () => {
    const match = matchParsedItemToProduct(say({ product: 'anday', qty: 2, unit: 'piece' }), [anday]);

    expect(match.priceSource).toBe('catalogue');
    expect(match.unit).toBe('piece');
    expect(formatPaisa(lineTotalOf(match))).toBe('Rs. 60.00');
  });

  it('no unit said: the product unit is used', () => {
    const match = matchParsedItemToProduct(say({ product: 'doodh', qty: 1.5 }), [doodh]);

    expect(match.unit).toBe('litre');
    expect(match.quantityMilli).toBe(1500);
    expect(formatPaisa(lineTotalOf(match))).toBe('Rs. 300.00');
  });
});

describe('matcher: things it must refuse', () => {
  it.each([0, -50])('refuses a spoken price of %p (invalid_price)', (price) => {
    const match = matchParsedItemToProduct(
      say({ product: 'ata', qty: 1, unit: 'kg', price, price_type: 'per_unit' }),
      [ata],
    );

    expect(match.status).toBe('invalid_price');
    expect(match.pricing).toBeNull();
    expect(match.clarificationMessage).toBeTruthy();
  });

  it('refuses a price per litre for a quantity in kg', () => {
    const match = matchParsedItemToProduct(
      say({ product: 'ata', qty: 2, unit: 'kg', price: 100, price_type: 'per_unit', price_per: 'L' }),
      [ata],
    );

    expect(match.status).toBe('incompatible_unit');
  });

  it('refuses a price per mann (unit the app cannot bill)', () => {
    const match = matchParsedItemToProduct(
      say({ product: 'ata', qty: 2, unit: 'kg', price: 100, price_type: 'per_unit', price_per: 'mann' }),
      [ata],
    );

    expect(match.status).toBe('incompatible_unit');
    expect(match.clarificationMessage).toContain('kilo ya gram mein batayein');
  });

  it('refuses litre for a kg product', () => {
    const match = matchParsedItemToProduct(say({ product: 'ata', qty: 1, unit: 'L' }), [ata]);

    expect(match.status).toBe('incompatible_unit');
  });

  it('refuses a quantity that is not a whole milli-unit (0.0004 kg)', () => {
    const match = matchParsedItemToProduct(say({ product: 'ata', qty: 0.0004, unit: 'kg' }), [ata]);

    expect(match.status).toBe('incompatible_unit');
  });

  it.each([0, -1])('refuses quantity %p', (qty) => {
    const match = matchParsedItemToProduct(say({ product: 'ata', qty, unit: 'kg' }), [ata]);

    expect(match.status).not.toBe('exact');
  });

  it('every non-exact result carries no quantity, unit or price', () => {
    const results = [
      matchParsedItemToProduct(say({ product: 'zzz' }), catalogue),
      matchParsedItemToProduct(say({ product: 'ata', unit: 'L' }), [ata]),
      matchParsedItemToProduct(say({ product: 'ata', price: 0, price_type: 'per_unit' }), [ata]),
    ];

    for (const result of results) {
      expect(result.status).not.toBe('exact');
      expect(result.quantityMilli).toBe(0);
      expect(result.unit).toBeNull();
      expect(result.pricing).toBeNull();
      expect(result.priceSource).toBeNull();
    }
  });
});

describe('voiceCart: pick after a clarification question', () => {
  it('keeps the spoken quantity, unit and price for the product that was picked', () => {
    const spoken = say({
      product: 'ata',
      qty: 2,
      unit: 'piece',
      price: 120,
      price_type: 'per_unit',
      price_per: 'dozen',
    });

    const pending = buildPendingItem(anday, spoken);

    expect(pending).not.toBeNull();
    expect(pending?.unit).toBe('piece');
    expect(pending?.quantityMilli).toBe(2000);
    expect(pending?.pricing).toEqual({ kind: 'per_unit', pricePaisa: 12000, priceUnit: 'dozen' });
    expect(describePendingItem(pending!)).toBe('2 piece Anday');
  });

  it('returns null when there is no spoken sentence or it cannot be priced', () => {
    expect(buildPendingItem(ata, null)).toBeNull();
    expect(buildPendingItem(ata, say({ product: 'ata', unit: 'L' }))).toBeNull();
    expect(buildPendingItem(ata, say({ product: 'ata', price: 0, price_type: 'per_unit' }))).toBeNull();
  });

  it('describes decimals without extra zeros', () => {
    const pending = buildPendingItem(ata, say({ product: 'ata', qty: 1.5, unit: 'kg' }));

    expect(describePendingItem(pending!)).toBe('1.5 kg Ata');
  });
});

describe('cart', () => {
  let counter = 0;
  const nextKey = () => `key-${(counter += 1)}`;

  beforeEach(() => {
    counter = 0;
  });

  it('a new line is 1 unit at the catalogue price', () => {
    const item = newCartItem('a', ata);

    expect(item).toMatchObject({ quantity: '1', unit: 'kg', price: '40', priceUnit: 'kg', fixedTotalPaisa: null });
    expect(previewCart([item], 0, null).totals.totalPaisa).toBe(4000);
  });

  it('a spoken per-unit price becomes the line rate and the spoken unit stays', () => {
    const item = cartItemFromPending('a', {
      product: anday,
      quantityMilli: 2000,
      unit: 'piece',
      pricing: { kind: 'per_unit', pricePaisa: 12000, priceUnit: 'dozen' },
    });

    expect(item).toMatchObject({ quantity: '2', unit: 'piece', price: '120', priceUnit: 'dozen', fixedTotalPaisa: null });
    expect(previewCart([item], 0, null).totals.totalPaisa).toBe(2000);
  });

  it('a spoken total is kept exactly, and shows a rate for information', () => {
    const item = cartItemFromPending('a', {
      product: anday,
      quantityMilli: 7000,
      unit: 'piece',
      pricing: { kind: 'total', totalPaisa: 10000 },
    });

    expect(item.fixedTotalPaisa).toBe(10000);
    expect(previewCart([item], 0, null).totals.totalPaisa).toBe(10000);
    expect(cartCreateBillItem(item)).toMatchObject({ productId: 'anday', quantity: '7', unit: 'piece', lineTotal: '100' });
  });

  it('editing the quantity or rate releases the spoken total', () => {
    const fixed = cartItemFromPending('a', {
      product: ata,
      quantityMilli: 3000,
      unit: 'kg',
      pricing: { kind: 'total', totalPaisa: 10000 },
    });

    const released = releaseFixedTotal({ ...fixed, quantity: '4' });

    expect(released.fixedTotalPaisa).toBeNull();
    // 4 kg x the shown rate (Rs 33.33/kg) - the shopkeeper sees and can change this rate
    expect(cartCreateBillItem(released)).toMatchObject({ unitPrice: fixed.price, priceUnit: 'kg' });
    expect(releaseFixedTotal(released)).toBe(released);
  });

  describe('voice lines', () => {
    const perUnit = (qtyMilli: number, rate = 12000) => ({
      product: anday,
      quantityMilli: qtyMilli,
      unit: 'piece' as const,
      pricing: { kind: 'per_unit' as const, pricePaisa: rate, priceUnit: 'dozen' as const },
    });

    it('same product, unit and rate become one line (2 + 3 piece = 5 piece)', () => {
      const cart = addPendingToCart([], [perUnit(2000), perUnit(3000)], nextKey);

      expect(cart).toHaveLength(1);
      expect(cart[0].quantity).toBe('5');
      expect(previewCart(cart, 0, null).totals.totalPaisa).toBe(5000);
    });

    it('a different rate stays on its own line', () => {
      const cart = addPendingToCart([], [perUnit(2000, 12000), perUnit(2000, 24000)], nextKey);

      expect(cart).toHaveLength(2);
      expect(previewCart(cart, 0, null).totals.totalPaisa).toBe(2000 + 4000);
    });

    it('a different unit stays on its own line (kg vs gram)', () => {
      const cart = addPendingToCart(
        [],
        [
          { product: ata, quantityMilli: 1000, unit: 'kg', pricing: { kind: 'per_unit', pricePaisa: 4000, priceUnit: 'kg' } },
          { product: ata, quantityMilli: 500, unit: 'gram', pricing: { kind: 'per_unit', pricePaisa: 4000, priceUnit: 'kg' } },
        ],
        nextKey,
      );

      expect(cart).toHaveLength(2);
      expect(previewCart(cart, 0, null).totals.totalPaisa).toBe(4000 + 2000);
    });

    it('a spoken total is never merged into another line', () => {
      const total = { product: ata, quantityMilli: 3000, unit: 'kg' as const, pricing: { kind: 'total' as const, totalPaisa: 10000 } };
      const cart = addPendingToCart([], [total, total], nextKey);

      expect(cart).toHaveLength(2);
      expect(previewCart(cart, 0, null).totals.totalPaisa).toBe(20000);
    });

    it('adding 0.1 kg ten times is exactly 1 kg (no float drift in the text)', () => {
      const tenth = { product: ata, quantityMilli: 100, unit: 'kg' as const, pricing: { kind: 'per_unit' as const, pricePaisa: 4000, priceUnit: 'kg' as const } };
      const cart = addPendingToCart([], Array.from({ length: 10 }, () => tenth), nextKey);

      expect(cart).toHaveLength(1);
      expect(cart[0].quantity).toBe('1');
    });
  });

  describe('"+" on a product', () => {
    it('adds one more of the same unit', () => {
      let cart = addProductToCart([], ata, nextKey);
      cart = addProductToCart(cart, ata, nextKey);
      cart = addProductToCart(cart, ata, nextKey);

      expect(cart).toHaveLength(1);
      expect(cart[0].quantity).toBe('3');
    });

    it('adds one piece to a piece line (a dozen is 12 pieces, not 1)', () => {
      const pieceLine = cartItemFromPending('p', perUnitPiece());
      const cart = addProductToCart([pieceLine], anday, nextKey);

      expect(cart).toHaveLength(1);
      expect(cart[0].quantity).toBe('3');
      expect(cart[0].unit).toBe('piece');
    });

    it('does not touch a line with a spoken total, it starts a new line', () => {
      const fixed = cartItemFromPending('f', {
        product: ata,
        quantityMilli: 3000,
        unit: 'kg',
        pricing: { kind: 'total', totalPaisa: 10000 },
      });
      const cart = addProductToCart([fixed], ata, nextKey);

      expect(cart).toHaveLength(2);
      expect(cart[0].quantity).toBe('3');
    });

    it('starts a new line when the old quantity text is unreadable', () => {
      const broken = { ...newCartItem('b', ata), quantity: '1.' + 'x' };
      const cart = addProductToCart([broken], ata, nextKey);

      expect(cart).toHaveLength(2);
    });
  });

  describe('typing', () => {
    it.each([
      ['', 0],
      ['  ', 0],
      ['0', 0],
      ['20', 2000],
      ['20.5', 2050],
      ['.5', 50],
      ['1,000', null],
      ['abc', null],
      ['-5', null],
    ])('discount/received text %p -> %p paisa', (text, expected) => {
      expect(parseMoneyText(text)).toBe(expected);
    });

    it('a half-typed or wrong line is invalid, counts as zero and is reported', () => {
      const good = newCartItem('g', ata);
      const halfTyped = { ...newCartItem('h', ata), quantity: '2.' };
      const wrong = { ...newCartItem('w', ata), quantity: 'abc' };
      const badRate = { ...newCartItem('r', ata), price: '' };

      expect(cartLineInput(wrong)).toBeNull();
      expect(cartLineInput(badRate)).toBeNull();
      // "2." is a number that is still being typed: 2 kg
      expect(cartLineInput(halfTyped)?.quantityMilli).toBe(2000);

      const preview = previewCart([good, wrong, badRate, halfTyped], 0, null);

      expect(preview.invalidLineCount).toBe(2);
      expect(preview.lineTotals).toEqual([4000, null, null, 8000]);
      expect(preview.totals.totalPaisa).toBe(12000);
    });

    it('a kg line cannot be given a litre rate (shows as invalid, not a wrong total)', () => {
      const item = { ...newCartItem('x', ata), priceUnit: 'litre' as const };

      expect(cartLineInput(item)).toBeNull();
    });
  });

  describe('previewCart = total of lines minus discount', () => {
    it('reports discount and payment problems', () => {
      const cart = [newCartItem('a', ata)]; // Rs 40

      const tooMuchDiscount = previewCart(cart, 5000, null);
      expect(tooMuchDiscount.totals.issues).toContain('discount_exceeds_subtotal');

      const tooMuchPaid = previewCart(cart, 0, 4001);
      expect(tooMuchPaid.totals.issues).toContain('paid_exceeds_total');

      const fine = previewCart(cart, 1000, 1000);
      expect(fine.totals.issues).toEqual([]);
      expect(fine.totals.totalPaisa).toBe(3000);
      expect(fine.totals.outstandingPaisa).toBe(2000);
    });
  });
});

function perUnitPiece() {
  return {
    product: anday,
    quantityMilli: 2000,
    unit: 'piece' as const,
    pricing: { kind: 'per_unit' as const, pricePaisa: 12000, priceUnit: 'dozen' as const },
  };
}
