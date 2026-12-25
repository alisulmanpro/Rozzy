// v3 (Task 2/20): quantities and stock are INTEGER milli-units of the family
// base unit (kg, litre, piece, packet). See src/domain/quantity.ts.
// v4 (Task 6/20): bills.client_bill_id (one bill per Save tap), bill cancel,
// payments allocated to bills, cart draft, more indexes. See migrations/.
//
// v5 (Task 17/20): cloud sync. A change outbox filled by triggers (no repository had to change). See migrations/005.
//
// INITIAL_SCHEMA_SQL is always the LATEST schema: a fresh install gets it directly.
// An old database is moved up step by step by the files in migrations/.
export const DATABASE_VERSION = 7;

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

// Task 17: every write the cloud must know about is noted by a trigger, in the same transaction as the write.
// The outbox holds only WHAT changed (entity + id). The data is read when it is sent, so a bill is sent with all its
// items. Nothing is noted while sync is off, or while sync itself writes pulled data (no echo back to the server).
const SYNC_ON = `NOT EXISTS (SELECT 1 FROM sync_applying)
  AND EXISTS (SELECT 1 FROM sync_config WHERE key = 'enabled' AND value = '1')`;
// products and customers are "last edit wins". Sales also touch products.updated_at, so the time of the last real EDIT
// is kept apart in sync_meta (otherwise a sale would make a phone look newer than an edit made on the other phone).
const note = (name: string, event: string, table: string, entity: string, when = SYNC_ON, meta = false) => `
CREATE TRIGGER ${name} AFTER ${event} ON ${table}
WHEN ${when}
BEGIN
  INSERT INTO sync_outbox (entity, entity_id) VALUES ('${entity}', NEW.id);${
    meta ? `\n  INSERT OR REPLACE INTO sync_meta (entity, entity_id, edited_at) VALUES ('${entity}', NEW.id, NEW.updated_at);` : ''
  }
END;`;

export const V5_SQL = `
CREATE TABLE sync_outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL
);

CREATE TABLE sync_applying (
  flag INTEGER NOT NULL
);

-- sync's own settings (own table: the triggers must work even on a database that is mid-upgrade)
CREATE TABLE sync_meta (
  entity TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  edited_at TEXT NOT NULL,
  PRIMARY KEY (entity, entity_id)
);

CREATE TABLE sync_config (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);
${note('sync_products_insert', 'INSERT', 'products', 'product', SYNC_ON, true)}
${note('sync_products_update', 'UPDATE OF name, aliases_json, barcode, unit, price_paisa, low_stock_milli, is_active', 'products', 'product', SYNC_ON, true)}
${note('sync_customers_insert', 'INSERT', 'customers', 'customer', SYNC_ON, true)}
${note('sync_customers_update', 'UPDATE OF name, phone', 'customers', 'customer', SYNC_ON, true)}
${note('sync_bills_insert', 'INSERT', 'bills', 'bill')}
${note('sync_bills_cancel', 'UPDATE OF bill_status', 'bills', 'bill', `${SYNC_ON} AND NEW.bill_status = 'cancelled' AND OLD.bill_status <> 'cancelled'`)}
${note('sync_ledger_insert', 'INSERT', 'customer_ledger', 'customer_ledger')}
${note('sync_payments_insert', 'INSERT', 'bill_payments', 'bill_payment')}
${note('sync_stock_insert', 'INSERT', 'stock_movements', 'stock_movement')}
`;

/** The account's profile as this phone knows it, and the changes still waiting to reach the cloud. */
export const V7_SQL = `
CREATE TABLE IF NOT EXISTS account_profile (
  account_id TEXT PRIMARY KEY NOT NULL,
  email TEXT,
  full_name TEXT NOT NULL DEFAULT '',
  avatar_url TEXT,
  photo_uri TEXT,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS app_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  account_id TEXT NOT NULL,
  type TEXT NOT NULL,
  payload TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  UNIQUE (account_id, type)
);
`;

export const V6_SQL = `
CREATE TABLE IF NOT EXISTS google_accounts (
  account_id TEXT PRIMARY KEY NOT NULL,
  shop_id TEXT UNIQUE NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (shop_id) REFERENCES shops(id)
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
${V4_SQL}${V5_SQL}
${V6_SQL}
${V7_SQL}
`;
