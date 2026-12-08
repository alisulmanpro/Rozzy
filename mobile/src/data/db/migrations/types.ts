import type { SQLiteDatabase } from 'expo-sqlite';

export type MigrationDb = Pick<
  SQLiteDatabase,
  'execAsync' | 'runAsync' | 'getFirstAsync' | 'getAllAsync' | 'withTransactionAsync'
>;

export type Migration = {
  /** user_version after this step. Step N moves the database from N - 1 to N. */
  version: number;
  name: string;
  /** Rebuilds tables (CREATE new, copy, DROP old): foreign keys must be OFF while it runs. */
  rebuildsTables: boolean;
  up(db: MigrationDb): Promise<void>;
};
