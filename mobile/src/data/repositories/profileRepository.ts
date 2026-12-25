/**
 * Offline-first profile: a change and its event are written in one transaction,
 * so there is never one without the other.
 */
import type { AccountProfile, LocalProfile, ProfileEvent, StoredEvent } from '@/domain/account';
import { getDatabase } from '@/data/db/database';
import { enqueueWrite, writeTransaction } from '@/data/db/writeQueue';
import { clearActiveShopCache } from '@/data/repositories/shopRepository';

type ProfileRow = { email: string | null; full_name: string; avatar_url: string | null; photo_uri: string | null };

export async function getLocalProfile(accountId: string): Promise<LocalProfile> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<ProfileRow>(
    'SELECT email, full_name, avatar_url, photo_uri FROM account_profile WHERE account_id = ?',
    accountId,
  );
  const count = await db.getFirstAsync<{ n: number }>('SELECT COUNT(*) AS n FROM app_events WHERE account_id = ?', accountId);
  return {
    email: row?.email ?? null,
    fullName: row?.full_name ?? '',
    photoUrl: row?.photo_uri ?? row?.avatar_url ?? null,
    pending: count?.n ?? 0,
  };
}

/** Saves what the cloud says, without undoing a name change that is still waiting to be sent. */
export async function cacheProfile(accountId: string, profile: AccountProfile): Promise<void> {
  const db = await getDatabase();
  await enqueueWrite(() =>
    db.runAsync(
      `INSERT INTO account_profile (account_id, email, full_name, avatar_url, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (account_id) DO UPDATE SET
         email = COALESCE(excluded.email, email),
         full_name = CASE
           WHEN EXISTS (SELECT 1 FROM app_events e WHERE e.account_id = excluded.account_id AND e.type = 'profile.name')
           THEN full_name ELSE excluded.full_name END,
         avatar_url = excluded.avatar_url,
         updated_at = excluded.updated_at`,
      accountId,
      profile.email,
      profile.fullName,
      profile.photoUrl,
      new Date().toISOString(),
    ),
  );
}

export async function saveProfileChanges(accountId: string, changes: ProfileEvent[]): Promise<void> {
  if (!changes.length) return;
  const db = await getDatabase();
  const now = new Date().toISOString();
  await writeTransaction(db, async () => {
    await db.runAsync('INSERT OR IGNORE INTO account_profile (account_id, updated_at) VALUES (?, ?)', accountId, now);
    for (const change of changes) {
      if (change.type === 'profile.name') {
        await db.runAsync('UPDATE account_profile SET full_name = ?, updated_at = ? WHERE account_id = ?', change.payload.fullName, now, accountId);
      } else if (change.type === 'profile.photo') {
        await db.runAsync('UPDATE account_profile SET photo_uri = ?, updated_at = ? WHERE account_id = ?', change.payload.uri, now, accountId);
      } else {
        await db.runAsync('UPDATE shops SET name = ?, updated_at = ? WHERE id = ?', change.payload.name, now, change.payload.shopId);
      }
      // replacing gives a new id, so finishing an older send cannot delete this newer change
      await db.runAsync(
        'INSERT OR REPLACE INTO app_events (account_id, type, payload, created_at) VALUES (?, ?, ?, ?)',
        accountId,
        change.type,
        JSON.stringify(change.payload),
        now,
      );
    }
  });
  clearActiveShopCache();
}

export async function listEvents(accountId: string): Promise<StoredEvent[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{ id: number; type: string; payload: string }>(
    'SELECT id, type, payload FROM app_events WHERE account_id = ? ORDER BY id',
    accountId,
  );
  return rows.map((r) => ({ id: r.id, accountId, type: r.type, payload: JSON.parse(r.payload) }) as StoredEvent);
}

export async function removeEvent(id: number): Promise<void> {
  const db = await getDatabase();
  await enqueueWrite(() => db.runAsync('DELETE FROM app_events WHERE id = ?', id));
}

export async function markEventFailed(id: number, error: string): Promise<void> {
  const db = await getDatabase();
  await enqueueWrite(() => db.runAsync('UPDATE app_events SET attempts = attempts + 1, last_error = ? WHERE id = ?', error, id));
}
