// v3 (Task 2/20): quantities and stock are INTEGER milli-units of the family
// base unit (kg, litre, piece, packet). See src/domain/quantity.ts.
// v4 (Task 6/20): bills.client_bill_id (one bill per Save tap), bill cancel,
// payments allocated to bills, cart draft, more indexes. See migrations/.
//
// INITIAL_SCHEMA_SQL is always the LATEST schema: a fresh install gets it directly.
// An old database is moved up step by step by the files in migrations/.
export const DATABASE_VERSION = 4;

// Shared by the fresh schema and migration 004, so both are the same.
export const V4_SQL = `
CREATE UNIQUE INDEX idx_bills_client_bill_id
  ON bills(shop_id, client_bill_id)
  WHERE client_bill_id IS NOT NULL;

CREATE INDEX idx_bills_shop_customer
  ON bills(shop_id, customer_id, created_at);

CREATE INDEX idx_customer_ledger_bill
  ON customer_ledger(bill_id);

CREATE TABLE bill_payments (
  id TEXT PRIMARY KEY NOT NULL,
  shop_id TEXT NOT NULL,
  bill_id TEXT NOT NULL,
  ledger_entry_id TEXT NOT NULL,
  amount_paisa INTEGER NOT NULL CHECK (amount_paisa > 0),
  created_at TEXT NOT NULL,
  FOREIGN KEY (bill_id, shop_id)
    REFERENCES bills(id, shop_id) ON DELETE CASCADE,
  FOREIGN KEY (ledger_entry_id)
    REFERENCES customer_ledger(id) ON DELETE CASCADE
);

CREATE INDEX idx_bill_payments_bill
  ON bill_payments(bill_id);

CREATE TABLE cart_drafts (
  shop_id TEXT PRIMARY KEY NOT NULL,
  payload_json TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
);
`;

export const INITIAL_SCHEMA_SQL = `
CREATE TABLE shops (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  city TEXT,
  language TEXT NOT NULL DEFAULT 'Roman Urdu',
  bill_footer TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE device_settings (
  setting_key TEXT PRIMARY KEY NOT NULL,
  setting_value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE app_settings (
  shop_id TEXT NOT NULL,
  setting_key TEXT NOT NULL,
  setting_value TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (shop_id, setting_key),
  FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE
);

CREATE TABLE products (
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
  bill_status TEXT NOT NULL DEFAULT 'draft' CHECK (
    bill_status IN ('draft', 'finalized', 'cancelled')
  ),
  subtotal_paisa INTEGER NOT NULL CHECK (subtotal_paisa >= 0),
  discount_paisa INTEGER NOT NULL DEFAULT 0 CHECK (
    discount_paisa >= 0 AND discount_paisa <= subtotal_paisa
  ),
  total_paisa INTEGER NOT NULL CHECK (
    total_paisa >= 0 AND total_paisa = subtotal_paisa - discount_paisa
  ),
  paid_paisa INTEGER NOT NULL DEFAULT 0 CHECK (
    paid_paisa >= 0 AND paid_paisa <= total_paisa
  ),
  payment_status TEXT NOT NULL DEFAULT 'udhaar' CHECK (
    payment_status IN ('paid', 'partial', 'udhaar')
  ),
  payment_method TEXT CHECK (
    payment_method IS NULL OR
    payment_method IN ('cash', 'bank', 'other')
  ),
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  client_bill_id TEXT,
  cancelled_at TEXT,
  cancel_reason TEXT,
  FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id, shop_id)
    REFERENCES customers(id, shop_id),
  UNIQUE (shop_id, bill_number),
  UNIQUE (id, shop_id),
  CHECK (
    (payment_status = 'paid' AND paid_paisa = total_paisa)
    OR
    (payment_status = 'partial' AND paid_paisa > 0 AND paid_paisa < total_paisa)
    OR
    (payment_status = 'udhaar' AND paid_paisa = 0)
  )
);

CREATE TABLE bill_items (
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

CREATE TABLE stock_movements (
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

CREATE TABLE customer_ledger (
  id TEXT PRIMARY KEY NOT NULL,
  shop_id TEXT NOT NULL,
  customer_id TEXT NOT NULL,
  bill_id TEXT,
  entry_type TEXT NOT NULL CHECK (
    entry_type IN ('bill_udhaar', 'payment_received', 'adjustment')
  ),
  direction TEXT NOT NULL CHECK (direction IN ('debit', 'credit')),
  amount_paisa INTEGER NOT NULL CHECK (amount_paisa > 0),
  payment_method TEXT,
  notes TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (shop_id) REFERENCES shops(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id, shop_id)
    REFERENCES customers(id, shop_id),
  FOREIGN KEY (bill_id, shop_id)
    REFERENCES bills(id, shop_id)
);

CREATE INDEX idx_products_shop_active
  ON products(shop_id, is_active);

CREATE INDEX idx_products_shop_name
  ON products(shop_id, name);

CREATE INDEX idx_customers_shop_name
  ON customers(shop_id, name);

CREATE INDEX idx_bills_shop_created
  ON bills(shop_id, created_at);

CREATE INDEX idx_bill_items_bill
  ON bill_items(bill_id);

CREATE INDEX idx_bill_items_shop
  ON bill_items(shop_id);

CREATE INDEX idx_stock_movements_product
  ON stock_movements(shop_id, product_id, created_at);

CREATE INDEX idx_stock_movements_bill
  ON stock_movements(bill_id);

CREATE INDEX idx_customer_ledger_customer
  ON customer_ledger(shop_id, customer_id, created_at);
${V4_SQL}`;
