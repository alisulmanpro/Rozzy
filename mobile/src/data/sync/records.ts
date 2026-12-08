/**
 * Task 17: a row <-> a sync record. See docs/SYNC.md for the rules.
 *
 * Money and stock are never "last write wins":
 *  - stock is rebuilt from stock_movements. A product record carries `stock_base_milli` (the stock that the
 *    movements do not explain, e.g. typed in the product form); stock = base + sum(movements).
 *  - a bill's `paid_paisa` is sent as the amount paid when the bill was made; later payments are their own
 *    bill_payment records, so they are added exactly once on every phone.
 */
import type { MigrationDb as Db } from '@/data/db/migrations/types';

export type SyncRecord = { entity: string; id: string; updated_at: string; data: Record<string, unknown> };
export type PulledRecord = SyncRecord & { seq: number };

type Row = Record<string, unknown>;

const PRODUCT_FIELDS = ['name', 'aliases_json', 'barcode', 'unit', 'price_paisa', 'low_stock_milli', 'is_active'];
const CUSTOMER_FIELDS = ['name', 'phone'];
const BILL_FIELDS = [
  'bill_number', 'customer_id', 'bill_status', 'subtotal_paisa', 'discount_paisa', 'total_paisa', 'payment_method',
  'notes', 'created_at', 'updated_at', 'client_bill_id', 'cancelled_at', 'cancel_reason',
];
const ITEM_FIELDS = ['id', 'product_id', 'product_name', 'quantity_milli', 'unit', 'unit_price_paisa', 'line_total_paisa', 'created_at'];
const LEDGER_FIELDS = ['customer_id', 'bill_id', 'entry_type', 'direction', 'amount_paisa', 'payment_method', 'notes', 'created_at'];
const PAYMENT_FIELDS = ['bill_id', 'ledger_entry_id', 'amount_paisa', 'created_at'];
const MOVEMENT_FIELDS = ['product_id', 'bill_id', 'movement_type', 'quantity_milli', 'previous_stock_milli', 'resulting_stock_milli', 'notes', 'created_at'];

const pick = (row: Row, fields: string[]) => Object.fromEntries(fields.map((f) => [f, row[f] ?? null]));
const placeholders = (n: number) => Array(n).fill('?').join(', ');

export function paymentStatus(paid: number, total: number): 'paid' | 'partial' | 'udhaar' {
  if (paid <= 0) return 'udhaar';
  return paid >= total ? 'paid' : 'partial';
}

async function editedAt(db: Db, entity: string, id: string, fallback: string): Promise<string> {
  const meta = await db.getFirstAsync<{ edited_at: string }>(
    'SELECT edited_at FROM sync_meta WHERE entity = ? AND entity_id = ?', entity, id);
  return meta?.edited_at ?? fallback;
}

/** Reads what to send for one outbox entry. null = the row is gone, nothing to send. */
export async function buildRecord(db: Db, shopId: string, entity: string, id: string): Promise<SyncRecord | null> {
  switch (entity) {
    case 'product': {
      const row = await db.getFirstAsync<Row>('SELECT * FROM products WHERE id = ? AND shop_id = ?', id, shopId);
      if (!row) return null;
      const moved = await db.getFirstAsync<{ s: number }>(
        'SELECT COALESCE(SUM(quantity_milli), 0) AS s FROM stock_movements WHERE product_id = ? AND shop_id = ?', id, shopId);
      return {
        entity, id, updated_at: await editedAt(db, entity, id, String(row.updated_at)),
        data: { ...pick(row, PRODUCT_FIELDS), created_at: row.created_at, stock_base_milli: Number(row.stock_milli) - (moved?.s ?? 0) },
      };
    }
    case 'customer': {
      const row = await db.getFirstAsync<Row>('SELECT * FROM customers WHERE id = ? AND shop_id = ?', id, shopId);
      if (!row) return null;
      return { entity, id, updated_at: await editedAt(db, entity, id, String(row.updated_at)), data: { ...pick(row, CUSTOMER_FIELDS), created_at: row.created_at } };
    }
    case 'bill': {
      const row = await db.getFirstAsync<Row>('SELECT * FROM bills WHERE id = ? AND shop_id = ?', id, shopId);
      if (!row) return null;
      const items = await db.getAllAsync<Row>('SELECT * FROM bill_items WHERE bill_id = ? AND shop_id = ? ORDER BY rowid', id, shopId);
      const paid = await db.getFirstAsync<{ s: number }>('SELECT COALESCE(SUM(amount_paisa), 0) AS s FROM bill_payments WHERE bill_id = ?', id);
      const paidAtCreation = Number(row.paid_paisa) - (paid?.s ?? 0);
      return {
        entity, id, updated_at: String(row.updated_at),
        data: {
          ...pick(row, BILL_FIELDS), paid_paisa: paidAtCreation,
          payment_status: paymentStatus(paidAtCreation, Number(row.total_paisa)),
          items: items.map((i) => pick(i, ITEM_FIELDS)),
        },
      };
    }
    case 'customer_ledger':
    case 'bill_payment':
    case 'stock_movement': {
      const table = { customer_ledger: 'customer_ledger', bill_payment: 'bill_payments', stock_movement: 'stock_movements' }[entity]!;
      const fields = { customer_ledger: LEDGER_FIELDS, bill_payment: PAYMENT_FIELDS, stock_movement: MOVEMENT_FIELDS }[entity]!;
      const row = await db.getFirstAsync<Row>(`SELECT * FROM ${table} WHERE id = ? AND shop_id = ?`, id, shopId);
      return row ? { entity, id, updated_at: String(row.created_at), data: pick(row, fields) } : null;
    }
    default:
      return null;
  }
}

async function exists(db: Db, table: string, id: string): Promise<boolean> {
  return (await db.getFirstAsync(`SELECT 1 AS x FROM ${table} WHERE id = ?`, id)) !== null;
}

async function movementSum(db: Db, productId: string): Promise<number> {
  const r = await db.getFirstAsync<{ s: number }>('SELECT COALESCE(SUM(quantity_milli), 0) AS s FROM stock_movements WHERE product_id = ?', productId);
  return r?.s ?? 0;
}

/** Writes one pulled record. Runs inside the "applying" window, so the triggers stay quiet. */
export async function applyRecord(db: Db, shopId: string, rec: SyncRecord): Promise<void> {
  const d = rec.data as Record<string, string | number | null>;
  const v = (fields: string[]) => fields.map((f) => d[f] ?? null);
  switch (rec.entity) {
    case 'product': {
      const local = await db.getFirstAsync<{ updated_at: string }>('SELECT updated_at FROM products WHERE id = ?', rec.id);
      const base = Number(d.stock_base_milli ?? 0);
      if (!local) {
        await db.runAsync(
          `INSERT INTO products (id, shop_id, name, aliases_json, barcode, unit, price_paisa, low_stock_milli, is_active, stock_milli, created_at, updated_at)
           VALUES (${placeholders(12)})`,
          rec.id, shopId, ...v(PRODUCT_FIELDS), base, d.created_at ?? rec.updated_at, rec.updated_at);
      } else if (rec.updated_at > (await editedAt(db, 'product', rec.id, '')) ) {
        await db.runAsync(
          `UPDATE products SET name = ?, aliases_json = ?, barcode = ?, unit = ?, price_paisa = ?, low_stock_milli = ?, is_active = ?,
             stock_milli = ?, updated_at = ? WHERE id = ?`,
          ...v(PRODUCT_FIELDS), base + (await movementSum(db, rec.id)), rec.updated_at, rec.id);
      } else return;
      await db.runAsync('INSERT OR REPLACE INTO sync_meta (entity, entity_id, edited_at) VALUES (?, ?, ?)', 'product', rec.id, rec.updated_at);
      return;
    }
    case 'customer': {
      const local = await exists(db, 'customers', rec.id);
      if (!local) {
        await db.runAsync(
          'INSERT INTO customers (id, shop_id, name, phone, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
          rec.id, shopId, ...v(CUSTOMER_FIELDS), d.created_at ?? rec.updated_at, rec.updated_at);
      } else if (rec.updated_at > (await editedAt(db, 'customer', rec.id, ''))) {
        await db.runAsync('UPDATE customers SET name = ?, phone = ?, updated_at = ? WHERE id = ?', ...v(CUSTOMER_FIELDS), rec.updated_at, rec.id);
      } else return;
      await db.runAsync('INSERT OR REPLACE INTO sync_meta (entity, entity_id, edited_at) VALUES (?, ?, ?)', 'customer', rec.id, rec.updated_at);
      return;
    }
    case 'bill': {
      const cancelled = d.bill_status === 'cancelled';
      const local = await db.getFirstAsync<{ bill_status: string }>('SELECT bill_status FROM bills WHERE id = ?', rec.id);
      if (!local) {
        await db.runAsync(
          `INSERT INTO bills (id, shop_id, bill_number, customer_id, bill_status, subtotal_paisa, discount_paisa, total_paisa,
             paid_paisa, payment_status, payment_method, notes, created_at, updated_at, client_bill_id, cancelled_at, cancel_reason)
           VALUES (${placeholders(17)})`,
          rec.id, shopId, d.bill_number, d.customer_id, d.bill_status, d.subtotal_paisa, d.discount_paisa, d.total_paisa,
          d.paid_paisa, d.payment_status, d.payment_method, d.notes, d.created_at, d.updated_at, d.client_bill_id, d.cancelled_at, d.cancel_reason);
        for (const item of ((rec.data.items as Record<string, string | number | null>[] | undefined) ?? [])) {
          await db.runAsync(
            `INSERT INTO bill_items (id, bill_id, shop_id, product_id, product_name, quantity_milli, unit, unit_price_paisa, line_total_paisa, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            item.id, rec.id, shopId, item.product_id, item.product_name, item.quantity_milli, item.unit, item.unit_price_paisa, item.line_total_paisa, item.created_at);
        }
      } else if (cancelled && local.bill_status !== 'cancelled') {
        await db.runAsync(
          "UPDATE bills SET bill_status = 'cancelled', cancelled_at = ?, cancel_reason = ?, updated_at = ? WHERE id = ?",
          d.cancelled_at, d.cancel_reason, d.updated_at, rec.id);
      }
      return;
    }
    case 'customer_ledger':
      await db.runAsync(
        `INSERT OR IGNORE INTO customer_ledger (id, shop_id, customer_id, bill_id, entry_type, direction, amount_paisa, payment_method, notes, created_at)
         VALUES (${placeholders(10)})`, rec.id, shopId, ...v(LEDGER_FIELDS));
      return;
    case 'bill_payment': {
      if (await exists(db, 'bill_payments', rec.id)) return;
      await db.runAsync('INSERT INTO bill_payments (id, shop_id, bill_id, ledger_entry_id, amount_paisa, created_at) VALUES (?, ?, ?, ?, ?, ?)',
        rec.id, shopId, ...v(PAYMENT_FIELDS));
      const bill = await db.getFirstAsync<{ paid_paisa: number; total_paisa: number }>('SELECT paid_paisa, total_paisa FROM bills WHERE id = ?', d.bill_id);
      if (bill) {
        const paid = Math.min(bill.total_paisa, bill.paid_paisa + Number(d.amount_paisa));
        await db.runAsync('UPDATE bills SET paid_paisa = ?, payment_status = ? WHERE id = ?', paid, paymentStatus(paid, bill.total_paisa), d.bill_id);
      }
      return;
    }
    case 'stock_movement': {
      if (await exists(db, 'stock_movements', rec.id)) return;
      await db.runAsync(
        `INSERT INTO stock_movements (id, shop_id, product_id, bill_id, movement_type, quantity_milli, previous_stock_milli, resulting_stock_milli, notes, created_at)
         VALUES (${placeholders(10)})`, rec.id, shopId, ...v(MOVEMENT_FIELDS));
      await db.runAsync('UPDATE products SET stock_milli = stock_milli + ? WHERE id = ?', d.quantity_milli, d.product_id);
      return;
    }
    default:
      throw new Error(`Unknown sync entity: ${rec.entity}`);
  }
}
