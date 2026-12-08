/**
 * Migration v2 -> v3: REAL quantities and stock become INTEGER milli-units.
 * Runs the real migration code on a populated v2 database.
 */
import { migrateDatabase } from '@/core/database/migrations';
import { DATABASE_VERSION } from '@/core/database/schema';

import { schemaAtV3 } from './helpers/schemas';
import { createExpoDbAdapter, openMemoryDb } from './helpers/sqlite';

// The v2 schema is the v3 schema with the three REAL-quantity tables written the old way.
function buildV2Schema(): string {
  const replacements: [string, string][] = [
    [
      'stock_milli INTEGER NOT NULL DEFAULT 0,',
      'stock_quantity REAL NOT NULL DEFAULT 0,',
    ],
    [
      'low_stock_milli INTEGER NOT NULL DEFAULT 0 CHECK (low_stock_milli >= 0),',
      'low_stock_threshold REAL NOT NULL DEFAULT 0 CHECK (low_stock_threshold >= 0),',
    ],
    [
      'quantity_milli INTEGER NOT NULL CHECK (quantity_milli > 0),',
      'quantity REAL NOT NULL CHECK (quantity > 0),',
    ],
    [
      '  quantity_milli INTEGER NOT NULL,\n  previous_stock_milli INTEGER NOT NULL,\n  resulting_stock_milli INTEGER NOT NULL,',
      '  quantity REAL NOT NULL,\n  previous_stock REAL NOT NULL,\n  resulting_stock REAL NOT NULL,',
    ],
  ];

  let sql = schemaAtV3();
  for (const [from, to] of replacements) {
    if (!sql.includes(from)) {
      throw new Error(`Test setup: schema text not found: ${from}`);
    }
    sql = sql.replace(from, to);
  }
  return sql;
}

function seedV2(rawDb: ReturnType<typeof openMemoryDb>) {
  rawDb.exec(buildV2Schema());
  rawDb.exec('PRAGMA user_version = 2;');

  rawDb.exec(`
    INSERT INTO shops (id, name, created_at, updated_at) VALUES ('shop1', 'Shop', datetime('now'), datetime('now'));

    INSERT INTO products (id, shop_id, name, unit, price_paisa, stock_quantity, low_stock_threshold, is_active, created_at, updated_at) VALUES
      ('p_kg',     'shop1', 'Ata',     'kg',     4000,  12.5,                 5,   1, datetime('now'), datetime('now')),
      ('p_dozen',  'shop1', 'Anday',   'dozen',  36000, 7.5,                  1,   1, datetime('now'), datetime('now')),
      ('p_gram',   'shop1', 'Ilachi',  'gram',   900,   250,                  50,  1, datetime('now'), datetime('now')),
      ('p_litre',  'shop1', 'Doodh',   'litre',  20000, 0.30000000000000004,  2,   1, datetime('now'), datetime('now')),
      ('p_pao',    'shop1', 'Masala',  'pao',    5000,  2,                    0,   1, datetime('now'), datetime('now')),
      ('p_piece',  'shop1', 'Sabun',   'piece',  8000,  -3,                   0,   1, datetime('now'), datetime('now')),
      ('p_packet', 'shop1', 'Biscuit', 'packet', 6000,  4,                    1,   1, datetime('now'), datetime('now'));

    INSERT INTO bills (id, shop_id, bill_number, subtotal_paisa, total_paisa, paid_paisa, payment_status, payment_method, created_at, updated_at)
    VALUES ('bill1', 'shop1', '001', 19000, 19000, 19000, 'paid', 'cash', datetime('now'), datetime('now'));

    INSERT INTO bill_items (id, bill_id, shop_id, product_id, product_name, quantity, unit, unit_price_paisa, line_total_paisa, created_at) VALUES
      ('bi_kg',    'bill1', 'shop1', 'p_kg',    'Ata',    2.5,                 'kg',    4000,  10000, datetime('now')),
      ('bi_dozen', 'bill1', 'shop1', 'p_dozen', 'Anday',  0.5,                 'dozen', 36000, 18000, datetime('now')),
      ('bi_float', 'bill1', 'shop1', 'p_litre', 'Doodh',  0.30000000000000004, 'litre', 20000, 6000,  datetime('now')),
      ('bi_tiny',  'bill1', 'shop1', 'p_kg',    'Ata',    0.0004,              'kg',    4000,  2,     datetime('now')),
      ('bi_custom','bill1', 'shop1', NULL,      'Chai cup', 3,                 'piece', 2500,  7500,  datetime('now'));

    INSERT INTO stock_movements (id, shop_id, product_id, bill_id, movement_type, quantity, previous_stock, resulting_stock, notes, created_at) VALUES
      ('sm_kg',   'shop1', 'p_kg',   'bill1', 'sale', -2.5, 15, 12.5, 'Sale', datetime('now')),
      ('sm_nobill','shop1', 'p_dozen', NULL,  'adjustment', 7.5, 0, 7.5, 'Initial', datetime('now'));
  `);
}

describe('migration v2 -> v3', () => {
  it('converts REAL quantities and stock to exact INTEGER milli-units, keeping every row', async () => {
    const rawDb = openMemoryDb();
    seedV2(rawDb);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrateDatabase(createExpoDbAdapter(rawDb) as any);

    expect((rawDb.prepare('PRAGMA user_version;').get() as { user_version: number }).user_version).toBe(DATABASE_VERSION);
    expect((rawDb.prepare('PRAGMA foreign_keys;').get() as { foreign_keys: number }).foreign_keys).toBe(1);
    expect(rawDb.prepare('PRAGMA foreign_key_check;').all()).toHaveLength(0);

    const stock = (id: string) =>
      rawDb.prepare('SELECT stock_milli, low_stock_milli FROM products WHERE id = ?').get(id) as {
        stock_milli: number;
        low_stock_milli: number;
      };

    expect(stock('p_kg')).toEqual({ stock_milli: 12500, low_stock_milli: 5000 }); // 12.5 kg
    expect(stock('p_dozen')).toEqual({ stock_milli: 90000, low_stock_milli: 12000 }); // 7.5 dozen = 90 pieces
    expect(stock('p_gram')).toEqual({ stock_milli: 250, low_stock_milli: 50 }); // 250 gram
    expect(stock('p_litre').stock_milli).toBe(300); // 0.30000000000000004 -> exactly 0.3 litre
    expect(stock('p_pao')).toEqual({ stock_milli: 500, low_stock_milli: 0 }); // 2 pao = 0.5 kg
    expect(stock('p_piece').stock_milli).toBe(-3000); // negative stock survives
    expect(stock('p_packet').stock_milli).toBe(4000);

    const qty = (id: string) =>
      (rawDb.prepare('SELECT quantity_milli FROM bill_items WHERE id = ?').get(id) as { quantity_milli: number })
        .quantity_milli;

    expect(qty('bi_kg')).toBe(2500);
    expect(qty('bi_dozen')).toBe(6000); // half a dozen = 6 pieces
    expect(qty('bi_float')).toBe(300);
    expect(qty('bi_tiny')).toBe(1); // 0.4 gram is kept as the smallest valid quantity, never dropped
    expect(qty('bi_custom')).toBe(3000);

    const kgMove = rawDb.prepare("SELECT * FROM stock_movements WHERE id = 'sm_kg'").get() as Record<string, number>;
    expect(kgMove.quantity_milli).toBe(-2500);
    expect(kgMove.previous_stock_milli).toBe(15000);
    expect(kgMove.resulting_stock_milli).toBe(12500);

    const dozenMove = rawDb.prepare("SELECT * FROM stock_movements WHERE id = 'sm_nobill'").get() as Record<string, number>;
    expect(dozenMove.quantity_milli).toBe(90000);

    // nothing lost
    expect(rawDb.prepare('SELECT count(*) AS c FROM products').get()).toEqual({ c: 7 });
    expect(rawDb.prepare('SELECT count(*) AS c FROM bill_items').get()).toEqual({ c: 5 });
    expect(rawDb.prepare('SELECT count(*) AS c FROM stock_movements').get()).toEqual({ c: 2 });
    expect(rawDb.prepare('SELECT count(*) AS c FROM bills').get()).toEqual({ c: 1 });

    // money columns are untouched
    const item = rawDb.prepare("SELECT unit_price_paisa, line_total_paisa FROM bill_items WHERE id = 'bi_dozen'").get();
    expect(item).toEqual({ unit_price_paisa: 36000, line_total_paisa: 18000 });
  });

  it('stores integers, not floats', async () => {
    const rawDb = openMemoryDb();
    seedV2(rawDb);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrateDatabase(createExpoDbAdapter(rawDb) as any);

    const types = rawDb
      .prepare(
        `SELECT typeof(stock_milli) AS s, typeof(low_stock_milli) AS l FROM products
         UNION ALL SELECT typeof(quantity_milli), 'integer' FROM bill_items
         UNION ALL SELECT typeof(quantity_milli), typeof(resulting_stock_milli) FROM stock_movements`,
      )
      .all() as { s: string; l: string }[];

    for (const row of types) {
      expect(row.s).toBe('integer');
      expect(row.l).toBe('integer');
    }
  });

  it('keeps the indexes, constraints and foreign keys of the rebuilt tables', async () => {
    const rawDb = openMemoryDb();
    seedV2(rawDb);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrateDatabase(createExpoDbAdapter(rawDb) as any);

    const indexes = (rawDb.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as { name: string }[]).map(
      (row) => row.name,
    );
    for (const name of [
      'idx_products_shop_active',
      'idx_products_shop_name',
      'idx_bill_items_bill',
      'idx_bill_items_shop',
      'idx_stock_movements_product',
      'idx_stock_movements_bill',
    ]) {
      expect(indexes).toContain(name);
    }

    // quantity_milli must stay > 0
    expect(() =>
      rawDb.exec(
        "INSERT INTO bill_items (id, bill_id, shop_id, product_id, product_name, quantity_milli, unit, unit_price_paisa, line_total_paisa, created_at) VALUES ('x', 'bill1', 'shop1', 'p_kg', 'Ata', 0, 'kg', 1, 1, datetime('now'))",
      ),
    ).toThrow(/CHECK constraint failed/);

    // a product that has bill items still cannot be deleted (ON DELETE RESTRICT)
    expect(() => rawDb.exec("DELETE FROM products WHERE id = 'p_kg'")).toThrow(/FOREIGN KEY constraint failed/);

    // deleting a bill keeps its stock movement history (ON DELETE SET NULL)
    rawDb.exec("DELETE FROM bills WHERE id = 'bill1'");
    expect(rawDb.prepare("SELECT bill_id FROM stock_movements WHERE id = 'sm_kg'").get()).toEqual({ bill_id: null });
  });

  it('is a no-op the second time', async () => {
    const rawDb = openMemoryDb();
    seedV2(rawDb);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = createExpoDbAdapter(rawDb) as any;

    await migrateDatabase(db);
    await migrateDatabase(db);

    expect(rawDb.prepare("SELECT stock_milli FROM products WHERE id = 'p_kg'").get()).toEqual({ stock_milli: 12500 });
  });

  it('a fresh install gets v3 directly', async () => {
    const rawDb = openMemoryDb();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrateDatabase(createExpoDbAdapter(rawDb) as any);

    expect((rawDb.prepare('PRAGMA user_version;').get() as { user_version: number }).user_version).toBe(DATABASE_VERSION);
    const columns = (rawDb.prepare('PRAGMA table_info(products)').all() as { name: string }[]).map((c) => c.name);
    expect(columns).toContain('stock_milli');
    expect(columns).not.toContain('stock_quantity');
  });
});
