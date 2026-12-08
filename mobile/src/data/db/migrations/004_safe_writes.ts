import { V4_SQL } from '@/data/db/schema';
import type { Migration } from '@/data/db/migrations/types';

/**
 * v3 -> v4 (Task 6/20):
 * - bills.client_bill_id + UNIQUE: a double tap on Save makes one bill, not two (B14)
 * - bills.cancelled_at / cancel_reason: bill cancel (D4)
 * - bill_payments: which payment paid which bill, so a payment updates the bill (B15)
 * - cart_drafts: the cart comes back after the app is killed
 * - indexes for customer bills and ledger by bill
 * ADD COLUMN keeps every row, so no table is rebuilt.
 */
export const migration004: Migration = {
  version: 4,
  name: 'safe_writes',
  rebuildsTables: false,
  async up(db) {
    await db.execAsync(`
      ALTER TABLE bills ADD COLUMN client_bill_id TEXT;
      ALTER TABLE bills ADD COLUMN cancelled_at TEXT;
      ALTER TABLE bills ADD COLUMN cancel_reason TEXT;
      ${V4_SQL}
    `);
  },
};
