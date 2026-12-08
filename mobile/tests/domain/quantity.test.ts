import { MoneyError } from '@/domain/money';
import {
  MILLI_PER_UNIT,
  UNIT_FAMILY,
  areSameFamily,
  formatQuantity,
  parseQuantityMilli,
} from '@/domain/quantity';
import type { ProductUnit } from '@/domain/catalogue/products';

describe('parseQuantityMilli', () => {
  it.each<[string | number, ProductUnit, number]>([
    ['3', 'kg', 3000],
    ['0.5', 'kg', 500],
    ['2.5', 'kg', 2500],
    [750, 'gram', 750],
    ['1', 'pao', 250],
    ['2', 'pao', 500],
    ['1.5', 'litre', 1500],
    ['2', 'piece', 2000],
    ['0.5', 'dozen', 6000],
    ['0.25', 'dozen', 3000],
    ['0.3', 'dozen', 3600],
    ['2', 'dozen', 24000],
    ['3', 'packet', 3000],
    ['0.5', 'packet', 500],
    [0.1 + 0.2, 'kg', 300], // 0.30000000000000004 as a double
    [0.7, 'kg', 700],
    [1.1, 'litre', 1100],
  ])('%p %s -> %p milli', (input, unit, expected) => {
    expect(parseQuantityMilli(input, unit)).toBe(expected);
  });

  it('allows zero and negative only when asked (stock)', () => {
    expect(parseQuantityMilli('0', 'kg', { allowZero: true })).toBe(0);
    expect(parseQuantityMilli('-1.5', 'kg', { allowNegative: true })).toBe(-1500);
  });

  it.each<[string | number, ProductUnit]>([
    ['0', 'kg'],
    ['-1', 'kg'],
    ['abc', 'kg'],
    ['', 'kg'],
    ['0.0004', 'kg'], // 0.4 gram: not a whole milli-unit, never rounded silently
    ['0.25', 'gram'],
    ['0.0001', 'dozen'],
    ['1000000000000', 'kg'], // far too large
    [Number.NaN, 'kg'],
  ])('rejects %p %s', (input, unit) => {
    expect(() => parseQuantityMilli(input, unit)).toThrow(MoneyError);
  });
});

describe('formatQuantity', () => {
  it.each<[number, ProductUnit, string]>([
    [0, 'kg', '0'],
    [3000, 'kg', '3'],
    [500, 'kg', '0.5'],
    [1, 'kg', '0.001'],
    [999, 'kg', '0.999'],
    [-2500, 'kg', '-2.5'],
    [750, 'gram', '750'],
    [2000, 'piece', '2'],
    [12000, 'dozen', '1'],
    [2000, 'dozen', '0.167'], // 2 pieces shown as a dozen fraction, only for display
    [-1, 'dozen', '0'],
    [6000, 'dozen', '0.5'],
  ])('%p milli as %s -> %p', (milli, unit, expected) => {
    expect(formatQuantity(milli, unit)).toBe(expected);
  });

  it('round-trips parse -> format for typical shop quantities', () => {
    const cases: [string, ProductUnit][] = [
      ['3', 'kg'],
      ['0.5', 'kg'],
      ['2.25', 'kg'],
      ['750', 'gram'],
      ['2', 'pao'],
      ['1.5', 'litre'],
      ['12', 'piece'],
      ['0.5', 'dozen'],
      ['4', 'packet'],
    ];
    for (const [text, unit] of cases) {
      expect(formatQuantity(parseQuantityMilli(text, unit), unit)).toBe(text);
    }
  });
});

describe('stock arithmetic has no float junk', () => {
  it('subtracting 0.1 kg ten times from 1 kg gives exactly 0', () => {
    let stock = parseQuantityMilli('1', 'kg');
    for (let i = 0; i < 10; i += 1) {
      stock -= parseQuantityMilli('0.1', 'kg');
    }
    expect(stock).toBe(0);
    expect(formatQuantity(stock, 'kg')).toBe('0');
  });

  it('0.1 + 0.2 is exactly 0.3', () => {
    const sum = parseQuantityMilli('0.1', 'kg') + parseQuantityMilli('0.2', 'kg');
    expect(sum).toBe(parseQuantityMilli('0.3', 'kg'));
  });

  it('selling 2 pieces from 5 dozen leaves exactly 58 pieces', () => {
    const stock = parseQuantityMilli('5', 'dozen') - parseQuantityMilli('2', 'piece');
    expect(stock).toBe(58000);
    expect(stock % MILLI_PER_UNIT.piece).toBe(0);
  });
});

describe('unit families', () => {
  it('knows which units can be mixed', () => {
    expect(areSameFamily('kg', 'gram')).toBe(true);
    expect(areSameFamily('kg', 'pao')).toBe(true);
    expect(areSameFamily('dozen', 'piece')).toBe(true);
    expect(areSameFamily('kg', 'litre')).toBe(false);
    expect(areSameFamily('packet', 'piece')).toBe(false);
  });

  it('has an integer milli factor for every unit', () => {
    for (const unit of Object.keys(UNIT_FAMILY) as ProductUnit[]) {
      expect(Number.isInteger(MILLI_PER_UNIT[unit])).toBe(true);
      expect(MILLI_PER_UNIT[unit]).toBeGreaterThan(0);
    }
  });
});
