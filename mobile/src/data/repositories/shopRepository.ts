import { randomUUID } from 'expo-crypto';

import { getDatabase } from '@/data/db/database';
import { enqueueWrite, writeTransaction } from '@/data/db/writeQueue';
import type { Shop, CreateShopInput } from '@/domain/records';
export type { Shop, CreateShopInput } from '@/domain/records';

const ACTIVE_SHOP_SETTING = 'active_shop_id';
const SESSION_SETTING = 'session_active';

export async function createShop(
  input: CreateShopInput,
  googleAccountId?: string,
): Promise<Shop> {
  if (googleAccountId !== undefined && !googleAccountId.trim()) {
    throw new Error('Invalid Google account.');
  }
  clearActiveShopCache();
  const name = input.name.trim();

  if (!name) {
    throw new Error('Shop name is required.');
  }

  const db = await getDatabase();
  const id = input.id ?? randomUUID();
  const now = new Date().toISOString();

  await writeTransaction(db, async () => {
    await db.runAsync(
      `INSERT INTO shops (
        id, name, city, language, bill_footer, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      name,
      input.city?.trim() || null,
      input.language?.trim() || 'Roman Urdu',
      input.billFooter?.trim() || null,
      now,
      now,
    );

    if (googleAccountId !== undefined) {
      await db.runAsync(
        `INSERT INTO google_accounts (
          account_id, shop_id, created_at
        ) VALUES (?, ?, ?)`,
        googleAccountId,
        id,
        now,
      );
    }

    await db.runAsync(
      `INSERT OR REPLACE INTO device_settings (
        setting_key, setting_value, updated_at
      ) VALUES (?, ?, ?), (?, '1', ?)`,
      ACTIVE_SHOP_SETTING,
      id,
      now,
      SESSION_SETTING,
      now,
    );
  });

  clearActiveShopCache();

  const shop = await db.getFirstAsync<Shop>(
    'SELECT * FROM shops WHERE id = ?',
    id,
  );

  if (!shop) {
    throw new Error('Shop was saved but could not be retrieved.');
  }

  return shop;
}

/**
 * Second phone joining a shop from the cloud (Task 17): the shop gets the SAME id, so synced records fit.
 * It starts empty (the shop's products and bills come with the first sync, so the catalogue is not seeded here).
 */
export async function adoptSyncedShop(input: { id: string; name: string }): Promise<Shop> {
  clearActiveShopCache();
  const db = await getDatabase();
  const now = new Date().toISOString();
  await writeTransaction(db, async () => {
    await db.runAsync(
      'INSERT OR IGNORE INTO shops (id, name, language, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      input.id, input.name, 'Roman Urdu', now, now,
    );
    await db.runAsync(
      `INSERT OR REPLACE INTO device_settings (setting_key, setting_value, updated_at) VALUES (?, ?, ?), (?, '1', ?)`,
      ACTIVE_SHOP_SETTING, input.id, now, SESSION_SETTING, now,
    );
  });
  clearActiveShopCache();
  const shop = await db.getFirstAsync<Shop>('SELECT * FROM shops WHERE id = ?', input.id);
  if (!shop) throw new Error('Shop could not be opened.');
  return shop;
}

/** The shop this phone uses, logged in or not. Logout never forgets it (B16). */
export async function getSavedShop(): Promise<Shop | null> {
  const db = await getDatabase();

  const setting = await db.getFirstAsync<{ setting_value: string }>(
    'SELECT setting_value FROM device_settings WHERE setting_key = ?',
    ACTIVE_SHOP_SETTING,
  );

  if (!setting) {
    return null;
  }

  const shop = await db.getFirstAsync<Shop>(
    'SELECT * FROM shops WHERE id = ?',
    setting.setting_value,
  );

  if (!shop) {
    await enqueueWrite(() => db.runAsync(
      'DELETE FROM device_settings WHERE setting_key = ?',
      ACTIVE_SHOP_SETTING,
    ));

    return null;
  }

  return shop;
}

// Task 7: the active shop is read from the database once and kept here. Every repository asks for it on
// every call, so without this each query cost two more. Anything that changes the session clears it.
let activeShopCache: { db: object; shop: Shop | null } | null = null;

export function clearActiveShopCache() {
  activeShopCache = null;
}

/** The shop of the logged-in session, or null after logout. */
export async function getActiveShop(): Promise<Shop | null> {
  const db = await getDatabase();

  if (activeShopCache && activeShopCache.db === db) {
    return activeShopCache.shop;
  }

  const shop = await readActiveShop(db);
  activeShopCache = { db, shop };
  return shop;
}

/** The active shop's id, or an error when nobody is logged in. */
export async function requireActiveShopId(): Promise<string> {
  const shop = await getActiveShop();

  if (!shop) {
    throw new Error('No active shop found. Please complete shop setup.');
  }

  return shop.id;
}

async function readActiveShop(db: Awaited<ReturnType<typeof getDatabase>>): Promise<Shop | null> {

  const session = await db.getFirstAsync<{ setting_value: string }>(
    'SELECT setting_value FROM device_settings WHERE setting_key = ?',
    SESSION_SETTING,
  );

  // No row = a phone from before Task 6, which was logged in.
  if (session?.setting_value === '0') {
    return null;
  }

  return getSavedShop();
}

async function writeSession(active: boolean): Promise<void> {
  clearActiveShopCache();
  const db = await getDatabase();
  await enqueueWrite(() => db.runAsync(
    `INSERT OR REPLACE INTO device_settings (setting_key, setting_value, updated_at)
     VALUES (?, ?, ?)`,
    SESSION_SETTING,
    active ? '1' : '0',
    new Date().toISOString(),
  ));
  clearActiveShopCache();
}

/**
 * Logout: closes the session only. The shop, its bills, customers and the cart draft stay on the phone,
 * and the next login opens the same shop.
 */
export async function endSession(): Promise<void> {
  await writeSession(false);
}

/**
 * Login: opens the saved shop again. Returns null when this phone has no shop yet (go to shop setup).
 * A phone that lost its pointer with the old logout gets back the shop that has the most bills.
 */
export async function startSession(): Promise<Shop | null> {
  const db = await getDatabase();
  let shop = await getSavedShop();

  if (!shop) {
    shop = await db.getFirstAsync<Shop>(
      `SELECT s.* FROM shops s
       LEFT JOIN bills b ON b.shop_id = s.id
       GROUP BY s.id
       ORDER BY COUNT(b.id) DESC, s.created_at ASC
       LIMIT 1`,
    );

    if (shop) {
      await setActiveShop(shop.id);
    }
  }

  if (shop) {
    await writeSession(true);
  }

  return shop;
}

export async function startGoogleSession(
  accountId: string,
): Promise<Shop | null> {
  if (!accountId.trim()) {
    throw new Error('Invalid Google account.');
  }

  clearActiveShopCache();
  const db = await getDatabase();

  const shop = await writeTransaction(db, async () => {
    const ownedShop = await db.getFirstAsync<Shop>(
      `SELECT s.* FROM shops s
       INNER JOIN google_accounts a ON a.shop_id = s.id
       WHERE a.account_id = ?`,
      accountId,
    );

    const now = new Date().toISOString();

    if (!ownedShop) {
      await db.runAsync(
        `INSERT OR REPLACE INTO device_settings
         (setting_key, setting_value, updated_at)
         VALUES (?, '0', ?)`,
        SESSION_SETTING,
        now,
      );

      return null;
    }

    await db.runAsync(
      `INSERT OR REPLACE INTO device_settings
       (setting_key, setting_value, updated_at)
       VALUES (?, ?, ?), (?, '1', ?)`,
      ACTIVE_SHOP_SETTING,
      ownedShop.id,
      now,
      SESSION_SETTING,
      now,
    );

    return ownedShop;
  });

  clearActiveShopCache();
  return shop;
}

export async function setActiveShop(shopId: string): Promise<void> {
  clearActiveShopCache();
  const db = await getDatabase();

  const shop = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM shops WHERE id = ?',
    shopId,
  );

  if (!shop) {
    throw new Error('Shop not found.');
  }

  await enqueueWrite(() => db.runAsync(
    `INSERT OR REPLACE INTO device_settings (
      setting_key, setting_value, updated_at
    ) VALUES (?, ?, ?)`,
    ACTIVE_SHOP_SETTING,
    shopId,
    new Date().toISOString(),
  ));
  clearActiveShopCache();
}

export async function updateShopLanguage(
  shopId: string,
  language: string,
): Promise<void> {
  clearActiveShopCache();
  const db = await getDatabase();
  await enqueueWrite(() => db.runAsync(
    `UPDATE shops SET language = ?, updated_at = ? WHERE id = ?`,
    language.trim(),
    new Date().toISOString(),
    shopId,
  ));
  clearActiveShopCache();
}

export async function updateShopName(shopId: string, name: string): Promise<void> {
  if (!name.trim()) {
    throw new Error('Shop name is required.');
  }
  clearActiveShopCache();
  const db = await getDatabase();
  await enqueueWrite(() => db.runAsync(
    `UPDATE shops SET name = ?, updated_at = ? WHERE id = ?`,
    name.trim(),
    new Date().toISOString(),
    shopId,
  ));
  clearActiveShopCache();
}
