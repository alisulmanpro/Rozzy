import { V5_SQL } from '@/data/db/schema';
import type { Migration } from '@/data/db/migrations/types';

/**
 * v4 -> v5 (Task 17/20): cloud sync parts. Two new tables and triggers; no existing table is touched, so no rows move.
 * Sync is off until the shopkeeper turns it on (then existing data is queued once, see data/sync/syncEngine.ts).
 */
export const migration005: Migration = {
  version: 5,
  name: 'sync_outbox',
  rebuildsTables: false,
  async up(db) {
    await db.execAsync(V5_SQL);
  },
};
