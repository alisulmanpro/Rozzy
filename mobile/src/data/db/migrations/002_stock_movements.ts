import type { Migration } from '@/data/db/migrations/types';

/**
 * v1 -> v2: products can have negative stock (the CHECK (stock_quantity >= 0) goes),
 * and every stock change is written to stock_movements.
 * Never change a migration after it shipped: write a new one.
 */
export const migration002: Migration = {
  version: 2,
  name: 'stock_movements',
  rebuildsTables: true,
  async up(db) {
    await db.execAsync(`
          CREATE TABLE products_new (
            id TEXT PRIMARY KEY NOT NULL,
            shop_id TEXT NOT NULL,
            name TEXT NOT NULL,
            aliases_json TEXT NOT NULL DEFAULT '[]',
            barcode TEXT,
            unit TEXT NOT NULL,
            price_paisa INTEGER NOT NULL CHECK (price_paisa >= 0),
            stock_quantity REAL NOT NULL DEFAULT 0,
            low_stock_threshold REAL NOT NULL DEFAULT 0 CHECK (low_stock_threshold >= 0),
            is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
            UNIQUE (id, shop_id)
          );

          INSERT INTO products_new (
            id, shop_id, name, aliases_json, barcode, unit,
            price_paisa, stock_quantity, low_stock_threshold,
            is_active, created_at, updated_at
          )
          SELECT
            id, shop_id, name, aliases_json, barcode, unit,
            price_paisa, stock_quantity, low_stock_threshold,
            is_active, created_at, updated_at
          FROM products;

          DROP TABLE products;

          ALTER TABLE products_new RENAME TO products;

          CREATE INDEX IF NOT EXISTS idx_products_shop_active
            ON products(shop_id, is_active);

          CREATE INDEX IF NOT EXISTS idx_products_shop_name
            ON products(shop_id, name);

          CREATE TABLE IF NOT EXISTS stock_movements (
            id TEXT PRIMARY KEY NOT NULL,
            shop_id TEXT NOT NULL,
            product_id TEXT NOT NULL,
            bill_id TEXT,
            movement_type TEXT NOT NULL CHECK (
              movement_type IN ('sale', 'restock', 'adjustment', 'return')
            ),
            quantity REAL NOT NULL,
            previous_stock REAL NOT NULL,
            resulting_stock REAL NOT NULL,
            notes TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
            FOREIGN KEY (product_id, shop_id)
              REFERENCES products(id, shop_id) ON DELETE CASCADE,
            FOREIGN KEY (bill_id)
              REFERENCES bills(id) ON DELETE SET NULL
          );

          CREATE INDEX IF NOT EXISTS idx_stock_movements_product
            ON stock_movements(shop_id, product_id, created_at);

          CREATE INDEX IF NOT EXISTS idx_stock_movements_bill
            ON stock_movements(bill_id);
        `);
  },
};
