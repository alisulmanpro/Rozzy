/**
 * Task 17: the sync engine. push() sends what changed here, pull() brings what changed on other phones.
 * Both are safe to repeat (the server ignores a copy it already has; a pulled copy is written only once).
 */
import type { MigrationDb as Db } from '@/data/db/migrations/types';
import { writeTransaction } from '@/data/db/writeQueue';

import { applyRecord, buildRecord, type PulledRecord, type SyncRecord } from './records';

export interface SyncApi {
  push(token: string, records: SyncRecord[]): Promise<{ stored: number; ignored: number }>;
  pull(token: string, since: number, limit: number): Promise<{ records: PulledRecord[]; next: number; more: boolean }>;
}

export type SyncResult = { pushed: number; pulled: number };
export type SyncSettings = { enabled: boolean; shopId: string | null; cursor: number; lastSync: string | null; deviceCode: string | null };

const BATCH = 100;
const MAX_ROUNDS = 200;    // a safety stop, 200 x 100 records per sync

export async function getConfig(db: Db, key: string): Promise<string | null> {
  const row = await db.getFirstAsync<{ value: string }>('SELECT value FROM sync_config WHERE key = ?', key);
  return row?.value ?? null;
}

export async function setConfig(db: Db, key: string, value: string | null): Promise<void> {
  if (value === null) await db.runAsync('DELETE FROM sync_config WHERE key = ?', key);
  else await db.runAsync('INSERT OR REPLACE INTO sync_config (key, value) VALUES (?, ?)', key, value);
}

export async function readSettings(db: Db): Promise<SyncSettings> {
  return {
    enabled: (await getConfig(db, 'enabled')) === '1',
    shopId: await getConfig(db, 'shop_id'),
    deviceCode: await getConfig(db, 'device_code'),
    cursor: Number((await getConfig(db, 'cursor')) ?? 0),
    lastSync: await getConfig(db, 'last_sync'),
  };
}

/** Puts everything that already exists into the outbox once, parents before children. */
export async function queueExistingData(db: Db, shopId: string): Promise<void> {
  await db.runAsync('DELETE FROM sync_outbox');
  const tables: [string, string][] = [
    ['customers', 'customer'], ['products', 'product'], ['bills', 'bill'],
    ['customer_ledger', 'customer_ledger'], ['bill_payments', 'bill_payment'], ['stock_movements', 'stock_movement'],
  ];
  for (const [table, entity] of tables) {
    await db.runAsync(`INSERT INTO sync_outbox (entity, entity_id) SELECT ?, id FROM ${table} WHERE shop_id = ? ORDER BY rowid`, entity, shopId);
  }
  await db.runAsync(
    `INSERT OR IGNORE INTO sync_meta (entity, entity_id, edited_at) SELECT 'product', id, updated_at FROM products WHERE shop_id = ?`, shopId);
  await db.runAsync(
    `INSERT OR IGNORE INTO sync_meta (entity, entity_id, edited_at) SELECT 'customer', id, updated_at FROM customers WHERE shop_id = ?`, shopId);
}

export async function pendingCount(db: Db): Promise<number> {
  const r = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM sync_outbox');
  return r?.n ?? 0;
}

async function pushAll(db: Db, api: SyncApi, token: string, shopId: string): Promise<number> {
  let sent = 0;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const batch = await db.getAllAsync<{ seq: number; entity: string; entity_id: string }>(
      'SELECT seq, entity, entity_id FROM sync_outbox ORDER BY seq LIMIT ?', BATCH);
    if (batch.length === 0) return sent;

    // the same thing edited three times is sent once: the newest state is read now
    const unique = new Map<string, { entity: string; id: string }>();
    for (const b of batch) unique.set(`${b.entity}:${b.entity_id}`, { entity: b.entity, id: b.entity_id });
    const records: SyncRecord[] = [];
    for (const { entity, id } of unique.values()) {
      const rec = await buildRecord(db, shopId, entity, id);
      if (rec) records.push(rec);
    }
    if (records.length > 0) await api.push(token, records);
    // remove only what was sent. A change made while sending has a higher seq and stays for the next round
    await db.runAsync('DELETE FROM sync_outbox WHERE seq <= ?', batch[batch.length - 1].seq);
    sent += records.length;
  }
  return sent;
}

async function pullAll(db: Db, api: SyncApi, token: string, shopId: string): Promise<number> {
  let applied = 0;
  let cursor = Number((await getConfig(db, 'cursor')) ?? 0);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const page = await api.pull(token, cursor, BATCH);
    if (page.records.length > 0) {
      // one transaction per page: all of it or none of it, and the cursor moves with it
      await writeTransaction(db, async () => {
        await db.runAsync('INSERT INTO sync_applying (flag) VALUES (1)');
        try {
          for (const rec of page.records) await applyRecord(db, shopId, rec);
        } finally {
          await db.runAsync('DELETE FROM sync_applying');
        }
        await setConfig(db, 'cursor', String(page.next));
      });
      applied += page.records.length;
    }
    cursor = page.next;
    if (!page.more) return applied;
  }
  return applied;
}

let running: Promise<SyncResult> | null = null;

/** Wait for an in-flight sync before a developer reset. */
export async function waitForSync(): Promise<void> {
  if (running) await running.catch(() => undefined);
}

/** Push, then pull. One sync at a time: a second call waits for the running one. */
/** The shop token is not kept in the database: the caller reads it from secure storage and passes it in. */
export function syncNow(db: Db, api: SyncApi, token: string): Promise<SyncResult> {
  if (running) return running;
  running = (async () => {
    try {
      const s = await readSettings(db);
      if (!s.enabled || !token || !s.shopId) throw new Error('Cloud backup band hai.');
      const pushed = await pushAll(db, api, token, s.shopId);
      const pulled = await pullAll(db, api, token, s.shopId);
      await setConfig(db, 'last_sync', new Date().toISOString());
      return { pushed, pulled };
    } finally {
      running = null;
    }
  })();
  return running;
}

/** Turns sync on for this phone. `existingData`: queue what is already here (the phone that created the shop). */
export async function startSyncing(db: Db, input: { shopId: string; existingData: boolean; deviceCode?: string }): Promise<void> {
  await writeTransaction(db, async () => {
    await setConfig(db, 'shop_id', input.shopId);
    await setConfig(db, 'cursor', '0');
    if (input.deviceCode) await setConfig(db, 'device_code', input.deviceCode);
    await setConfig(db, 'enabled', '1');
    if (input.existingData) await queueExistingData(db, input.shopId);
  });
}

/** Turns sync off. Local data stays; the outbox is dropped. */
export async function stopSyncing(db: Db): Promise<void> {
  await writeTransaction(db, async () => {
    await setConfig(db, 'enabled', '0');
    await db.runAsync('DELETE FROM sync_outbox');
  });
}
