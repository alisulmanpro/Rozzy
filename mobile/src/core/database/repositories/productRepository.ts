import { randomUUID } from 'expo-crypto';

import type { Paisa } from '@/domain/money';
import { MAX_QUANTITY_MILLI } from '@/domain/quantity';
import type { ProductUnit } from '@/shared/data/products';

import { getDatabase } from '../database';
import { enqueueWrite } from '../writeQueue';
import { getActiveShop } from './shopRepository';

export type ProductRecord = {
  id: string;
  shop_id: string;
  name: string;
  aliases: string[];
  barcode: string | null;
  unit: ProductUnit;
  /** Price per `unit`, in whole paisa. */
  pricePaisa: Paisa;
  /** Stock in milli-units (see domain/quantity.ts). Can be negative. */
  stockMilli: number;
  lowStockMilli: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateProductInput = {
  name: string;
  aliases?: string[];
  barcode?: string;
  unit: ProductUnit;
  pricePaisa: Paisa;
  stockMilli?: number;
  lowStockMilli?: number;
};

export type UpdateProductInput = CreateProductInput;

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

async function requireActiveShopId(): Promise<string> {
  const shop = await getActiveShop();

  if (!shop) {
    throw new Error('No active shop found. Please complete shop setup.');
  }

  return shop.id;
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

export async function listProducts(
  search = '',
): Promise<ProductRecord[]> {
  const db = await getDatabase();
  const shopId = await requireActiveShopId();
  const normalizedSearch = search.trim().toLowerCase();

  const rows = await db.getAllAsync<ProductRow>(
    `SELECT * FROM products
     WHERE shop_id = ? AND is_active = 1
     ORDER BY name COLLATE NOCASE ASC`,
    shopId,
  );

  const allProducts = rows.map(mapProduct);

  if (!normalizedSearch) {
    return allProducts;
  }

  return allProducts.filter(
    (product) =>
      product.name.toLowerCase().includes(normalizedSearch) ||
      product.aliases.some((alias) =>
        alias.toLowerCase().includes(normalizedSearch),
      ) ||
      (product.barcode ?? '').toLowerCase().includes(normalizedSearch),
  );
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
} from './catalogueSeeder';
