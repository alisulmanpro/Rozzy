import { INITIAL_SCHEMA_SQL, DATABASE_VERSION } from '@/data/db/schema';
import { migrateDatabase } from '@/data/db/migrations';

import { createExpoDbAdapter, openMemoryDb } from './helpers/sqlite';

// Database created by the very first app version (v1): stock could not go negative.
const V1_SCHEMA_SQL = `
  CREATE TABLE shops (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    city TEXT,
    language TEXT NOT NULL DEFAULT 'Roman Urdu',
    bill_footer TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE products (
    id TEXT PRIMARY KEY NOT NULL,
    shop_id TEXT NOT NULL,
    name TEXT NOT NULL,
    aliases_json TEXT NOT NULL DEFAULT '[]',
    barcode TEXT,
    unit TEXT NOT NULL,
    price_paisa INTEGER NOT NULL CHECK (price_paisa >= 0),
    stock_quantity REAL NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
    low_stock_threshold REAL NOT NULL DEFAULT 0 CHECK (low_stock_threshold >= 0),
    is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
    UNIQUE (id, shop_id)
  );

  CREATE TABLE customers (
    id TEXT PRIMARY KEY NOT NULL,
    shop_id TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
    UNIQUE (id, shop_id)
  );

  CREATE TABLE bills (
    id TEXT PRIMARY KEY NOT NULL,
    shop_id TEXT NOT NULL,
    bill_number TEXT NOT NULL,
    customer_id TEXT,
    bill_status TEXT NOT NULL DEFAULT 'draft',
    subtotal_paisa INTEGER NOT NULL,
    discount_paisa INTEGER NOT NULL DEFAULT 0,
    total_paisa INTEGER NOT NULL,
    paid_paisa INTEGER NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'udhaar',
    payment_method TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
    FOREIGN KEY (customer_id, shop_id) REFERENCES customers(id, shop_id),
    UNIQUE (shop_id, bill_number),
    UNIQUE (id, shop_id)
  );

  CREATE TABLE bill_items (
    id TEXT PRIMARY KEY NOT NULL,
    bill_id TEXT NOT NULL,
    shop_id TEXT NOT NULL,
    product_id TEXT,
    product_name TEXT NOT NULL,
    quantity REAL NOT NULL CHECK (quantity > 0),
    unit TEXT NOT NULL,
    unit_price_paisa INTEGER NOT NULL,
    line_total_paisa INTEGER NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (bill_id, shop_id) REFERENCES bills(id, shop_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id, shop_id) REFERENCES products(id, shop_id) ON DELETE RESTRICT
  );

  CREATE TABLE customer_ledger (
    id TEXT PRIMARY KEY NOT NULL,
    shop_id TEXT NOT NULL,
    customer_id TEXT NOT NULL,
    bill_id TEXT,
    entry_type TEXT NOT NULL CHECK (entry_type IN ('bill_udhaar', 'payment_received', 'adjustment')),
    direction TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
    amount_paisa INTEGER NOT NULL CHECK (amount_paisa > 0),
    payment_method TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
    FOREIGN KEY (customer_id, shop_id) REFERENCES customers(id, shop_id),
    FOREIGN KEY (bill_id, shop_id) REFERENCES bills(id, shop_id)
  );
`;

describe('database schema, migration and negative stock', () => {
  it('creates a fresh v3 database that allows negative stock and has no FK violations', () => {
    const rawDb = openMemoryDb();

    // Run initial schema (v3)
    rawDb.exec(INITIAL_SCHEMA_SQL);
    rawDb.exec(`PRAGMA user_version = ${DATABASE_VERSION};`);

    const version = rawDb.prepare('PRAGMA user_version;').get() as { user_version: number };
    expect(version.user_version).toBe(DATABASE_VERSION);

    // stock_movements table exists
    const stockMovementsTable = rawDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='stock_movements';")
      .get();
    expect(stockMovementsTable).toBeTruthy();

    // products table accepts negative stock
    rawDb.exec(`
      INSERT INTO shops (id, name, created_at, updated_at) VALUES ('shop1', 'Test Shop', datetime('now'), datetime('now'));
      INSERT INTO products (id, shop_id, name, unit, price_paisa, stock_milli, low_stock_milli, is_active, created_at, updated_at)
      VALUES ('p1', 'shop1', 'Aata', 'kg', 12000, -5000, 0, 1, datetime('now'), datetime('now'));
    `);
    const prod = rawDb.prepare("SELECT stock_milli FROM products WHERE id = 'p1'").get() as {
      stock_milli: number;
    };
    expect(prod.stock_milli).toBe(-5000);

    const fkCheck = rawDb.prepare('PRAGMA foreign_key_check;').all();
    expect(fkCheck).toHaveLength(0);
  });

  it('migrates a populated v1 database (bills + bill_items) to v3 without losing data', async () => {
    const rawDb = openMemoryDb();
    const db = createExpoDbAdapter(rawDb);

    rawDb.exec(V1_SCHEMA_SQL);
    rawDb.exec('PRAGMA user_version = 1;');

    // Seed sample data in v1: 2 shops, products, a bill, a bill item
    rawDb.exec(`
      INSERT INTO shops (id, name, created_at, updated_at) VALUES ('shop_mig', 'Migration Shop', datetime('now'), datetime('now'));
      INSERT INTO shops (id, name, created_at, updated_at) VALUES ('shop_other', 'Other Shop', datetime('now'), datetime('now'));

      INSERT INTO products (id, shop_id, name, unit, price_paisa, stock_quantity, low_stock_threshold, is_active, created_at, updated_at)
      VALUES ('prod_1', 'shop_mig', 'Chawal Basmati', 'kg', 25000, 10, 2, 1, datetime('now'), datetime('now'));
      INSERT INTO products (id, shop_id, name, unit, price_paisa, stock_quantity, low_stock_threshold, is_active, created_at, updated_at)
      VALUES ('prod_2', 'shop_mig', 'Sugar', 'kg', 15000, 0, 5, 1, datetime('now'), datetime('now'));
      INSERT INTO products (id, shop_id, name, unit, price_paisa, stock_quantity, low_stock_threshold, is_active, created_at, updated_at)
      VALUES ('prod_3', 'shop_other', 'Sugar', 'kg', 16000, 20, 5, 1, datetime('now'), datetime('now'));

      INSERT INTO bills (id, shop_id, bill_number, subtotal_paisa, total_paisa, paid_paisa, payment_status, payment_method, created_at, updated_at)
      VALUES ('bill_mig_1', 'shop_mig', '001', 25000, 25000, 25000, 'paid', 'cash', datetime('now'), datetime('now'));

      INSERT INTO bill_items (id, bill_id, shop_id, product_id, product_name, quantity, unit, unit_price_paisa, line_total_paisa, created_at)
      VALUES ('bi_mig_1', 'bill_mig_1', 'shop_mig', 'prod_1', 'Chawal Basmati', 1, 'kg', 25000, 25000, datetime('now'));
    `);

    // v1 rejects negative stock
    expect(() => {
      rawDb.exec("UPDATE products SET stock_quantity = -1 WHERE id = 'prod_2';");
    }).toThrow(/CHECK constraint failed/);

    // The migration must be awaited, so a failure is a real test failure.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await migrateDatabase(db as any);

    const newVersion = rawDb.prepare('PRAGMA user_version;').get() as { user_version: number };
    expect(newVersion.user_version).toBe(DATABASE_VERSION);
    expect(newVersion.user_version).toBe(5);

    // Foreign key enforcement is back ON after migration
    const fkStatus = rawDb.prepare('PRAGMA foreign_keys;').get() as { foreign_keys: number };
    expect(fkStatus.foreign_keys).toBe(1);

    const violations = rawDb.prepare('PRAGMA foreign_key_check;').all();
    expect(violations).toHaveLength(0);

    // Existing data preserved
    const p1 = rawDb.prepare("SELECT * FROM products WHERE id = 'prod_1'").get();
    expect(p1.name).toBe('Chawal Basmati');
    expect(p1.stock_milli).toBe(10000); // 10 kg
    expect(p1.low_stock_milli).toBe(2000);

    const p2 = rawDb.prepare("SELECT * FROM products WHERE id = 'prod_2'").get();
    expect(p2.name).toBe('Sugar');
    expect(p2.stock_milli).toBe(0);

    const bi = rawDb.prepare("SELECT * FROM bill_items WHERE id = 'bi_mig_1'").get();
    expect(bi.product_id).toBe('prod_1');
    expect(bi.quantity_milli).toBe(1000); // 1 kg
    expect(bi.line_total_paisa).toBe(25000);

    // Negative stock is now allowed
    rawDb.exec("UPDATE products SET stock_milli = -3000 WHERE id = 'prod_2';");
    const p2After = rawDb.prepare("SELECT stock_milli FROM products WHERE id = 'prod_2'").get();
    expect(p2After.stock_milli).toBe(-3000);

    // stock_movements table exists after migration
    const movements = rawDb
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='stock_movements';")
      .get();
    expect(movements).toBeTruthy();
  });

  it('keeps stock history when a bill is deleted (bill_id becomes NULL) and cascades bill items', () => {
    const rawDb = openMemoryDb();
    rawDb.exec(INITIAL_SCHEMA_SQL);
    rawDb.exec(`PRAGMA user_version = ${DATABASE_VERSION};`);

    rawDb.exec(`
      INSERT INTO shops (id, name, created_at, updated_at) VALUES ('shop_bill', 'Bismillah Store', datetime('now'), datetime('now'));
      INSERT INTO device_settings (setting_key, setting_value, updated_at) VALUES ('active_shop_id', 'shop_bill', datetime('now'));
      INSERT INTO products (id, shop_id, name, unit, price_paisa, stock_milli, low_stock_milli, is_active, created_at, updated_at)
      VALUES ('p_zero', 'shop_bill', 'Dal Chana', 'kg', 20000, 0, 2000, 1, datetime('now'), datetime('now'));
    `);

    const billId = 'bill_to_delete';
    const shopId = 'shop_bill';
    const now = new Date().toISOString();

    rawDb.exec(`
      INSERT INTO bills (
        id, shop_id, bill_number, customer_id, bill_status,
        subtotal_paisa, discount_paisa, total_paisa, paid_paisa,
        payment_status, payment_method, notes, created_at, updated_at
      ) VALUES (
        '${billId}', '${shopId}', '001', NULL, 'finalized',
        60000, 0, 60000, 60000,
        'paid', 'cash', NULL, '${now}', '${now}'
      );

      UPDATE products SET stock_milli = stock_milli - 3000, updated_at = '${now}' WHERE id = 'p_zero' AND shop_id = '${shopId}';

      INSERT INTO stock_movements (id, shop_id, product_id, bill_id, movement_type, quantity_milli, previous_stock_milli, resulting_stock_milli, notes, created_at)
      VALUES ('sm_del_1', '${shopId}', 'p_zero', '${billId}', 'sale', -3000, 0, -3000, 'Sale in Bill #001', '${now}');

      INSERT INTO bill_items (id, bill_id, shop_id, product_id, product_name, quantity_milli, unit, unit_price_paisa, line_total_paisa, created_at)
      VALUES ('bi_del_1', '${billId}', '${shopId}', 'p_zero', 'Dal Chana', 3000, 'kg', 20000, 60000, '${now}');
    `);

    const smBefore = rawDb.prepare("SELECT * FROM stock_movements WHERE id = 'sm_del_1'").get();
    expect(smBefore.bill_id).toBe(billId);
    expect(smBefore.shop_id).toBe(shopId);

    rawDb.exec(`DELETE FROM bills WHERE id = '${billId}';`);

    // Bill is gone but the stock movement history is preserved
    const smAfter = rawDb.prepare("SELECT * FROM stock_movements WHERE id = 'sm_del_1'").get();
    expect(smAfter).toBeTruthy();
    expect(smAfter.bill_id).toBeNull();
    expect(smAfter.shop_id).toBe(shopId);
    expect(smAfter.quantity_milli).toBe(-3000);
    expect(smAfter.previous_stock_milli).toBe(0);
    expect(smAfter.resulting_stock_milli).toBe(-3000);

    // bill_items cascade
    const biAfter = rawDb.prepare("SELECT * FROM bill_items WHERE id = 'bi_del_1'").get();
    expect(biAfter).toBeUndefined();

    const fkCheck = rawDb.prepare('PRAGMA foreign_key_check;').all();
    expect(fkCheck).toHaveLength(0);
  });

  it('isolates shops: deleting Shop A removes its data and leaves Shop B untouched', () => {
    const rawDb = openMemoryDb();
    rawDb.exec(INITIAL_SCHEMA_SQL);
    rawDb.exec(`PRAGMA user_version = ${DATABASE_VERSION};`);

    rawDb.exec(`
      INSERT INTO shops (id, name, created_at, updated_at) VALUES ('shop_a', 'Shop A', datetime('now'), datetime('now'));
      INSERT INTO shops (id, name, created_at, updated_at) VALUES ('shop_b', 'Shop B', datetime('now'), datetime('now'));

      INSERT INTO products (id, shop_id, name, unit, price_paisa, stock_milli, low_stock_milli, is_active, created_at, updated_at)
      VALUES ('p_a', 'shop_a', 'Item A', 'kg', 1000, 10000, 0, 1, datetime('now'), datetime('now'));
      INSERT INTO products (id, shop_id, name, unit, price_paisa, stock_milli, low_stock_milli, is_active, created_at, updated_at)
      VALUES ('p_b', 'shop_b', 'Item B', 'kg', 2000, 20000, 0, 1, datetime('now'), datetime('now'));

      INSERT INTO stock_movements (id, shop_id, product_id, bill_id, movement_type, quantity_milli, previous_stock_milli, resulting_stock_milli, notes, created_at)
      VALUES ('sm_a', 'shop_a', 'p_a', NULL, 'adjustment', 10000, 0, 10000, 'Initial', datetime('now'));
      INSERT INTO stock_movements (id, shop_id, product_id, bill_id, movement_type, quantity_milli, previous_stock_milli, resulting_stock_milli, notes, created_at)
      VALUES ('sm_b', 'shop_b', 'p_b', NULL, 'adjustment', 20000, 0, 20000, 'Initial', datetime('now'));
    `);

    rawDb.exec("DELETE FROM shops WHERE id = 'shop_a';");

    // Shop A products and movements cascaded
    expect(rawDb.prepare("SELECT * FROM products WHERE shop_id = 'shop_a'").all()).toHaveLength(0);
    expect(rawDb.prepare("SELECT * FROM stock_movements WHERE shop_id = 'shop_a'").all()).toHaveLength(0);

    // Shop B untouched
    expect(rawDb.prepare("SELECT * FROM products WHERE shop_id = 'shop_b'").all()).toHaveLength(1);
    expect(rawDb.prepare("SELECT * FROM stock_movements WHERE shop_id = 'shop_b'").all()).toHaveLength(1);

    expect(rawDb.prepare('PRAGMA foreign_key_check;').all()).toHaveLength(0);
  });

  it('records stock movements in order (5 -> 2 -> -2) and rolls back completely on failure', () => {
    const rawDb = openMemoryDb();
    rawDb.exec(INITIAL_SCHEMA_SQL);
    rawDb.exec(`PRAGMA user_version = ${DATABASE_VERSION};`);

    // Seed shop & product with initial stock 5
    rawDb.exec(`
      INSERT INTO shops VALUES ('shop_c', 'Store C', 'LHE', 'Roman Urdu', NULL, datetime('now'), datetime('now'));
      INSERT INTO products (id, shop_id, name, unit, price_paisa, stock_milli, low_stock_milli, is_active, created_at, updated_at)
      VALUES ('p_audit', 'shop_c', 'Chai', 'pack', 50000, 5000, 1000, 1, datetime('now'), datetime('now'));
    `);

    // Simulates the atomic UPDATE ... RETURNING logic used when a bill is created
    function recordSale(billId: string, billNumber: string, quantity: number) {
      rawDb.exec('BEGIN IMMEDIATE;');
      try {
        const now = new Date().toISOString();
        const updated = rawDb
          .prepare(
            `
          UPDATE products
          SET stock_milli = stock_milli - ?, updated_at = ?
          WHERE id = ? AND shop_id = ? AND is_active = 1
          RETURNING
            stock_milli AS resulting_stock,
            (stock_milli + ?) AS previous_stock
        `,
          )
          .get(quantity, now, 'p_audit', 'shop_c', quantity) as {
          resulting_stock: number;
          previous_stock: number;
        };

        if (!updated) throw new Error('Product not found or update failed');

        rawDb
          .prepare(
            `
          INSERT INTO bills (id, shop_id, bill_number, subtotal_paisa, total_paisa, paid_paisa, payment_status, payment_method, created_at, updated_at)
          VALUES (?, ?, ?, 1000, 1000, 1000, 'paid', 'cash', ?, ?)
        `,
          )
          .run(billId, 'shop_c', billNumber, now, now);

        rawDb
          .prepare(
            `
          INSERT INTO stock_movements (id, shop_id, product_id, bill_id, movement_type, quantity_milli, previous_stock_milli, resulting_stock_milli, notes, created_at)
          VALUES (?, ?, ?, ?, 'sale', ?, ?, ?, ?, ?)
        `,
          )
          .run(
            `sm_${billNumber}`,
            'shop_c',
            'p_audit',
            billId,
            -quantity,
            updated.previous_stock,
            updated.resulting_stock,
            `Sale in Bill #${billNumber}`,
            now,
          );

        rawDb.exec('COMMIT;');
        return updated;
      } catch (err) {
        rawDb.exec('ROLLBACK;');
        throw err;
      }
    }

    // First sale: 3 units
    const res1 = recordSale('b_seq_1', '001', 3000);
    expect(res1.previous_stock).toBe(5000);
    expect(res1.resulting_stock).toBe(2000);

    // Second sale: 4 units (crosses into negative stock)
    const res2 = recordSale('b_seq_2', '002', 4000);
    expect(res2.previous_stock).toBe(2000);
    expect(res2.resulting_stock).toBe(-2000);

    const finalProduct = rawDb.prepare("SELECT stock_milli FROM products WHERE id = 'p_audit'").get();
    expect(finalProduct.stock_milli).toBe(-2000);

    // Stock movement records in exact order
    const movements = rawDb
      .prepare("SELECT * FROM stock_movements WHERE product_id = 'p_audit' ORDER BY id ASC")
      .all();
    expect(movements).toHaveLength(2);

    // Movement 1: 5 -> 2
    expect(movements[0].previous_stock_milli).toBe(5000);
    expect(movements[0].resulting_stock_milli).toBe(2000);
    expect(movements[0].quantity_milli).toBe(-3000);

    // Movement 2: 2 -> -2
    expect(movements[1].previous_stock_milli).toBe(2000);
    expect(movements[1].resulting_stock_milli).toBe(-2000);
    expect(movements[1].quantity_milli).toBe(-4000);

    // Rollback when the movement insert fails
    let failed = false;
    try {
      rawDb.exec('BEGIN IMMEDIATE;');
      const now = new Date().toISOString();
      rawDb
        .prepare(
          `
        UPDATE products
        SET stock_milli = stock_milli - 10000, updated_at = ?
        WHERE id = 'p_audit' AND shop_id = 'shop_c'
      `,
        )
        .run(now);

      // Simulate failure during movement insert (invalid foreign key)
      rawDb.exec(
        "INSERT INTO stock_movements (id, shop_id, product_id, bill_id, movement_type, quantity_milli, previous_stock_milli, resulting_stock_milli, created_at) VALUES ('sm_fail', 'non_existent_shop', 'p_audit', NULL, 'sale', -10000, -2000, -12000, datetime('now'));",
      );
      rawDb.exec('COMMIT;');
    } catch {
      failed = true;
      rawDb.exec('ROLLBACK;');
    }

    expect(failed).toBe(true);
    const rolledBackProduct = rawDb.prepare("SELECT stock_milli FROM products WHERE id = 'p_audit'").get();
    expect(rolledBackProduct.stock_milli).toBe(-2000);

    const finalMovements = rawDb
      .prepare("SELECT count(*) as c FROM stock_movements WHERE product_id = 'p_audit'")
      .get();
    expect(finalMovements.c).toBe(2);
  });
});
