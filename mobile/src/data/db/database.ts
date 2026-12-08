import {
  backupDatabaseAsync,
  openDatabaseAsync,
  type SQLiteDatabase,
} from 'expo-sqlite';

import { migrateDatabase } from '@/data/db/migrations';

const DATABASE_NAME = 'rozzy.db';
/** A copy taken just before an upgrade. If a migration ever breaks a phone, the data is still here. */
export const BACKUP_DATABASE_NAME = 'rozzy.backup.db';

let databasePromise: Promise<SQLiteDatabase> | null = null;

async function backupBeforeMigration(db: SQLiteDatabase): Promise<void> {
  const backup = await openDatabaseAsync(BACKUP_DATABASE_NAME);

  try {
    await backupDatabaseAsync({ sourceDatabase: db, destDatabase: backup });
  } finally {
    await backup.closeAsync();
  }
}

export function getDatabase(): Promise<SQLiteDatabase> {
  if (!databasePromise) {
    databasePromise = (async () => {
      const db = await openDatabaseAsync(DATABASE_NAME);

      try {
        await migrateDatabase(db, { backup: () => backupBeforeMigration(db) });
        return db;
      } catch (error) {
        await db.closeAsync();
        throw error;
      }
    })().catch((error: unknown) => {
      databasePromise = null;
      throw error;
    });
  }

  return databasePromise;
}
