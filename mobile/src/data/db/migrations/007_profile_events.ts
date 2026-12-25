import { V7_SQL } from '@/data/db/schema';
import type { Migration } from '@/data/db/migrations/types';

export const migration007: Migration = {
  version: 7,
  name: 'profile_events',
  rebuildsTables: false,
  async up(db) {
    await db.execAsync(V7_SQL);
  },
};
