import type { ProductRecord, CreateProductInput, UpdateProductInput } from '@/domain/records';
import { randomUUID } from 'expo-crypto';

import { MAX_QUANTITY_MILLI } from '@/domain/quantity';
import type { ProductUnit } from '@/domain/catalogue/products';

import { getDatabase } from '@/data/db/database';
import { enqueueWrite, likeContains } from '@/data/db/writeQueue';
import { requireActiveShopId } from '@/data/repositories/shopRepository';

type ProductRow = {
  id: string;
  shop_id: string;
  name: string;
  aliases_json: string;
  barcode: string | null;
  unit: ProductUnit;
  price_paisa: number;
  stock_milli: number;
  low_stock_milli: number;
  is_active: number;
  created_at: string;
  updated_at: string;
};

function mapProduct(row: ProductRow): ProductRecord {
  let aliases: string[] = [];

  try {
    const parsed: unknown = JSON.parse(row.aliases_json);
    if (Array.isArray(parsed)) {
      aliases = parsed.filter(
        (value): value is string => typeof value === 'string',
      );
    }
  } catch {
    aliases = [];
  }

  return {
    id: row.id,
    shop_id: row.shop_id,
    name: row.name,
    aliases,
    barcode: row.barcode,
    unit: row.unit,
    pricePaisa: row.price_paisa,
    stockMilli: row.stock_milli,
    lowStockMilli: row.low_stock_milli,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function validateProduct(input: CreateProductInput): void {
  if (!input.name.trim()) {
    throw new Error('Product name is required.');
  }

  if (!Number.isSafeInteger(input.pricePaisa) || input.pricePaisa < 0) {
    throw new Error('Enter a valid product price.');
  }

  const stockMilli = input.stockMilli ?? 0;

  if (
    !Number.isSafeInteger(stockMilli) ||
    Math.abs(stockMilli) > MAX_QUANTITY_MILLI
  ) {
    throw new Error('Enter a valid stock quantity.');
  }

  const lowStockMilli = input.lowStockMilli ?? 0;

  if (
    !Number.isSafeInteger(lowStockMilli) ||
    lowStockMilli < 0 ||
    lowStockMilli > MAX_QUANTITY_MILLI
  ) {
    throw new Error('Enter a valid low-stock threshold.');
  }
}


export async function createProduct(
  input: CreateProductInput,
): Promise<ProductRecord> {
  validateProduct(input);

  const db = await getDatabase();
  const shopId = await requireActiveShopId();
  const id = randomUUID();
  const now = new Date().toISOString();

  const aliases = [
    ...new Set(
      (input.aliases ?? [])
        .map((alias) => alias.trim())
        .filter(Boolean),
    ),
  ];

  await enqueueWrite(() => db.runAsync(
    `INSERT INTO products (
      id, shop_id, name, aliases_json, barcode, unit,
      price_paisa, stock_milli, low_stock_milli,
      is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
    id,
    shopId,
    input.name.trim(),
    JSON.stringify(aliases),
    input.barcode?.trim() || null,
    input.unit,
    input.pricePaisa,
    input.stockMilli ?? 0,
    input.lowStockMilli ?? 0,
    now,
    now,
  ));

  const product = await getProductById(id);

  if (!product) {
    throw new Error('Product was saved but could not be retrieved.');
  }

  return product;
}

export async function getProductById(
  productId: string,
): Promise<ProductRecord | null> {
  const db = await getDatabase();
  const shopId = await requireActiveShopId();

  const row = await db.getFirstAsync<ProductRow>(
    `SELECT * FROM products
     WHERE id = ? AND shop_id = ? AND is_active = 1`,
    productId,
    shopId,
  );

  return row ? mapProduct(row) : null;
}

/** Search runs in SQL (name, aliases, barcode), not by loading every product into JS. `limit` caps the rows. */
export async function listProducts(
  search = '',
  limit?: number,
): Promise<ProductRecord[]> {
  const db = await getDatabase();
  const shopId = await requireActiveShopId();
  const text = search.trim();
  const pattern = likeContains(text);

  const rows = await db.getAllAsync<ProductRow>(
    `SELECT * FROM products
     WHERE shop_id = ? AND is_active = 1
       AND (
         ? = ''
         OR name LIKE ? ESCAPE '\\'
         OR aliases_json LIKE ? ESCAPE '\\'
         OR COALESCE(barcode, '') LIKE ? ESCAPE '\\'
       )
     ORDER BY name COLLATE NOCASE ASC
     ${limit ? 'LIMIT ?' : ''}`,
    shopId,
    text,
    pattern,
    pattern,
    pattern,
    ...(limit ? [limit] : []),
  );

  return rows.map(mapProduct);
}

export async function updateProduct(
  productId: string,
  input: UpdateProductInput,
): Promise<ProductRecord> {
  validateProduct(input);

  const db = await getDatabase();
  const shopId = await requireActiveShopId();
  const now = new Date().toISOString();

  const aliases = [
    ...new Set(
      (input.aliases ?? [])
        .map((alias) => alias.trim())
        .filter(Boolean),
    ),
  ];

  const result = await enqueueWrite(() => db.runAsync(
    `UPDATE products SET
      name = ?,
      aliases_json = ?,
      barcode = ?,
      unit = ?,
      price_paisa = ?,
      stock_milli = ?,
      low_stock_milli = ?,
      updated_at = ?
     WHERE id = ? AND shop_id = ? AND is_active = 1`,
    input.name.trim(),
    JSON.stringify(aliases),
    input.barcode?.trim() || null,
    input.unit,
    input.pricePaisa,
    input.stockMilli ?? 0,
    input.lowStockMilli ?? 0,
    now,
    productId,
    shopId,
  ));

  if (result.changes === 0) {
    throw new Error('Product not found in the active shop.');
  }

  const updated = await getProductById(productId);

  if (!updated) {
    throw new Error('Updated product could not be retrieved.');
  }

  return updated;
}

export async function deleteProduct(productId: string): Promise<void> {
  const db = await getDatabase();
  const shopId = await requireActiveShopId();

  const result = await enqueueWrite(() => db.runAsync(
    `UPDATE products
     SET is_active = 0, updated_at = ?
     WHERE id = ? AND shop_id = ? AND is_active = 1`,
    new Date().toISOString(),
    productId,
    shopId,
  ));

  if (result.changes === 0) {
    throw new Error('Product not found in the active shop.');
  }
}

export {
  seedShopCatalogue,
  isShopCatalogueSeeded,
  ensureShopCatalogueSeeded,
} from '@/data/repositories/catalogueSeeder';
export type { ProductRecord, CreateProductInput, UpdateProductInput } from '@/domain/records';

