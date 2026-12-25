/**
 * Migration runner (Task 6/20).
 *
 * - A fresh install (user_version 0) gets INITIAL_SCHEMA_SQL, which is always the latest schema.
 * - An old database runs every step in MIGRATIONS above its version, in order.
 * - Each step runs in its own transaction, then `PRAGMA foreign_key_check` must find nothing,
 *   then user_version is set. A failed step rolls back and leaves the database at the step before.
 * - Before the first step, `backup` gets a chance to copy the database (the app writes rozzy.backup.db).
 */
import { DATABASE_VERSION, INITIAL_SCHEMA_SQL } from '@/data/db/schema';
import { migration002 } from '@/data/db/migrations/002_stock_movements';
import { migration003 } from '@/data/db/migrations/003_milli_units';
import { migration004 } from '@/data/db/migrations/004_safe_writes';
import { migration005 } from '@/data/db/migrations/005_sync';
import { migration006 } from '@/data/db/migrations/006_google_accounts';
import { migration007 } from '@/data/db/migrations/007_profile_events';
import type { Migration, MigrationDb } from '@/data/db/migrations/types';

export type { Migration, MigrationDb } from '@/data/db/migrations/types';

export const MIGRATIONS: readonly Migration[] = [migration002, migration003, migration004, migration005, migration006, migration007];

export type MigrateOptions = {
  /** Copies the database before an upgrade. Not called for a fresh install or when nothing to do. */
  backup?: (fromVersion: number) => Promise<void>;
};

type ForeignKeyProblem = { table: string; rowid: number; parent: string };

async function checkForeignKeys(db: MigrationDb, step: string): Promise<void> {
  const problems = await db.getAllAsync<ForeignKeyProblem>('PRAGMA foreign_key_check;');

  if (problems.length > 0) {
    const first = problems[0];
    throw new Error(
      `Migration ${step}: ${problems.length} foreign key problem(s), first in ${first.table} row ${first.rowid} -> ${first.parent}.`,
    );
  }
}

export async function migrateDatabase(db: MigrationDb, options: MigrateOptions = {}): Promise<void> {
  await db.execAsync('PRAGMA journal_mode = WAL;');
  await db.execAsync('PRAGMA foreign_keys = ON;');

  const versionResult = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version;');
  const currentVersion = versionResult?.user_version ?? 0;

  if (currentVersion > DATABASE_VERSION) {
    throw new Error(
      `Database version ${currentVersion} is newer than supported version ${DATABASE_VERSION}.`,
    );
  }

  if (currentVersion === DATABASE_VERSION) {
    return;
  }

  if (currentVersion === 0) {
    await db.withTransactionAsync(async () => {
      await db.execAsync(INITIAL_SCHEMA_SQL);
      await db.execAsync(`PRAGMA user_version = ${DATABASE_VERSION};`);
    });
    return;
  }

  const steps = MIGRATIONS.filter((m) => m.version > currentVersion);

  if (steps.length === 0 || steps[steps.length - 1].version !== DATABASE_VERSION) {
    throw new Error(`No migration path from version ${currentVersion} to ${DATABASE_VERSION}.`);
  }

  await options.backup?.(currentVersion);

  for (const step of steps) {
    const label = `${String(step.version).padStart(3, '0')}_${step.name}`;

    // PRAGMA foreign_keys is a no-op inside a transaction, so it is switched off before
    // the step (table rebuilds would break child foreign keys) and on again after it.
    if (step.rebuildsTables) {
      await db.execAsync('PRAGMA foreign_keys = OFF;');
    }

    try {
      await db.withTransactionAsync(async () => {
        await step.up(db);
        await checkForeignKeys(db, label);
        await db.execAsync(`PRAGMA user_version = ${step.version};`);
      });
    } finally {
      if (step.rebuildsTables) {
        await db.execAsync('PRAGMA foreign_keys = ON;');
      }
    }
  }
}
