/**
 * Task 6: safe database writes, against a REAL SQLite (node:sqlite) with the real schema.
 */
import { getDatabase } from '@/core/database/database';
import { MIGRATIONS, migrateDatabase } from '@/core/database/migrations';
import { cancelBill, createBill, listBills } from '@/core/database/repositories/billRepository';
import { clearCartDraft, loadCartDraft, saveCartDraft } from '@/core/database/repositories/cartDraftRepository';
import {
  getCustomerBalancePaisa,
  recordCustomerPayment,
} from '@/core/database/repositories/customerLedgerRepository';
import { listCustomers } from '@/core/database/repositories/customerRepository';
import {
  endSession,
  getActiveShop,
  getSavedShop,
  startSession,
} from '@/core/database/repositories/shopRepository';
import { DATABASE_VERSION, INITIAL_SCHEMA_SQL } from '@/core/database/schema';
import { enqueueWrite, likeContains } from '@/core/database/writeQueue';

import { schemaAtV3 } from './helpers/schemas';
import { createExpoDbAdapter, openMemoryDb, type RawDb } from './helpers/sqlite';

jest.mock('expo-crypto', () => ({
  randomUUID: () => require('crypto').randomUUID(),
}));

jest.mock('@/core/database/database', () => ({
  getDatabase: jest.fn(),
}));

let rawDb: RawDb;

const one = <T>(sql: string, ...params: unknown[]) => rawDb.prepare(sql).get(...params) as T;
const all = <T>(sql: string, ...params: unknown[]) => rawDb.prepare(sql).all(...params) as T[];
const stockOf = (id: string) => one<{ stock_milli: number }>('SELECT stock_milli FROM products WHERE id = ?', id).stock_milli;

beforeEach(() => {
  rawDb = openMemoryDb();
  rawDb.exec(INITIAL_SCHEMA_SQL);
  rawDb.exec(`PRAGMA user_version = ${DATABASE_VERSION};`);
  rawDb.exec(`
    INSERT INTO shops (id, name, created_at, updated_at) VALUES ('shop1', 'Test Shop', '2026-01-01', '2026-01-01');
    INSERT INTO device_settings (setting_key, setting_value, updated_at) VALUES ('active_shop_id', 'shop1', '2026-01-01');
    INSERT INTO customers (id, shop_id, name, created_at, updated_at) VALUES ('cust1', 'shop1', 'Ahmed', '2026-01-01', '2026-01-01');
    INSERT INTO products (id, shop_id, name, unit, price_paisa, stock_milli, low_stock_milli, is_active, created_at, updated_at)
      VALUES ('ata', 'shop1', 'Ata', 'kg', 10000, 50000, 0, 1, '2026-01-01', '2026-01-01');
  `);
  (getDatabase as jest.Mock).mockResolvedValue(createExpoDbAdapter(rawDb));
});

const ataBill = (extra: Record<string, unknown> = {}) =>
  createBill({
    items: [{ productId: 'ata', quantity: '2', unit: 'kg' }],
    paidPaisa: 20000,
    paymentMethod: 'cash',
    ...extra,
  });

const udhaarBill = (kg: string) =>
  createBill({ items: [{ productId: 'ata', quantity: kg, unit: 'kg' }], paidPaisa: 0, customerId: 'cust1' });

describe('B13: one write at a time', () => {
  it('two bills saved at the same moment both save, with different numbers', async () => {
    // Without the queue the second BEGIN runs inside the first transaction and fails.
    const [a, b] = await Promise.all([ataBill(), ataBill()]);

    expect(new Set([a.bill_number, b.bill_number])).toEqual(new Set(['001', '002']));
    expect(stockOf('ata')).toBe(46000);
  });

  it('a failed write does not block the next one', async () => {
    await expect(enqueueWrite(async () => Promise.reject(new Error('boom')))).rejects.toThrow('boom');
    await expect(enqueueWrite(async () => 'next')).resolves.toBe('next');
  });
});

describe('B14: double tap on Save makes one bill', () => {
  it('the same clientBillId twice at once gives one bill and takes stock once', async () => {
    const [a, b] = await Promise.all([ataBill({ clientBillId: 'tap-1' }), ataBill({ clientBillId: 'tap-1' })]);

    expect(a.id).toBe(b.id);
    expect(one<{ n: number }>('SELECT COUNT(*) AS n FROM bills').n).toBe(1);
    expect(stockOf('ata')).toBe(48000);
  });

  it('a retry after the first save gives back the same bill', async () => {
    const first = await ataBill({ clientBillId: 'tap-2' });
    const again = await ataBill({ clientBillId: 'tap-2' });

    expect(again.id).toBe(first.id);
    expect(one<{ n: number }>('SELECT COUNT(*) AS n FROM bills').n).toBe(1);
  });

  it('the database refuses two bills with one clientBillId even without the check', () => {
    rawDb.exec(`INSERT INTO bills (id, shop_id, bill_number, subtotal_paisa, total_paisa, created_at, updated_at, client_bill_id)
                VALUES ('b1', 'shop1', '001', 0, 0, 'x', 'x', 'same')`);
    expect(() =>
      rawDb.exec(`INSERT INTO bills (id, shop_id, bill_number, subtotal_paisa, total_paisa, created_at, updated_at, client_bill_id)
                  VALUES ('b2', 'shop1', '002', 0, 0, 'x', 'x', 'same')`),
    ).toThrow(/UNIQUE/);
  });
});

describe('B15: a payment updates the bills it pays', () => {
  it('pays the oldest bill first and keeps bills and ledger equal', async () => {
    const first = await udhaarBill('10'); // Rs 1,000
    const second = await udhaarBill('5'); // Rs 500

    await recordCustomerPayment({ customerId: 'cust1', amountPaisa: 120000, paymentMethod: 'cash' });

    const bills = all<{ id: string; paid_paisa: number; payment_status: string }>(
      'SELECT id, paid_paisa, payment_status FROM bills ORDER BY bill_number',
    );
    expect(bills).toEqual([
      { id: first.id, paid_paisa: 100000, payment_status: 'paid' },
      { id: second.id, paid_paisa: 20000, payment_status: 'partial' },
    ]);

    const db = await getDatabase();
    const balance = await getCustomerBalancePaisa(db, 'shop1', 'cust1');
    const open = one<{ s: number }>("SELECT SUM(total_paisa - paid_paisa) AS s FROM bills WHERE bill_status = 'finalized'").s;
    expect(balance).toBe(30000);
    expect(open).toBe(balance);
    expect(all('SELECT * FROM bill_payments')).toHaveLength(2);
  });

  it('refuses a payment bigger than what the customer owes', async () => {
    await udhaarBill('1'); // Rs 100
    await expect(
      recordCustomerPayment({ customerId: 'cust1', amountPaisa: 20000, paymentMethod: 'cash' }),
    ).rejects.toThrow(/baqi/);
    expect(one<{ n: number }>("SELECT COUNT(*) AS n FROM customer_ledger WHERE entry_type = 'payment_received'").n).toBe(0);
  });
});

describe('D4: bill cancel', () => {
  it('gives stock back, reverses the open udhaar and keeps the bill as cancelled', async () => {
    const bill = await createBill({
      items: [{ productId: 'ata', quantity: '3', unit: 'kg' }],
      paidPaisa: 10000,
      paymentMethod: 'cash',
      customerId: 'cust1',
    }); // Rs 300, Rs 100 paid, Rs 200 udhaar
    expect(stockOf('ata')).toBe(47000);

    const { bill: cancelled, refundPaisa } = await cancelBill(bill.id, 'galat bill');

    expect(cancelled.bill_status).toBe('cancelled');
    expect(cancelled.cancel_reason).toBe('galat bill');
    expect(refundPaisa).toBe(10000);
    expect(stockOf('ata')).toBe(50000);
    expect(one<{ movement_type: string; quantity_milli: number }>(
      "SELECT movement_type, quantity_milli FROM stock_movements WHERE movement_type = 'return'",
    )).toEqual({ movement_type: 'return', quantity_milli: 3000 });

    const db = await getDatabase();
    expect(await getCustomerBalancePaisa(db, 'shop1', 'cust1')).toBe(0);

    // still in history, marked cancelled
    expect((await listBills()).map((b) => b.bill_status)).toEqual(['cancelled']);
    await expect(cancelBill(bill.id)).rejects.toThrow(/pehle hi cancel/);
  });

  it('a payment after a cancel never pays the cancelled bill', async () => {
    const cancelledBill = await udhaarBill('2');
    await cancelBill(cancelledBill.id);
    const open = await udhaarBill('1');

    await recordCustomerPayment({ customerId: 'cust1', amountPaisa: 10000, paymentMethod: 'cash' });

    expect(one<{ bill_id: string }>('SELECT bill_id FROM bill_payments').bill_id).toBe(open.id);
  });
});

describe('B16: logout keeps the shop, login opens it again', () => {
  it('logout hides the shop; login brings back the same shop and its bills', async () => {
    await ataBill();
    await endSession();

    expect(await getActiveShop()).toBeNull();
    expect((await getSavedShop())?.id).toBe('shop1');

    const shop = await startSession();
    expect(shop?.id).toBe('shop1');
    expect((await getActiveShop())?.id).toBe('shop1');
    expect(await listBills()).toHaveLength(1);
  });

  it('a phone that lost the pointer (old logout) gets back the shop with bills', async () => {
    await ataBill();
    rawDb.exec(`
      DELETE FROM device_settings;
      INSERT INTO shops (id, name, created_at, updated_at) VALUES ('empty', 'Naya Shop', '2026-02-01', '2026-02-01');
    `);

    expect((await startSession())?.id).toBe('shop1');
  });

  it('a new phone has no shop: login goes to shop setup', async () => {
    rawDb.exec("DELETE FROM device_settings; DELETE FROM customers; DELETE FROM products; DELETE FROM shops;");
    expect(await startSession()).toBeNull();
  });
});

describe('cart draft', () => {
  it('saves, loads and clears; saving the bill deletes it in the same transaction', async () => {
    await saveCartDraft({ clientBillId: 'c1', cart: [{ key: 'line-1' }] });
    expect(await loadCartDraft()).toEqual({ clientBillId: 'c1', cart: [{ key: 'line-1' }] });

    await clearCartDraft();
    expect(await loadCartDraft()).toBeNull();

    await saveCartDraft({ cart: [1] });
    await ataBill();
    expect(await loadCartDraft()).toBeNull();
  });

  it('ignores a draft it cannot read', async () => {
    rawDb.exec("INSERT INTO cart_drafts (shop_id, payload_json, updated_at) VALUES ('shop1', '{not json', 'x')");
    expect(await loadCartDraft()).toBeNull();
  });
});

describe('LIKE search escapes % and _', () => {
  it('"50%" finds only the name with 50%', async () => {
    rawDb.exec(`
      INSERT INTO customers (id, shop_id, name, created_at, updated_at) VALUES ('c50', 'shop1', '50% Wala', 'x', 'x');
      INSERT INTO customers (id, shop_id, name, created_at, updated_at) VALUES ('c500', 'shop1', '500 Wala', 'x', 'x');
    `);

    expect((await listCustomers('50%')).map((c) => c.id)).toEqual(['c50']);
    expect((await listCustomers('_')).map((c) => c.id)).toEqual([]);
    expect(likeContains('a%b_c\\')).toBe('%a\\%b\\_c\\\\%');
  });
});

describe('indexes (EXPLAIN QUERY PLAN)', () => {
  const plan = (sql: string) =>
    all<{ detail: string }>(`EXPLAIN QUERY PLAN ${sql}`)
      .map((r) => r.detail)
      .join(' | ');

  it('bill history, customer bills and ledger use indexes, not full scans', () => {
    expect(plan("SELECT * FROM bills WHERE shop_id = 'shop1' ORDER BY created_at DESC")).toMatch(/idx_bills_shop_created/);
    expect(plan("SELECT * FROM bills WHERE shop_id = 'shop1' AND customer_id = 'cust1' ORDER BY created_at")).toMatch(
      /idx_bills_shop_customer/,
    );
    expect(
      plan("SELECT * FROM customer_ledger WHERE shop_id = 'shop1' AND customer_id = 'cust1' ORDER BY created_at DESC"),
    ).toMatch(/idx_customer_ledger_customer/);
    expect(plan("SELECT * FROM customer_ledger WHERE bill_id = 'b1'")).toMatch(/idx_customer_ledger_bill/);
    expect(plan("SELECT * FROM bills WHERE shop_id = 'shop1' AND client_bill_id = 'x'")).toMatch(/idx_bills_client_bill_id/);
  });
});

describe('migration runner', () => {
  const freshDb = () => {
    const db = openMemoryDb();
    return { db, adapter: createExpoDbAdapter(db) };
  };

  it('has one step per version up to the latest', () => {
    expect(MIGRATIONS.map((m) => m.version)).toEqual([2, 3, 4]);
    expect(MIGRATIONS[MIGRATIONS.length - 1].version).toBe(DATABASE_VERSION);
  });

  it('v3 -> v4 keeps every row, adds the new parts and backs up first', async () => {
    const { db, adapter } = freshDb();
    db.exec(schemaAtV3());
    db.exec('PRAGMA user_version = 3;');
    db.exec(`
      INSERT INTO shops (id, name, created_at, updated_at) VALUES ('s', 'S', 'x', 'x');
      INSERT INTO bills (id, shop_id, bill_number, subtotal_paisa, total_paisa, created_at, updated_at)
        VALUES ('b', 's', '001', 0, 0, 'x', 'x');
    `);
    const backup = jest.fn(async () => undefined);

    await migrateDatabase(adapter as never, { backup });

    expect(backup).toHaveBeenCalledWith(3);
    expect((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(4);
    expect(db.prepare('SELECT client_bill_id, cancelled_at FROM bills').get()).toEqual({
      client_bill_id: null,
      cancelled_at: null,
    });
    const tables = (db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all() as { name: string }[]).map(
      (t) => t.name,
    );
    expect(tables).toEqual(expect.arrayContaining(['cart_drafts', 'bill_payments']));
  });

  it('a fresh install and an up-to-date database are not backed up', async () => {
    const { adapter } = freshDb();
    const backup = jest.fn(async () => undefined);

    await migrateDatabase(adapter as never, { backup });
    await migrateDatabase(adapter as never, { backup });

    expect(backup).not.toHaveBeenCalled();
  });

  it('stops and rolls back when foreign_key_check finds a broken row', async () => {
    const { db, adapter } = freshDb();
    db.exec(schemaAtV3());
    db.exec('PRAGMA user_version = 3;');
    db.exec('PRAGMA foreign_keys = OFF;');
    db.exec(`INSERT INTO bill_items (id, bill_id, shop_id, product_name, quantity_milli, unit, unit_price_paisa, line_total_paisa, created_at)
             VALUES ('orphan', 'no-bill', 'no-shop', 'X', 1000, 'kg', 1, 1, 'x')`);

    await expect(migrateDatabase(adapter as never)).rejects.toThrow(/foreign key problem/);

    expect((db.prepare('PRAGMA user_version').get() as { user_version: number }).user_version).toBe(3);
    const cols = (db.prepare('PRAGMA table_info(bills)').all() as { name: string }[]).map((c) => c.name);
    expect(cols).not.toContain('client_bill_id');
  });

  it('refuses a database from a newer app', async () => {
    const { db, adapter } = freshDb();
    db.exec(`PRAGMA user_version = ${DATABASE_VERSION + 1};`);
    await expect(migrateDatabase(adapter as never)).rejects.toThrow(/newer/);
  });
});
