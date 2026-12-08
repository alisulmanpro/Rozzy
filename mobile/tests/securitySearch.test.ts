/**
 * Task 19 security: a search box is data, not SQL and not a pattern.
 * "%" and "_" are plain characters, and quotes/semicolons cannot change the query.
 * Runs on a REAL SQLite (node:sqlite) with the real schema.
 */
import { getDatabase } from '@/data/db/database';
import { DATABASE_VERSION, INITIAL_SCHEMA_SQL } from '@/data/db/schema';
import { listBills } from '@/data/repositories/billRepository';
import { listCustomers } from '@/data/repositories/customerRepository';
import { listProducts } from '@/data/repositories/productRepository';

import { createExpoDbAdapter, openMemoryDb, type RawDb } from './helpers/sqlite';

jest.mock('expo-crypto', () => ({ randomUUID: () => require('crypto').randomUUID() }));
jest.mock('@/data/db/database', () => ({ getDatabase: jest.fn() }));

let rawDb: RawDb;
const count = (table: string) => (rawDb.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get() as { n: number }).n;

beforeEach(() => {
  rawDb = openMemoryDb();
  rawDb.exec(INITIAL_SCHEMA_SQL);
  rawDb.exec(`PRAGMA user_version = ${DATABASE_VERSION};`);
  rawDb.exec(`
    INSERT INTO shops (id, name, created_at, updated_at) VALUES ('shop1', 'Test', 'x', 'x'), ('shop2', 'Other', 'x', 'x');
    INSERT INTO device_settings (setting_key, setting_value, updated_at) VALUES ('active_shop_id', 'shop1', 'x');
    INSERT INTO customers (id, shop_id, name, phone, created_at, updated_at) VALUES
      ('c1', 'shop1', 'Ahmed', '0300111', 'x', 'x'),
      ('c2', 'shop1', '100% Wala', '0300222', 'x', 'x'),
      ('c3', 'shop2', 'Ahmed Other Shop', '0300333', 'x', 'x');
    INSERT INTO products (id, shop_id, name, unit, price_paisa, stock_milli, low_stock_milli, is_active, created_at, updated_at) VALUES
      ('p1', 'shop1', 'Ata', 'kg', 10000, 1000, 0, 1, 'x', 'x'),
      ('p2', 'shop1', 'Sugar_Brown', 'kg', 10000, 1000, 0, 1, 'x', 'x'),
      ('p3', 'shop2', 'Ata Other Shop', 'kg', 10000, 1000, 0, 1, 'x', 'x');
  `);
  (getDatabase as jest.Mock).mockResolvedValue(createExpoDbAdapter(rawDb));
});

const NASTY = [`'; DROP TABLE customers; --`, `" OR 1=1 --`, `%`, `_`, `\\`, `' OR '1'='1`, '%%%%', '\u0000'];

describe('search boxes', () => {
  it.each(NASTY)('customers: %j changes nothing and leaks nothing', async (text) => {
    const found = await listCustomers(text);
    expect(found.every((c) => c.shop_id === 'shop1')).toBe(true);
    expect(count('customers')).toBe(3);
  });

  it.each(NASTY)('products: %j changes nothing and leaks nothing', async (text) => {
    const found = await listProducts(text);
    expect(found.every((p) => p.shop_id === 'shop1')).toBe(true);
    expect(count('products')).toBe(3);
  });

  it.each(NASTY)('bills: %j does not throw or drop data', async (text) => {
    await expect(listBills(text)).resolves.toBeDefined();
    expect(count('shops')).toBe(2);
  });

  it('"%" finds only the customer that has a % in the name', async () => {
    expect((await listCustomers('%')).map((c) => c.id)).toEqual(['c2']);
  });

  it('"_" finds only the product that has an underscore', async () => {
    expect((await listProducts('_')).map((p) => p.id)).toEqual(['p2']);
  });

  it('never returns another shop’s rows', async () => {
    expect((await listCustomers('Ahmed')).map((c) => c.id)).toEqual(['c1']);
    expect((await listProducts('Ata')).map((p) => p.id)).toEqual(['p1']);
  });
});
