/**
 * ONE place that works out a bill (Task 2/20).
 *
 * The Bill screen (preview), the database (`createBill`) and the receipt all
 * get their numbers from here, so they can never disagree.
 *
 * Rule: total = sum(lines) - discount, in whole paisa.
 * Each line is rounded half up exactly once.
 */
import type { ProductUnit } from '@/domain/catalogue/products';

import { MILLI_PER_UNIT, areSameFamily } from './quantity';
import { MoneyError, type Paisa, mulDivRound, sumPaisa } from './money';

export type LinePricing =
  /** "100 rupay kilo k hisab se": price is per `priceUnit` (kg, dozen, ...). */
  | { kind: 'per_unit'; pricePaisa: Paisa; priceUnit: ProductUnit }
  /** "3 kilo atta 300 rupay ka": the shopkeeper said the whole line price. */
  | { kind: 'total'; totalPaisa: Paisa };

export type BillLineInput = {
  /** Quantity in milli-units (see quantity.ts). */
  quantityMilli: number;
  /** The unit the customer asked in (2 piece stays "piece"). */
  unit: ProductUnit;
  pricing: LinePricing;
};

export type BillLineResult = {
  quantityMilli: number;
  unit: ProductUnit;
  /** Price for ONE billed unit, rounded half up. Informational; lineTotalPaisa is the truth. */
  unitPricePaisa: Paisa;
  lineTotalPaisa: Paisa;
};

export type BillIssue = 'discount_exceeds_subtotal' | 'paid_exceeds_total';

export type BillTotals = {
  lines: BillLineResult[];
  subtotalPaisa: Paisa;
  discountPaisa: Paisa;
  /** subtotal - discount. Can be negative only when `issues` has discount_exceeds_subtotal. */
  totalPaisa: Paisa;
  paidPaisa: Paisa;
  outstandingPaisa: Paisa;
  issues: BillIssue[];
};

export function computeLine(line: BillLineInput): BillLineResult {
  if (!Number.isInteger(line.quantityMilli) || line.quantityMilli <= 0) {
    throw new MoneyError('Every item must have a valid quantity greater than zero.');
  }

  const billedMilli = MILLI_PER_UNIT[line.unit];

  if (line.pricing.kind === 'total') {
    const totalPaisa = line.pricing.totalPaisa;
    return {
      quantityMilli: line.quantityMilli,
      unit: line.unit,
      lineTotalPaisa: totalPaisa,
      // total / quantity, per billed unit
      unitPricePaisa: mulDivRound(totalPaisa, billedMilli, line.quantityMilli, 'Item price'),
    };
  }

  const { pricePaisa, priceUnit } = line.pricing;

  if (!areSameFamily(line.unit, priceUnit)) {
    throw new MoneyError(`Cannot price ${line.unit} with a rate per ${priceUnit}.`);
  }

  const priceMilli = MILLI_PER_UNIT[priceUnit];

  return {
    quantityMilli: line.quantityMilli,
    unit: line.unit,
    // quantity (milli) x price (paisa per priceUnit) / milli-per-priceUnit
    lineTotalPaisa: mulDivRound(line.quantityMilli, pricePaisa, priceMilli, 'Line total'),
    unitPricePaisa: mulDivRound(pricePaisa, billedMilli, priceMilli, 'Item price'),
  };
}

/**
 * Works out a whole bill. `paidPaisa` may be null while the shopkeeper has not
 * decided yet; it is then treated as 0.
 */
export function computeBill(
  inputs: readonly BillLineInput[],
  discountPaisa: Paisa = 0,
  paidPaisa: Paisa | null = null,
): BillTotals {
  const lines = inputs.map(computeLine);
  const subtotalPaisa = sumPaisa(lines.map((line) => line.lineTotalPaisa));
  const totalPaisa = subtotalPaisa - discountPaisa;
  const paid = paidPaisa ?? 0;
  const issues: BillIssue[] = [];

  if (discountPaisa > subtotalPaisa) issues.push('discount_exceeds_subtotal');
  if (paid > totalPaisa) issues.push('paid_exceeds_total');

  return {
    lines,
    subtotalPaisa,
    discountPaisa,
    totalPaisa,
    paidPaisa: paid,
    outstandingPaisa: Math.max(0, totalPaisa - paid),
    issues,
  };
}
