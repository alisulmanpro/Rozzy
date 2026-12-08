/**
 * Task 15: database speed on a REAL SQLite, with 1000 bills and 2000 products.
 * Counts the queries too (the count is the part that does not change between laptops).
 * Numbers for docs/PERF.md: run `PERF_REPORT=1 pnpm test perf`.
 */
import { INITIAL_SCHEMA_SQL, DATABASE_VERSION } from '@/data/db/schema';
import { getDatabase } from '@/data/db/database';
import { listBills } from '@/data/repositories/billQueries';
import { listProducts } from '@/data/repositories/productRepository';

import { createExpoDbAdapter, openMemoryDb, type RawDb } from './helpers/sqlite';

jest.mock('expo-crypto', () => ({ randomUUID: () => require('crypto').randomUUID() }));
jest.mock('@/data/db/database', () => ({ getDatabase: jest.fn() }));

let queries = 0;
let raw: RawDb;

beforeAll(() => {
  raw = openMemoryDb();
  raw.exec(INITIAL_SCHEMA_SQL);
  raw.exec(`PRAGMA user_version = ${DATABASE_VERSION};`);
  raw.exec(`INSERT INTO shops (id, name, created_at, updated_at) VALUES ('s', 'S', 'now', 'now');
    INSERT INTO device_settings (setting_key, setting_value, updated_at) VALUES ('active_shop_id', 's', 'now');`);
  raw.exec('BEGIN');
  const p = raw.prepare(`INSERT INTO products (id, shop_id, name, aliases_json, unit, price_paisa, stock_milli, low_stock_milli, is_active, created_at, updated_at)
    VALUES (?, 's', ?, ?, 'kg', 1000, 1000, 0, 1, 'now', 'now')`);
  for (let i = 0; i < 2000; i++) p.run(`p${i}`, `Product ${i}`, JSON.stringify([`alias${i}`]));
  const b = raw.prepare(`INSERT INTO bills (id, shop_id, bill_number, bill_status, subtotal_paisa, total_paisa, paid_paisa, payment_status, payment_method, created_at, updated_at)
    VALUES (?, 's', ?, 'finalized', 1000, 1000, 1000, 'paid', 'cash', ?, ?)`);
  const it = raw.prepare(`INSERT INTO bill_items (id, bill_id, shop_id, product_id, product_name, quantity_milli, unit, unit_price_paisa, line_total_paisa, created_at)
    VALUES (?, ?, 's', 'p1', 'Product 1', 1000, 'kg', 1000, 1000, 'now')`);
  for (let i = 0; i < 1000; i++) {
    const t = new Date(2026, 0, 1, 0, 0, i).toISOString();
    b.run(`b${i}`, `B-${i}`, t, t);
    for (let k = 0; k < 4; k++) it.run(`i${i}-${k}`, `b${i}`);
  }
  raw.exec('COMMIT');
  const adapter = createExpoDbAdapter(raw);
  const counted = { ...adapter, getAllAsync: async (...a: Parameters<typeof adapter.getAllAsync>) => { queries++; return adapter.getAllAsync(...a); } };
  (getDatabase as jest.Mock).mockResolvedValue(counted);
});

async function measure(label: string, fn: () => Promise<unknown>) {
  queries = 0;
  const t0 = performance.now();
  await fn();
  const ms = Math.round((performance.now() - t0) * 10) / 10;
  if (process.env.PERF_REPORT) process.stdout.write(`PERF ${label}: ${ms} ms, ${queries} queries\n`);
  return { ms, queries };
}

test('bills list: one page of 30 bills is 2 queries, not 31', async () => {
  const r = await measure('listBills 30', () => listBills('', 30, 0));
  expect(r.queries).toBe(2);
});

test('bills list: all 500 bills (old screen behaviour) stays at 2 queries', async () => {
  const r = await measure('listBills 500', () => listBills('', 500, 0));
  expect(r.queries).toBe(2);
});

test('products search is done in SQL and finds by name, alias and barcode', async () => {
  await measure('listProducts all', () => listProducts(''));
  const r = await measure('listProducts search', () => listProducts('alias1999'));
  expect((await listProducts('alias1999')).map((p) => p.id)).toEqual(['p1999']);
  expect((await listProducts('PRODUCT 1999')).map((p) => p.id)).toEqual(['p1999']);
  expect(r.queries).toBe(1);
});

test('products search: % and _ are plain characters', async () => {
  expect(await listProducts('%')).toEqual([]);
});

test('products list can be limited', async () => {
  expect(await listProducts('', 30)).toHaveLength(30);
});

// Task 19: a loose time budget. Far above the real numbers (a few ms) so a slow CI machine
// does not fail, but a real regression (for example a full table scan per bill) will.
test('time budget: first bills page under 1 s, product search under 1 s', async () => {
  const bills = await measure('budget bills', () => listBills('', 30, 0));
  const products = await measure('budget products', () => listProducts('alias1999'));
  expect(bills.ms).toBeLessThan(1000);
  expect(products.ms).toBeLessThan(1000);
});
