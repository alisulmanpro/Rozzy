import { INITIAL_SCHEMA_SQL, V6_SQL } from '@/data/db/schema';
import { getDatabase } from '@/data/db/database';
import { flushLocalDatabase, listDatabaseTables, readDatabaseRows } from '@/data/db/developerDatabase';
import { createShop, getActiveShop } from '@/data/repositories/shopRepository';
import { createExpoDbAdapter, openMemoryDb } from './helpers/sqlite';

jest.mock('expo-crypto', () => ({ randomUUID: () => require('crypto').randomUUID() }));
jest.mock('@/data/db/database', () => ({ getDatabase: jest.fn() }));
jest.mock('@/data/sync/engine', () => ({ waitForSync: jest.fn(async () => {}) }));

let raw: ReturnType<typeof openMemoryDb>;
beforeEach(() => {
  raw = openMemoryDb();
  raw.exec(INITIAL_SCHEMA_SQL);
  (getDatabase as jest.Mock).mockResolvedValue(createExpoDbAdapter(raw));
});
afterEach(() => raw.close());

test('lists tables and reads rows with pagination; rejects invalid table names', async () => {
  await createShop({ name: 'Ali Store' });
  expect(await listDatabaseTables()).toContain('shops');
  expect((await readDatabaseRows('shops', 0)).rows[0]).toMatchObject({ name: 'Ali Store' });
  expect((await readDatabaseRows('shops', 1)).rows).toHaveLength(0);
  await expect(readDatabaseRows('shops; DROP TABLE shops', 0)).rejects.toThrow('Table not found');
});

test('flush clears related data and cached shop while preserving the schema', async () => {
  const shop = await createShop({ name: 'Ali Store' });
  raw.prepare("INSERT INTO products (id, shop_id, name, unit, price_paisa, created_at, updated_at) VALUES ('p1', ?, 'Cheeni', 'kg', 100, 'now', 'now')").run(shop.id);
  expect(await getActiveShop()).not.toBeNull();
  await flushLocalDatabase();
  expect((await readDatabaseRows('shops', 0)).total).toBe(0);
  expect((await readDatabaseRows('products', 0)).total).toBe(0);
  expect(await getActiveShop()).toBeNull();
  expect(await listDatabaseTables()).toContain('bills');
});

test('flush also clears Google account links from the voice billing login', async () => {
  raw.exec(V6_SQL);
  await createShop({ name: 'Ali Store' }, 'google-123');
  await flushLocalDatabase();
  expect((await readDatabaseRows('google_accounts', 0)).total).toBe(0);
  expect((await readDatabaseRows('shops', 0)).total).toBe(0);
});

test('flush refuses to delete anything when cloud sync is enabled', async () => {
  await createShop({ name: 'Ali Store' });
  raw.exec("INSERT INTO sync_config (key, value) VALUES ('enabled', '1')");
  await expect(flushLocalDatabase()).rejects.toThrow('cloud sync disable');
  expect((await readDatabaseRows('shops', 0)).total).toBe(1);
});
