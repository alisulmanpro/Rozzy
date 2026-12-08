/**
 * Cart logic for the Bill screen, kept out of the screen so it can be tested.
 *
 * The cart keeps what the shopkeeper typed or said as text (so half-typed numbers
 * like "2." work), and turns it into exact paisa / milli-units with the domain
 * functions. The totals come from `computeBill`, the same function `createBill`
 * uses, so the screen, the database and the receipt always agree.
 */
import {
  computeBill,
  computeLine,
  type BillLineInput,
  type BillTotals,
  type LinePricing,
} from '@/domain/billing';
import {
  MoneyError,
  paisaToInputText,
  rupeesToPaisa,
  type Paisa,
} from '@/domain/money';
import {
  MILLI_PER_UNIT,
  areSameFamily,
  formatQuantity,
  parseQuantityMilli,
} from '@/domain/quantity';
import type { CreateBillItemInput, ProductRecord } from '@/domain/records';
import type { ProductUnit } from '@/domain/catalogue/products';

/**
 * One voice line waiting to be reviewed on the Bill screen.
 * It keeps what the shopkeeper said: the spoken unit (2 piece stays "piece")
 * and the spoken price (or the catalogue price when no price was said).
 */
export interface PendingCartItem {
  product: ProductRecord;
  /** Milli-units, see domain/quantity.ts */
  quantityMilli: number;
  /** The unit the quantity was said in. */
  unit: ProductUnit;
  pricing: LinePricing;
}

export type CartItem = {
  key: string;
  product: ProductRecord;
  /** Text typed or said, in `unit`. */
  quantity: string;
  /** The unit of the quantity (2 piece stays piece even for a dozen-priced product). */
  unit: ProductUnit;
  /** Text, rupees per `priceUnit`. */
  price: string;
  priceUnit: ProductUnit;
  /** Set when the shopkeeper said the whole line price ("3 kilo 300 rupay ka"). */
  fixedTotalPaisa: Paisa | null;
  /** Task 16: the line came from voice; 'edited' once the shopkeeper changed it. Only used for the accuracy metric. */
  voice?: 'said' | 'edited';
};

export function newCartItem(key: string, product: ProductRecord): CartItem {
  return {
    key,
    product,
    quantity: '1',
    unit: product.unit,
    price: paisaToInputText(product.pricePaisa),
    priceUnit: product.unit,
    fixedTotalPaisa: null,
  };
}

export function cartItemFromPending(key: string, pending: PendingCartItem): CartItem {
  const base = {
    key,
    product: pending.product,
    quantity: formatQuantity(pending.quantityMilli, pending.unit),
    unit: pending.unit,
    voice: 'said' as const,
  };

  if (pending.pricing.kind === 'total') {
    const line = computeLine({
      quantityMilli: pending.quantityMilli,
      unit: pending.unit,
      pricing: pending.pricing,
    });

    return {
      ...base,
      // shown as a rate for information; the spoken total is what gets billed
      price: paisaToInputText(line.unitPricePaisa),
      priceUnit: pending.unit,
      fixedTotalPaisa: pending.pricing.totalPaisa,
    };
  }

  return {
    ...base,
    price: paisaToInputText(pending.pricing.pricePaisa),
    priceUnit: pending.pricing.priceUnit,
    fixedTotalPaisa: null,
  };
}

/** Once the shopkeeper edits the quantity or rate, the spoken total no longer applies. */
export function releaseFixedTotal(item: CartItem): CartItem {
  return item.fixedTotalPaisa === null ? item : { ...item, fixedTotalPaisa: null };
}

function sameLine(a: CartItem, b: CartItem): boolean {
  return (
    a.product.id === b.product.id &&
    a.unit === b.unit &&
    a.priceUnit === b.priceUnit &&
    a.price === b.price &&
    a.fixedTotalPaisa === null &&
    b.fixedTotalPaisa === null
  );
}

function addQuantityText(item: CartItem, extraMilli: number): string {
  const current = parseQuantityMilli(item.quantity, item.unit, { allowZero: true });
  return formatQuantity(current + extraMilli, item.unit);
}

/** Adds voice lines to the cart. The same product, unit and rate become one line. */
export function addPendingToCart(
  cart: readonly CartItem[],
  pendingItems: readonly PendingCartItem[],
  nextKey: () => string,
): CartItem[] {
  const updated = [...cart];

  for (const pending of pendingItems) {
    const incoming = cartItemFromPending(nextKey(), pending);
    const index = updated.findIndex((existing) => sameLine(existing, incoming));

    if (index >= 0) {
      try {
        updated[index] = {
          ...updated[index],
          quantity: addQuantityText(updated[index], pending.quantityMilli),
          voice: updated[index].voice ?? 'said',
        };
        continue;
      } catch {
        // an unreadable quantity in the old line: keep both lines
      }
    }

    updated.push(incoming);
  }

  return updated;
}

/** Tapping "+" on a product: one more unit of the same line, or a new line. */
export function addProductToCart(
  cart: readonly CartItem[],
  product: ProductRecord,
  nextKey: () => string,
): CartItem[] {
  const index = cart.findIndex(
    (item) => item.product.id === product.id && item.fixedTotalPaisa === null,
  );

  if (index < 0) {
    return [...cart, newCartItem(nextKey(), product)];
  }

  const item = cart[index];
  let quantity: string;

  try {
    quantity = addQuantityText(item, MILLI_PER_UNIT[item.unit]);
  } catch {
    return [...cart, newCartItem(nextKey(), product)];
  }

  return cart.map((existing, i) => (i === index ? { ...existing, quantity } : existing));
}

/** Text -> paisa for the discount / received boxes. Blank is 0, junk is null. */
export function parseMoneyText(text: string): Paisa | null {
  if (text.trim() === '') return 0;

  try {
    return rupeesToPaisa(text);
  } catch {
    return null;
  }
}

/** The line as the domain functions see it, or null while the text is not a valid number yet. */
export function cartLineInput(item: CartItem): BillLineInput | null {
  try {
    // a rate per litre cannot price kg: show the line as not valid instead of a wrong total
    if (item.fixedTotalPaisa === null && !areSameFamily(item.unit, item.priceUnit)) {
      return null;
    }

    const quantityMilli = parseQuantityMilli(item.quantity, item.unit);

    if (item.fixedTotalPaisa !== null) {
      return {
        quantityMilli,
        unit: item.unit,
        pricing: { kind: 'total', totalPaisa: item.fixedTotalPaisa },
      };
    }

    return {
      quantityMilli,
      unit: item.unit,
      pricing: {
        kind: 'per_unit',
        pricePaisa: rupeesToPaisa(item.price, 'rate'),
        priceUnit: item.priceUnit,
      },
    };
  } catch (error) {
    if (error instanceof MoneyError) return null;
    throw error;
  }
}

export type CartPreview = {
  totals: BillTotals;
  /** Per cart line: its total, or null when the line is not valid yet. */
  lineTotals: (Paisa | null)[];
  invalidLineCount: number;
};

/** What the Bill screen shows while the shopkeeper types. Invalid lines count as zero. */
export function previewCart(
  cart: readonly CartItem[],
  discountPaisa: Paisa,
  paidPaisa: Paisa | null,
): CartPreview {
  const inputs = cart.map(cartLineInput);
  const valid = inputs.filter((input): input is BillLineInput => input !== null);
  const totals = computeBill(valid, discountPaisa, paidPaisa);

  let next = 0;
  const lineTotals = inputs.map((input) =>
    input === null ? null : totals.lines[next++].lineTotalPaisa,
  );

  return {
    totals,
    lineTotals,
    invalidLineCount: inputs.length - valid.length,
  };
}

/** The item as `createBill` wants it. Same text, same units, same rate. */
export function cartCreateBillItem(item: CartItem): CreateBillItemInput {
  const base = {
    productId: item.product.id,
    quantity: item.quantity,
    unit: item.unit,
  };

  if (item.fixedTotalPaisa !== null) {
    return { ...base, lineTotal: paisaToInputText(item.fixedTotalPaisa) };
  }

  return { ...base, unitPrice: item.price, priceUnit: item.priceUnit };
}
