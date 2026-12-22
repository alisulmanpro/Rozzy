import { V6_SQL } from '@/data/db/schema';
import type { Migration } from '@/data/db/migrations/types';

export const migration006: Migration = {
  version: 6,
  name: 'google_accounts',
  rebuildsTables: false,
  async up(db) {
    await db.execAsync(V6_SQL);
  },
};
