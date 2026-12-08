/**
 * The Bill screen's cart, saved in SQLite while the shopkeeper works, so it comes
 * back after the app is killed (Task 6). One draft per shop. createBill deletes it in
 * the same transaction that saves the bill.
 */
import { getDatabase } from '@/data/db/database';
import { enqueueWrite } from '@/data/db/writeQueue';
import { getActiveShop } from '@/data/repositories/shopRepository';

/** Bump when the shape of the payload changes; an old draft is then ignored, not misread. */
export const CART_DRAFT_VERSION = 1;

type StoredDraft<T> = { version: number; data: T };

export async function saveCartDraft<T>(data: T): Promise<void> {
  const shop = await getActiveShop();
  if (!shop) return;

  const db = await getDatabase();
  const payload: StoredDraft<T> = { version: CART_DRAFT_VERSION, data };

  await enqueueWrite(() =>
    db.runAsync(
      `INSERT OR REPLACE INTO cart_drafts (shop_id, payload_json, updated_at) VALUES (?, ?, ?)`,
      shop.id,
      JSON.stringify(payload),
      new Date().toISOString(),
    ),
  );
}

export async function loadCartDraft<T>(): Promise<T | null> {
  const shop = await getActiveShop();
  if (!shop) return null;

  const db = await getDatabase();
  const row = await db.getFirstAsync<{ payload_json: string }>(
    'SELECT payload_json FROM cart_drafts WHERE shop_id = ?',
    shop.id,
  );

  if (!row) return null;

  try {
    const stored = JSON.parse(row.payload_json) as StoredDraft<T>;
    return stored.version === CART_DRAFT_VERSION ? stored.data : null;
  } catch {
    return null;
  }
}

export async function clearCartDraft(): Promise<void> {
  const shop = await getActiveShop();
  if (!shop) return;

  const db = await getDatabase();
  await enqueueWrite(() => db.runAsync('DELETE FROM cart_drafts WHERE shop_id = ?', shop.id));
}
