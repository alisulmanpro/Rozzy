/** Old schemas for migration tests, made from the current one by taking out what later versions added. */
import { INITIAL_SCHEMA_SQL, V4_SQL, V5_SQL } from '@/data/db/schema';

/** The schema as it was at v3 (before Task 6). */
export function schemaAtV3(): string {
  const v4Columns = '  client_bill_id TEXT,\n  cancelled_at TEXT,\n  cancel_reason TEXT,\n';
  if (!INITIAL_SCHEMA_SQL.includes(v4Columns) || !INITIAL_SCHEMA_SQL.includes(V4_SQL)) {
    throw new Error('Test setup: v4 parts not found in the schema.');
  }
  return INITIAL_SCHEMA_SQL.replace(v4Columns, '').replace(V4_SQL, '').replace(V5_SQL, '');
}
