import { getDatabase } from '@/data/db/database';
import { likeContains } from '@/data/db/writeQueue';
import { requireActiveShopId } from '@/data/repositories/shopRepository';
import type { BillItemRecord, BillRecord } from '@/domain/records';

/** Reading bills (Task 7: split out of billRepository.ts). */

export type BillRow = Omit<BillRecord, 'outstandingPaisa' | 'items'>;

export type BillItemRow = BillItemRecord;

export function mapBill(row: BillRow, items: BillItemRecord[] = []): BillRecord {
  return {
    ...row,
    outstandingPaisa: row.total_paisa - row.paid_paisa,
    items,
  };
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

  // B20: one query for the items of all bills on this page (was one query per bill)
  if (rows.length === 0) return [];
  const itemRows = await db.getAllAsync<BillItemRow>(
    `SELECT id, bill_id, product_id, product_name, quantity_milli,
            unit, unit_price_paisa, line_total_paisa
     FROM bill_items
     WHERE shop_id = ? AND bill_id IN (${rows.map(() => '?').join(',')})
     ORDER BY rowid ASC`,
    shopId,
    ...rows.map((r) => r.id),
  );
  const byBill = new Map<string, BillItemRecord[]>();
  for (const item of itemRows) {
    const list = byBill.get(item.bill_id);
    if (list) list.push(item);
    else byBill.set(item.bill_id, [item]);
  }
  return rows.map((row) => mapBill(row, byBill.get(row.id) ?? []));
}
