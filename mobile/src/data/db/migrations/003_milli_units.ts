import type { Migration } from '@/data/db/migrations/types';

// Frozen copy of MILLI_PER_UNIT (src/domain/quantity.ts) as it was when v3 shipped.
// A migration must never change after release, so it does not import the live table.
function V3_MILLI_PER_UNIT_SQL(unitColumn: string): string {
  return `(CASE ${unitColumn}
    WHEN 'kg' THEN 1000
    WHEN 'gram' THEN 1
    WHEN 'pao' THEN 250
    WHEN 'litre' THEN 1000
    WHEN 'piece' THEN 1000
    WHEN 'dozen' THEN 12000
    WHEN 'packet' THEN 1000
    ELSE 1000
  END)`;
}

/**
 * v2 -> v3 (Task 2/20): quantities and stock move from REAL (float) to INTEGER milli-units
 * of the family base unit, so 0.1 + 0.2 is exactly 0.3 and nothing drifts.
 *   products.stock_quantity / low_stock_threshold    -> stock_milli / low_stock_milli
 *   bill_items.quantity                              -> quantity_milli
 *   stock_movements.quantity / previous / resulting  -> *_milli
 * Old values are converted with the product's (or bill line's) unit.
 */
export const migration003: Migration = {
  version: 3,
  name: 'milli_units',
  rebuildsTables: true,
  async up(db) {
    await db.execAsync(`
          CREATE TABLE bill_items_new (
            id TEXT PRIMARY KEY NOT NULL,
            bill_id TEXT NOT NULL,
            shop_id TEXT NOT NULL,
            product_id TEXT,
            product_name TEXT NOT NULL,
            quantity_milli INTEGER NOT NULL CHECK (quantity_milli > 0),
            unit TEXT NOT NULL,
            unit_price_paisa INTEGER NOT NULL CHECK (unit_price_paisa >= 0),
            line_total_paisa INTEGER NOT NULL CHECK (line_total_paisa >= 0),
            created_at TEXT NOT NULL,
            FOREIGN KEY (bill_id, shop_id)
              REFERENCES bills(id, shop_id) ON DELETE CASCADE,
            FOREIGN KEY (product_id, shop_id)
              REFERENCES products(id, shop_id) ON DELETE RESTRICT
          );

          INSERT INTO bill_items_new (
            id, bill_id, shop_id, product_id, product_name,
            quantity_milli, unit, unit_price_paisa, line_total_paisa, created_at
          )
          SELECT
            id, bill_id, shop_id, product_id, product_name,
            MAX(1, CAST(ROUND(quantity * ${V3_MILLI_PER_UNIT_SQL('unit')}) AS INTEGER)),
            unit, unit_price_paisa, line_total_paisa, created_at
          FROM bill_items;

          CREATE TABLE stock_movements_new (
            id TEXT PRIMARY KEY NOT NULL,
            shop_id TEXT NOT NULL,
            product_id TEXT NOT NULL,
            bill_id TEXT,
            movement_type TEXT NOT NULL CHECK (
              movement_type IN ('sale', 'restock', 'adjustment', 'return')
            ),
            quantity_milli INTEGER NOT NULL,
            previous_stock_milli INTEGER NOT NULL,
            resulting_stock_milli INTEGER NOT NULL,
            notes TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
            FOREIGN KEY (product_id, shop_id)
              REFERENCES products(id, shop_id) ON DELETE CASCADE,
            FOREIGN KEY (bill_id)
              REFERENCES bills(id) ON DELETE SET NULL
          );

          INSERT INTO stock_movements_new (
            id, shop_id, product_id, bill_id, movement_type,
            quantity_milli, previous_stock_milli, resulting_stock_milli,
            notes, created_at
          )
          SELECT
            m.id, m.shop_id, m.product_id, m.bill_id, m.movement_type,
            CAST(ROUND(m.quantity * ${V3_MILLI_PER_UNIT_SQL('p.unit')}) AS INTEGER),
            CAST(ROUND(m.previous_stock * ${V3_MILLI_PER_UNIT_SQL('p.unit')}) AS INTEGER),
            CAST(ROUND(m.resulting_stock * ${V3_MILLI_PER_UNIT_SQL('p.unit')}) AS INTEGER),
            m.notes, m.created_at
          FROM stock_movements m
          LEFT JOIN products p
            ON p.id = m.product_id AND p.shop_id = m.shop_id;

          CREATE TABLE products_new (
            id TEXT PRIMARY KEY NOT NULL,
            shop_id TEXT NOT NULL,
            name TEXT NOT NULL,
            aliases_json TEXT NOT NULL DEFAULT '[]',
            barcode TEXT,
            unit TEXT NOT NULL,
            price_paisa INTEGER NOT NULL CHECK (price_paisa >= 0),
            stock_milli INTEGER NOT NULL DEFAULT 0,
            low_stock_milli INTEGER NOT NULL DEFAULT 0 CHECK (low_stock_milli >= 0),
            is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
            UNIQUE (id, shop_id)
          );

          INSERT INTO products_new (
            id, shop_id, name, aliases_json, barcode, unit,
            price_paisa, stock_milli, low_stock_milli,
            is_active, created_at, updated_at
          )
          SELECT
            id, shop_id, name, aliases_json, barcode, unit,
            price_paisa,
            CAST(ROUND(stock_quantity * ${V3_MILLI_PER_UNIT_SQL('unit')}) AS INTEGER),
            CAST(ROUND(low_stock_threshold * ${V3_MILLI_PER_UNIT_SQL('unit')}) AS INTEGER),
            is_active, created_at, updated_at
          FROM products;

          DROP TABLE bill_items;
          DROP TABLE stock_movements;
          DROP TABLE products;

          ALTER TABLE products_new RENAME TO products;
          ALTER TABLE bill_items_new RENAME TO bill_items;
          ALTER TABLE stock_movements_new RENAME TO stock_movements;

          CREATE INDEX idx_products_shop_active
            ON products(shop_id, is_active);

          CREATE INDEX idx_products_shop_name
            ON products(shop_id, name);

          CREATE INDEX idx_bill_items_bill
            ON bill_items(bill_id);

          CREATE INDEX idx_bill_items_shop
            ON bill_items(shop_id);

          CREATE INDEX idx_stock_movements_product
            ON stock_movements(shop_id, product_id, created_at);

          CREATE INDEX idx_stock_movements_bill
            ON stock_movements(bill_id);
        `);
  },
};
