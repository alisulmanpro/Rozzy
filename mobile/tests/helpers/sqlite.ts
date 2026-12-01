/**
 * SQLite helpers for tests.
 *
 * The app uses expo-sqlite (native), which does not exist in Jest. Node 22 ships a
 * built-in `node:sqlite`, so the database tests run the real schema and real
 * migration code against an in-memory Node SQLite instead.
 *
 * `node:sqlite` is loaded with process.getBuiltinModule because Jest's resolver
 * cannot always resolve prefix-only built-ins like `node:sqlite` through require().
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type RawDb = any;

export function openMemoryDb(): RawDb {
  const sqlite = process.getBuiltinModule('node:sqlite') as {
    DatabaseSync: new (path: string) => RawDb;
  };
  const rawDb = new sqlite.DatabaseSync(':memory:');
  rawDb.exec('PRAGMA foreign_keys = ON;');
  return rawDb;
}

/** Wraps a node:sqlite database so it looks like the expo-sqlite async API. */
export function createExpoDbAdapter(rawDb: RawDb) {
  return {
    execAsync: async (sql: string) => {
      rawDb.exec(sql);
    },
    runAsync: async (sql: string, ...params: unknown[]) => {
      const stmt = rawDb.prepare(sql);
      const result = stmt.run(...params);
      return {
        changes: Number(result.changes),
        lastInsertRowId: Number(result.lastInsertRowid),
      };
    },
    getFirstAsync: async <T>(sql: string, ...params: unknown[]) => {
      const stmt = rawDb.prepare(sql);
      const row = stmt.get(...params);
      return (row ?? null) as T | null;
    },
    getAllAsync: async <T>(sql: string, ...params: unknown[]) => {
      const stmt = rawDb.prepare(sql);
      const rows = stmt.all(...params);
      return rows as T[];
    },
    withTransactionAsync: async (action: () => Promise<void>) => {
      rawDb.exec('BEGIN IMMEDIATE;');
      try {
        await action();
        rawDb.exec('COMMIT;');
      } catch (err) {
        rawDb.exec('ROLLBACK;');
        throw err;
      }
    },
  };
}
