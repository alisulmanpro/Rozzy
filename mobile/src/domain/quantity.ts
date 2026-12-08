/**
 * Quantity rules (Task 2/20)
 *
 * Quantities and stock are stored as INTEGER "milli-units" of the family base unit:
 *   weight  -> milli-kg   (1 kg = 1000, 1 gram = 1, 1 pao = 250)
 *   volume  -> milli-litre (1 litre = 1000)
 *   count   -> milli-piece (1 piece = 1000, 1 dozen = 12000)
 *   packet  -> milli-packet (1 packet = 1000)
 *
 * So 0.1 + 0.2 is always exactly 0.3 (100 + 200 = 300), and 2 pieces is
 * always exactly 1/6 of a dozen without any 4-decimal rounding.
 */
import type { ProductUnit } from '@/domain/catalogue/products';

import { MoneyError, parseDecimal } from './money';

export type UnitFamily = 'weight' | 'volume' | 'count' | 'packet';

export const MILLI_PER_UNIT: Readonly<Record<ProductUnit, number>> = {
  kg: 1000,
  gram: 1,
  pao: 250,
  litre: 1000,
  piece: 1000,
  dozen: 12000,
  packet: 1000,
};

export const UNIT_FAMILY: Readonly<Record<ProductUnit, UnitFamily>> = {
  kg: 'weight',
  gram: 'weight',
  pao: 'weight',
  litre: 'volume',
  piece: 'count',
  dozen: 'count',
  packet: 'packet',
};

export const MAX_QUANTITY_MILLI = 1_000_000_000_000; // 1 billion base units, far above any real shop

export function isProductUnit(value: string): value is ProductUnit {
  return Object.prototype.hasOwnProperty.call(MILLI_PER_UNIT, value);
}

export function areSameFamily(a: ProductUnit, b: ProductUnit): boolean {
  return UNIT_FAMILY[a] === UNIT_FAMILY[b];
}

export type ParseQuantityOptions = {
  /** Stock can be negative (v2 allows selling below zero). Bill quantities cannot. */
  allowNegative?: boolean;
  allowZero?: boolean;
};

/**
 * "2.5" kg -> 2500, "750" gram -> 750, "2" piece -> 2000, "0.5" dozen -> 6000.
 * Never rounds silently: a value that is not a whole number of milli-units
 * (for example 0.0004 kg) is rejected.
 */
export function parseQuantityMilli(
  input: string | number,
  unit: ProductUnit,
  options: ParseQuantityOptions = {},
): number {
  const { negative, digits, fractionDigits } = parseDecimal(input, 'quantity');
  const scaled = digits * BigInt(MILLI_PER_UNIT[unit]);
  const divisor = 10n ** BigInt(fractionDigits);

  if (scaled % divisor !== 0n) {
    throw new MoneyError('Quantity is too precise for this unit.');
  }

  const magnitude = scaled / divisor;

  if (magnitude > BigInt(MAX_QUANTITY_MILLI)) {
    throw new MoneyError('Quantity is too large.');
  }

  const milli = Number(magnitude);

  if (milli === 0) {
    if (options.allowZero) return 0;
    throw new MoneyError('Quantity must be greater than zero.');
  }

  if (negative) {
    if (!options.allowNegative) {
      throw new MoneyError('Quantity cannot be negative.');
    }
    return -milli;
  }

  return milli;
}

/**
 * Milli-units -> text in the given unit with at most 3 decimals: (2000, piece) -> "2",
 * (500, kg) -> "0.5", (2000, dozen) -> "0.167". For display only, never for maths.
 */
export function formatQuantity(milli: number, unit: ProductUnit): string {
  if (!Number.isInteger(milli)) {
    throw new MoneyError('Quantity must be a whole number of milli-units.');
  }

  const negative = milli < 0;
  const abs = BigInt(Math.abs(milli));
  const per = BigInt(MILLI_PER_UNIT[unit]);

  // value in 1/1000 of the unit, rounded half up
  const thousandths = (2n * abs * 1000n + per) / (2n * per);
  const whole = thousandths / 1000n;
  const fraction = String(thousandths % 1000n).padStart(3, '0').replace(/0+$/, '');

  const text = fraction ? `${whole}.${fraction}` : `${whole}`;
  return negative && thousandths !== 0n ? `-${text}` : text;
}

/** Milli-units -> input box text, e.g. (2500, kg) -> "2.5". Same as formatQuantity. */
export const quantityToInputText = formatQuantity;

/**
 * Same as formatQuantity, for a unit read from the database as plain text.
 * An unknown unit (should not happen) is shown as a count of 1000-milli units.
 */
export function formatStoredQuantity(milli: number, unit: string): string {
  return formatQuantity(milli, isProductUnit(unit) ? unit : 'piece');
}
