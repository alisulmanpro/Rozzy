import { getDatabase } from './database';
import { writeTransaction } from './writeQueue';
import { waitForSync } from '@/data/sync/engine';
import { clearActiveShopCache } from '@/data/repositories/shopRepository';

type Row = Record<string, unknown>;
const PAGE_SIZE = 50;
// Children before parents: keep SQLite foreign-key enforcement enabled.
const DELETE_ORDER = [
  'bill_payments', 'stock_movements', 'bill_items', 'customer_ledger', 'cart_drafts',
  'bills', 'customers', 'products', 'app_settings', 'device_settings', 'google_accounts', 'shops',
  'app_events', 'account_profile', 'sync_outbox', 'sync_applying', 'sync_meta', 'sync_config',
];

function devOnly() {
  if (!__DEV__) throw new Error('Developer tools are unavailable.');
}

export async function listDatabaseTables(): Promise<string[]> {
  devOnly();
  const db = await getDatabase();
  const tables = await db.getAllAsync<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  );
  return tables.map((table) => table.name);
}

export async function readDatabaseRows(table: string, page: number): Promise<{ rows: Row[]; total: number }> {
  devOnly();
  if (!(await listDatabaseTables()).includes(table)) throw new Error('Table not found.');
  const db = await getDatabase();
  // SQLite identifiers cannot be parameters; whitelist from sqlite_master and quote safely.
  const name = `"${table.replace(/"/g, '""')}"`;
  const total = await db.getFirstAsync<{ count: number }>(`SELECT COUNT(*) AS count FROM ${name}`);
  const rows = await db.getAllAsync<Row>(`SELECT * FROM ${name} LIMIT ? OFFSET ?`, PAGE_SIZE, Math.max(0, Math.floor(page)) * PAGE_SIZE);
  return { rows, total: total?.count ?? 0 };
}

export async function flushLocalDatabase(): Promise<void> {
  devOnly();
  await wipeLocalData();
}

/** Every local row. Used by Delete Account (cloud sync must be off first). */
export async function wipeLocalData(): Promise<void> {
  await waitForSync();
  const db = await getDatabase();
  await writeTransaction(db, async () => {
    const enabled = await db.getFirstAsync<{ value: string }>("SELECT value FROM sync_config WHERE key = 'enabled'");
    if (enabled?.value === '1') throw new Error('Pehle cloud sync disable karein.');
    const existing = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'",
    );
    if (existing.some(({ name }) => !DELETE_ORDER.includes(name))) {
      throw new Error('Database schema badal gaya hai; flush update karna hoga.');
    }
    for (const table of DELETE_ORDER) {
      if (existing.some(({ name }) => name === table)) await db.runAsync(`DELETE FROM "${table}"`);
    }
  });
  clearActiveShopCache();
}
