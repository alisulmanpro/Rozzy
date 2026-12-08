import { randomUUID } from 'expo-crypto';

import { getDatabase } from '@/data/db/database';
import { writeTransaction } from '@/data/db/writeQueue';
import { requireActiveShopId } from '@/data/repositories/shopRepository';
import type { CancelBillResult } from '@/domain/records';

import { getBillById, type BillItemRow, type BillRow } from './billQueries';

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
