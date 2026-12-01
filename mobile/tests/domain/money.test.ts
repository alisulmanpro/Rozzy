import {
  MoneyError,
  formatPaisa,
  formatPaisaPlain,
  mulDivRound,
  paisaToInputText,
  rupeesToPaisa,
  sumPaisa,
} from '@/domain/money';

describe('rupeesToPaisa', () => {
  it.each<[string | number, number]>([
    ['0', 0],
    ['0.01', 1],
    ['1', 100],
    ['100', 10000],
    ['99.5', 9950],
    ['99.50', 9950],
    ['.5', 50],
    ['5.', 500],
    [' 12.3 ', 1230],
    ['1234567.89', 123456789],
    [33.33, 3333],
    [100, 10000],
    [0.1 + 0.2, 30], // 0.30000000000000004 as a double
    [1.005, 101], // 3 decimals: rounded half up, not 100 like Math.round(1.005 * 100)
    ['8.335', 834],
    ['8.334', 833],
    ['0.004', 0],
    ['0.005', 1],
    ['-0', 0],
  ])('%p -> %p paisa', (input, expected) => {
    expect(rupeesToPaisa(input)).toBe(expected);
  });

  it.each<[string | number]>([
    [''],
    ['.'],
    ['abc'],
    ['1e3'],
    ['1,000'],
    ['12.3.4'],
    ['-5'],
    [-5],
    [Number.NaN],
    [Number.POSITIVE_INFINITY],
    ['9999999999999999999'],
  ])('rejects %p', (input) => {
    expect(() => rupeesToPaisa(input)).toThrow(MoneyError);
  });
});

describe('formatPaisa (the one display rule)', () => {
  it.each<[number, string]>([
    [0, 'Rs. 0.00'],
    [5, 'Rs. 0.05'],
    [100, 'Rs. 1.00'],
    [30000, 'Rs. 300.00'],
    [2000, 'Rs. 20.00'],
    [6001, 'Rs. 60.01'],
    [123456789, 'Rs. 1,234,567.89'],
    [100000, 'Rs. 1,000.00'],
    [-1250, '-Rs. 12.50'],
  ])('%p -> %p', (paisa, expected) => {
    expect(formatPaisa(paisa)).toBe(expected);
  });

  it('never rounds to whole rupees', () => {
    expect(formatPaisa(2050)).toBe('Rs. 20.50');
    expect(formatPaisa(2050)).not.toBe('Rs. 21.00');
  });

  it('refuses fractional paisa', () => {
    expect(() => formatPaisa(10.5)).toThrow(MoneyError);
    expect(() => formatPaisaPlain(0.1)).toThrow(MoneyError);
  });
});

describe('paisaToInputText', () => {
  it.each<[number, string]>([
    [0, '0'],
    [5, '0.05'],
    [100, '1'],
    [1000, '10'],
    [10000, '100'],
    [15000, '150'],
    [15050, '150.5'],
    [123456, '1234.56'],
  ])('%p -> %p', (paisa, expected) => {
    expect(paisaToInputText(paisa)).toBe(expected);
  });

  it('round-trips with rupeesToPaisa', () => {
    for (const paisa of [0, 1, 9, 10, 99, 100, 101, 1050, 99999, 12345678]) {
      expect(rupeesToPaisa(paisaToInputText(paisa))).toBe(paisa);
    }
  });
});

describe('mulDivRound (one rounding, half up)', () => {
  it.each<[number, number, number, number]>([
    [2000, 12000, 12000, 2000],
    [3000, 10000, 1000, 30000],
    [1, 1, 2, 1], // 0.5 -> 1
    [1, 1, 3, 0], // 0.33 -> 0
    [2, 1, 3, 1], // 0.67 -> 1
    [5, 1, 2, 3], // 2.5 -> 3
    [-1, 1, 2, -1], // half away from zero
    [0, 12345, 7, 0],
    [9_000_000_000_000, 1_000_000, 1000, 9_000_000_000_000_000], // BigInt keeps this exact
  ])('%p x %p / %p = %p', (value, numerator, denominator, expected) => {
    expect(mulDivRound(value, numerator, denominator)).toBe(expected);
  });

  it('refuses fractions, zero denominators and overflow', () => {
    expect(() => mulDivRound(1.5, 2, 3)).toThrow(MoneyError);
    expect(() => mulDivRound(1, 2, 0)).toThrow(MoneyError);
    expect(() => mulDivRound(9_000_000_000_000, 10_000_000, 1000)).toThrow(MoneyError);
  });
});

describe('sumPaisa', () => {
  it('adds exactly', () => {
    expect(sumPaisa([])).toBe(0);
    expect(sumPaisa([1, 2, 3])).toBe(6);
    // 10 x Rs 0.10 is exactly Rs 1.00 (floats give 0.9999999999999999)
    expect(sumPaisa(Array(10).fill(10))).toBe(100);
  });

  it('refuses fractional paisa', () => {
    expect(() => sumPaisa([1, 0.5])).toThrow(MoneyError);
  });
});
