import { randomUUID } from 'expo-crypto';

import {
  computeBill,
  type BillLineInput,
  type LinePricing,
} from '@/domain/billing';
import { MoneyError, type Paisa, rupeesToPaisa } from '@/domain/money';
import { areSameFamily, parseQuantityMilli } from '@/domain/quantity';
import type { ProductUnit } from '@/shared/data/products';

import { getDatabase } from '../database';
import { likeContains, writeTransaction } from '../writeQueue';
import { getActiveShop } from './shopRepository';

export type BillPaymentMethod = 'cash' | 'bank' | 'other';

export type StockMovementType = 'sale' | 'restock' | 'adjustment' | 'return';

export type StockMovementRecord = {
  id: string;
  shop_id: string;
  product_id: string;
  bill_id: string | null;
  movement_type: StockMovementType;
  quantity_milli: number;
  previous_stock_milli: number;
  resulting_stock_milli: number;
  notes: string | null;
  created_at: string;
};

export type BillPaymentStatus = 'paid' | 'partial' | 'udhaar';

export type CreateBillItemInput = {
  productId?: string | null;
  productName?: string;
  /** Decimal number or text in `unit`, e.g. "2.5". */
  quantity: string | number;
  /** The unit the customer asked in. Defaults to the product's unit ('piece' for custom items). */
  unit?: ProductUnit;
  /** Rupees per `priceUnit`. Defaults to the catalogue price for catalogue items. */
  unitPrice?: string | number;
  /** The unit the rate is "per". Defaults to `unit`. */
  priceUnit?: ProductUnit;
  /** Rupees for the whole line, when the shopkeeper said the total. Wins over `unitPrice`. */
  lineTotal?: string | number;
};

export type CreateBillInput = {
  items: CreateBillItemInput[];
  customerId?: string | null;
  discountPaisa?: Paisa;
  paidPaisa: Paisa;
  paymentMethod?: BillPaymentMethod | null;
  notes?: string;
  /**
   * Made once when the Bill screen opens (B14). Saving twice with the same id gives the
   * same bill back instead of a second bill, so a double tap or a retry is safe.
   */
  clientBillId?: string;
};

export type BillItemRecord = {
  id: string;
  bill_id: string;
  product_id: string | null;
  product_name: string;
  quantity_milli: number;
  unit: string;
  unit_price_paisa: number;
  line_total_paisa: number;
};

export type BillRecord = {
  id: string;
  shop_id: string;
  bill_number: string;
  customer_id: string | null;
  bill_status: 'draft' | 'finalized' | 'cancelled';
  subtotal_paisa: number;
  discount_paisa: number;
  total_paisa: number;
  paid_paisa: number;
  payment_status: BillPaymentStatus;
  payment_method: BillPaymentMethod | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  client_bill_id: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  outstandingPaisa: number;
  items: BillItemRecord[];
};

type ProductBillingRow = {
  id: string;
  name: string;
  unit: ProductUnit;
  price_paisa: number;
  stock_milli: number;
};

type BillRow = Omit<BillRecord, 'outstandingPaisa' | 'items'>;

type BillItemRow = BillItemRecord;

function requirePaisa(value: number, label: string): Paisa {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new MoneyError(`Enter a valid ${label}.`);
  }

  return value;
}

function mapBill(row: BillRow, items: BillItemRecord[] = []): BillRecord {
  return {
    ...row,
    outstandingPaisa: row.total_paisa - row.paid_paisa,
    items,
  };
}

async function requireActiveShopId(): Promise<string> {
  const shop = await getActiveShop();

  if (!shop) {
    throw new Error('No active shop found. Please complete shop setup.');
  }

  return shop.id;
}

type PreparedItem = {
  id: string;
  productId: string | null;
  productName: string;
  unit: ProductUnit;
  quantityMilli: number;
};

export async function createBill(
  input: CreateBillInput,
): Promise<BillRecord> {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error('Add at least one item to the bill.');
  }

  const db = await getDatabase();
  const shopId = await requireActiveShopId();

  const discountPaisa = requirePaisa(input.discountPaisa ?? 0, 'discount');
  const paidPaisa = requirePaisa(input.paidPaisa, 'paid amount');

  const customerId = input.customerId?.trim() || null;
  const paymentMethod = input.paymentMethod ?? null;

  if (
    paymentMethod !== null &&
    !['cash', 'bank', 'other'].includes(paymentMethod)
  ) {
    throw new Error('Select a valid payment method.');
  }

  if (paidPaisa > 0 && !paymentMethod) {
    throw new Error('Select a payment method for the received amount.');
  }

  if (input.notes && input.notes.length > 1000) {
    throw new Error('Bill notes cannot exceed 1000 characters.');
  }

  const clientBillId = input.clientBillId?.trim() || null;
  let billId = randomUUID();
  const now = new Date().toISOString();

  await writeTransaction(db, async () => {
    if (clientBillId) {
      const existing = await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM bills WHERE shop_id = ? AND client_bill_id = ?`,
        shopId,
        clientBillId,
      );

      if (existing) {
        // Already saved by an earlier tap: give that bill back, change nothing.
        billId = existing.id;
        return;
      }
    }

    if (customerId) {
      const customer = await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM customers
         WHERE id = ? AND shop_id = ?`,
        customerId,
        shopId,
      );

      if (!customer) {
        throw new Error('Selected customer was not found in this shop.');
      }
    }

    const preparedItems: PreparedItem[] = [];
    const lineInputs: BillLineInput[] = [];

    for (const item of input.items) {
      let productId: string | null = null;
      let productName: string;
      let unit: ProductUnit;
      let defaultPricing: LinePricing | null = null;

      if (item.productId) {
        const product = await db.getFirstAsync<ProductBillingRow>(
          `SELECT id, name, unit, price_paisa, stock_milli
           FROM products
           WHERE id = ? AND shop_id = ? AND is_active = 1`,
          item.productId,
          shopId,
        );

        if (!product) {
          throw new Error(
            'A selected product no longer exists in this shop.',
          );
        }

        productId = product.id;
        productName = product.name;
        unit = item.unit ?? product.unit;

        if (!areSameFamily(unit, product.unit)) {
          throw new MoneyError(
            `${product.name} is sold in ${product.unit}, not ${unit}.`,
          );
        }

        // Use the catalogue rate only when no rate (or total) was given.
        defaultPricing = {
          kind: 'per_unit',
          pricePaisa: product.price_paisa,
          priceUnit: product.unit,
        };
      } else {
        productName = item.productName?.trim() ?? '';
        unit = item.unit ?? 'piece';

        if (!productName) {
          throw new Error('Custom item name is required.');
        }

        if (productName.length > 150) {
          throw new Error('Item name cannot exceed 150 characters.');
        }

        if (item.unitPrice === undefined && item.lineTotal === undefined) {
          throw new Error(`Enter a valid price for ${productName}.`);
        }
      }

      const quantityMilli = parseQuantityMilli(item.quantity, unit);

      let pricing: LinePricing;

      if (item.lineTotal !== undefined) {
        pricing = {
          kind: 'total',
          totalPaisa: rupeesToPaisa(item.lineTotal, 'item total'),
        };
      } else if (item.unitPrice !== undefined) {
        pricing = {
          kind: 'per_unit',
          pricePaisa: rupeesToPaisa(item.unitPrice, 'item price'),
          priceUnit: item.priceUnit ?? unit,
        };
      } else if (defaultPricing) {
        pricing = defaultPricing;
      } else {
        throw new Error(`Enter a valid price for ${productName}.`);
      }

      preparedItems.push({
        id: randomUUID(),
        productId,
        productName,
        unit,
        quantityMilli,
      });
      lineInputs.push({ quantityMilli, unit, pricing });
    }

    // The same function the Bill screen uses for its preview.
    const totals = computeBill(lineInputs, discountPaisa, paidPaisa);

    if (totals.issues.includes('discount_exceeds_subtotal')) {
      throw new Error('Discount cannot exceed the bill subtotal.');
    }

    if (totals.issues.includes('paid_exceeds_total')) {
      throw new Error('Received amount cannot exceed the bill total.');
    }

    const { subtotalPaisa, totalPaisa, outstandingPaisa } = totals;

    if (outstandingPaisa > 0 && !customerId) {
      throw new Error(
        'Select a customer to save an outstanding balance.',
      );
    }

    const paymentStatus: BillPaymentStatus =
      paidPaisa === totalPaisa
        ? 'paid'
        : paidPaisa > 0
          ? 'partial'
          : 'udhaar';

    const numberRow = await db.getFirstAsync<{ next_number: number }>(
      `SELECT COALESCE(MAX(CAST(bill_number AS INTEGER)), 0) + 1
       AS next_number
       FROM bills
       WHERE shop_id = ?`,
      shopId,
    );

    const billNumber = String(
      numberRow?.next_number ?? 1,
    ).padStart(3, '0');

    await db.runAsync(
      `INSERT INTO bills (
        id, shop_id, bill_number, customer_id, bill_status,
        subtotal_paisa, discount_paisa, total_paisa, paid_paisa,
        payment_status, payment_method, notes, created_at, updated_at,
        client_bill_id
      ) VALUES (?, ?, ?, ?, 'finalized', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      billId,
      shopId,
      billNumber,
      customerId,
      subtotalPaisa,
      discountPaisa,
      totalPaisa,
      paidPaisa,
      paymentStatus,
      paymentMethod,
      input.notes?.trim() || null,
      now,
      now,
      clientBillId,
    );

    for (let index = 0; index < preparedItems.length; index += 1) {
      const item = preparedItems[index];
      const line = totals.lines[index];

      if (item.productId) {
        // Atomically deduct stock and retrieve exact instantaneous previous and resulting stock
        const stockResult = await db.getFirstAsync<{
          resulting_stock_milli: number;
          previous_stock_milli: number;
        }>(
          `UPDATE products
           SET stock_milli = stock_milli - ?, updated_at = ?
           WHERE id = ? AND shop_id = ? AND is_active = 1
           RETURNING
             stock_milli AS resulting_stock_milli,
             (stock_milli + ?) AS previous_stock_milli`,
          item.quantityMilli,
          now,
          item.productId,
          shopId,
          item.quantityMilli,
        );

        if (!stockResult) {
          throw new Error(
            `Product ${item.productName} is unavailable or changed while billing. Please try again.`,
          );
        }

        // Record stock movement audit trail entry with concurrency-safe values
        await db.runAsync(
          `INSERT INTO stock_movements (
            id, shop_id, product_id, bill_id, movement_type,
            quantity_milli, previous_stock_milli, resulting_stock_milli,
            notes, created_at
          ) VALUES (?, ?, ?, ?, 'sale', ?, ?, ?, ?, ?)`,
          randomUUID(),
          shopId,
          item.productId,
          billId,
          -item.quantityMilli,
          stockResult.previous_stock_milli,
          stockResult.resulting_stock_milli,
          `Sale in Bill #${billNumber}`,
          now,
        );
      }

      await db.runAsync(
        `INSERT INTO bill_items (
          id, bill_id, shop_id, product_id, product_name,
          quantity_milli, unit, unit_price_paisa, line_total_paisa, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        item.id,
        billId,
        shopId,
        item.productId,
        item.productName,
        item.quantityMilli,
        item.unit,
        line.unitPricePaisa,
        line.lineTotalPaisa,
        now,
      );
    }

    if (outstandingPaisa > 0 && customerId) {
      await db.runAsync(
        `INSERT INTO customer_ledger (
          id, shop_id, customer_id, bill_id, entry_type,
          direction, amount_paisa, payment_method, notes, created_at
        ) VALUES (?, ?, ?, ?, 'bill_udhaar', 'debit', ?, NULL, ?, ?)`,
        randomUUID(),
        shopId,
        customerId,
        billId,
        outstandingPaisa,
        `Outstanding balance for bill ${billNumber}`,
        now,
      );
    }

    // The cart is now a bill: its saved draft goes in the same transaction.
    await db.runAsync('DELETE FROM cart_drafts WHERE shop_id = ?', shopId);
  });

  const bill = await getBillById(billId);

  if (!bill) {
    throw new Error('Bill was saved but could not be retrieved.');
  }

  return bill;
}

export async function getBillById(
  billId: string,
): Promise<BillRecord | null> {
  const db = await getDatabase();
  const shopId = await requireActiveShopId();

  const row = await db.getFirstAsync<BillRow>(
    `SELECT * FROM bills
     WHERE id = ? AND shop_id = ?`,
    billId,
    shopId,
  );

  if (!row) {
    return null;
  }

  const itemRows = await db.getAllAsync<BillItemRow>(
    `SELECT id, bill_id, product_id, product_name, quantity_milli,
            unit, unit_price_paisa, line_total_paisa
     FROM bill_items
     WHERE bill_id = ? AND shop_id = ?
     ORDER BY rowid ASC`,
    billId,
    shopId,
  );

  return mapBill(row, itemRows);
}

export async function listBills(
  search = '',
  limit = 100,
  offset = 0,
): Promise<BillRecord[]> {
  const db = await getDatabase();
  const shopId = await requireActiveShopId();

  if (
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 500 ||
    !Number.isInteger(offset) ||
    offset < 0
  ) {
    throw new Error('Invalid bill history pagination.');
  }

  const normalizedSearch = search.trim();

  const rows = await db.getAllAsync<BillRow>(
    `SELECT b.*
     FROM bills b
     LEFT JOIN customers c
       ON c.id = b.customer_id AND c.shop_id = b.shop_id
     WHERE b.shop_id = ?
       AND b.bill_status IN ('finalized', 'cancelled')
       AND (
         ? = ''
         OR b.bill_number LIKE ? ESCAPE '\\'
         OR c.name LIKE ? ESCAPE '\\'
         OR c.phone LIKE ? ESCAPE '\\'
       )
     ORDER BY b.created_at DESC, b.rowid DESC
     LIMIT ? OFFSET ?`,
    shopId,
    normalizedSearch,
    likeContains(normalizedSearch),
    likeContains(normalizedSearch),
    likeContains(normalizedSearch),
    limit,
    offset,
  );

  const bills: BillRecord[] = [];

  for (const row of rows) {
    const items = await db.getAllAsync<BillItemRow>(
      `SELECT id, bill_id, product_id, product_name, quantity_milli,
              unit, unit_price_paisa, line_total_paisa
       FROM bill_items
       WHERE bill_id = ? AND shop_id = ?
       ORDER BY rowid ASC`,
      row.id,
      shopId,
    );

    bills.push(mapBill(row, items));
  }

  return bills;
}

export type CancelBillResult = {
  bill: BillRecord;
  /** Cash the customer already paid for this bill: the shopkeeper gives it back. */
  refundPaisa: Paisa;
};

/**
 * D4: cancel a saved bill. Nothing is deleted:
 * - stock of every catalogue line comes back (a 'return' stock movement)
 * - the udhaar still open on this bill is reversed in the customer's ledger (an 'adjustment' credit)
 * - the bill stays in history as 'cancelled', with the time and reason
 * Cancelling twice is refused.
 */
export async function cancelBill(billId: string, reason?: string): Promise<CancelBillResult> {
  const db = await getDatabase();
  const shopId = await requireActiveShopId();
  const cleanReason = reason?.trim() || null;

  if (cleanReason && cleanReason.length > 300) {
    throw new Error('Cancel reason cannot exceed 300 characters.');
  }

  const now = new Date().toISOString();
  let refundPaisa = 0;

  await writeTransaction(db, async () => {
    const bill = await db.getFirstAsync<BillRow>(
      `SELECT * FROM bills WHERE id = ? AND shop_id = ?`,
      billId,
      shopId,
    );

    if (!bill) {
      throw new Error('Bill not found.');
    }

    if (bill.bill_status === 'cancelled') {
      throw new Error(`Bill ${bill.bill_number} pehle hi cancel ho chuka hai.`);
    }

    const items = await db.getAllAsync<BillItemRow>(
      `SELECT id, bill_id, product_id, product_name, quantity_milli,
              unit, unit_price_paisa, line_total_paisa
       FROM bill_items
       WHERE bill_id = ? AND shop_id = ?
       ORDER BY rowid ASC`,
      billId,
      shopId,
    );

    for (const item of items) {
      if (!item.product_id) continue;

      const stock = await db.getFirstAsync<{
        resulting_stock_milli: number;
        previous_stock_milli: number;
      }>(
        `UPDATE products
         SET stock_milli = stock_milli + ?, updated_at = ?
         WHERE id = ? AND shop_id = ?
         RETURNING
           stock_milli AS resulting_stock_milli,
           (stock_milli - ?) AS previous_stock_milli`,
        item.quantity_milli,
        now,
        item.product_id,
        shopId,
        item.quantity_milli,
      );

      if (!stock) continue; // product row is gone; nothing to give back

      await db.runAsync(
        `INSERT INTO stock_movements (
          id, shop_id, product_id, bill_id, movement_type,
          quantity_milli, previous_stock_milli, resulting_stock_milli,
          notes, created_at
        ) VALUES (?, ?, ?, ?, 'return', ?, ?, ?, ?, ?)`,
        randomUUID(),
        shopId,
        item.product_id,
        billId,
        item.quantity_milli,
        stock.previous_stock_milli,
        stock.resulting_stock_milli,
        `Bill #${bill.bill_number} cancel`,
        now,
      );
    }

    const outstanding = bill.total_paisa - bill.paid_paisa;

    if (outstanding > 0 && bill.customer_id) {
      await db.runAsync(
        `INSERT INTO customer_ledger (
          id, shop_id, customer_id, bill_id, entry_type,
          direction, amount_paisa, payment_method, notes, created_at
        ) VALUES (?, ?, ?, ?, 'adjustment', 'credit', ?, NULL, ?, ?)`,
        randomUUID(),
        shopId,
        bill.customer_id,
        billId,
        outstanding,
        `Bill ${bill.bill_number} cancel: udhaar wapas`,
        now,
      );
    }

    await db.runAsync(
      `UPDATE bills
       SET bill_status = 'cancelled', cancelled_at = ?, cancel_reason = ?, updated_at = ?
       WHERE id = ? AND shop_id = ?`,
      now,
      cleanReason,
      now,
      billId,
      shopId,
    );

    refundPaisa = bill.paid_paisa;
  });

  const bill = await getBillById(billId);

  if (!bill) {
    throw new Error('Bill was cancelled but could not be retrieved.');
  }

  return { bill, refundPaisa };
}
