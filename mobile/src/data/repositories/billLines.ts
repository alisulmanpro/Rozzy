/**
 * The lines of a new bill (Task 7: split out of createBill).
 * prepareBillLines checks every item against the shop's products; writeBillLines saves the
 * lines and takes the stock off, with an audit row per product.
 */
import { randomUUID } from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';

import type { BillLineInput, BillTotals, LinePricing } from '@/domain/billing';
import { MoneyError, rupeesToPaisa } from '@/domain/money';
import { areSameFamily, parseQuantityMilli } from '@/domain/quantity';
import type { ProductUnit } from '@/domain/catalogue/products';
import type { CreateBillItemInput } from '@/domain/records';

type ProductBillingRow = {
  id: string;
  name: string;
  unit: ProductUnit;
  price_paisa: number;
  stock_milli: number;
};

export type PreparedItem = {
  id: string;
  productId: string | null;
  productName: string;
  unit: ProductUnit;
  quantityMilli: number;
};

export async function prepareBillLines(
  db: SQLiteDatabase,
  shopId: string,
  items: readonly CreateBillItemInput[],
): Promise<{ preparedItems: PreparedItem[]; lineInputs: BillLineInput[] }> {
  const preparedItems: PreparedItem[] = [];
  const lineInputs: BillLineInput[] = [];

  for (const item of items) {
    let productId: string | null = null;
    let productName: string;
    let unit: ProductUnit;
    let defaultPricing: LinePricing | null = null;

    if (item.productId) {
      const product = await db.getFirstAsync<ProductBillingRow>(
        `SELECT id, name, unit, price_paisa, stock_milli
         FROM products
         WHERE id = ? AND shop_id = ? AND is_active = 1`,
        item.productId,
        shopId,
      );

      if (!product) {
        throw new Error(
          'A selected product no longer exists in this shop.',
        );
      }

      productId = product.id;
      productName = product.name;
      unit = item.unit ?? product.unit;

      if (!areSameFamily(unit, product.unit)) {
        throw new MoneyError(
          `${product.name} is sold in ${product.unit}, not ${unit}.`,
        );
      }

      // Use the catalogue rate only when no rate (or total) was given.
      defaultPricing = {
        kind: 'per_unit',
        pricePaisa: product.price_paisa,
        priceUnit: product.unit,
      };
    } else {
      productName = item.productName?.trim() ?? '';
      unit = item.unit ?? 'piece';

      if (!productName) {
        throw new Error('Custom item name is required.');
      }

      if (productName.length > 150) {
        throw new Error('Item name cannot exceed 150 characters.');
      }

      if (item.unitPrice === undefined && item.lineTotal === undefined) {
        throw new Error(`Enter a valid price for ${productName}.`);
      }
    }

    const quantityMilli = parseQuantityMilli(item.quantity, unit);

    let pricing: LinePricing;

    if (item.lineTotal !== undefined) {
      pricing = {
        kind: 'total',
        totalPaisa: rupeesToPaisa(item.lineTotal, 'item total'),
      };
    } else if (item.unitPrice !== undefined) {
      pricing = {
        kind: 'per_unit',
        pricePaisa: rupeesToPaisa(item.unitPrice, 'item price'),
        priceUnit: item.priceUnit ?? unit,
      };
    } else if (defaultPricing) {
      pricing = defaultPricing;
    } else {
      throw new Error(`Enter a valid price for ${productName}.`);
    }

    preparedItems.push({
      id: randomUUID(),
      productId,
      productName,
      unit,
      quantityMilli,
    });
    lineInputs.push({ quantityMilli, unit, pricing });
  }


  return { preparedItems, lineInputs };
}

export async function writeBillLines(
  db: SQLiteDatabase,
  bill: { shopId: string; billId: string; billNumber: string; now: string },
  preparedItems: readonly PreparedItem[],
  totals: BillTotals,
): Promise<void> {
  const { shopId, billId, billNumber, now } = bill;
  for (let index = 0; index < preparedItems.length; index += 1) {
    const item = preparedItems[index];
    const line = totals.lines[index];

    if (item.productId) {
      // Atomically deduct stock and retrieve exact instantaneous previous and resulting stock
      const stockResult = await db.getFirstAsync<{
        resulting_stock_milli: number;
        previous_stock_milli: number;
      }>(
        `UPDATE products
         SET stock_milli = stock_milli - ?, updated_at = ?
         WHERE id = ? AND shop_id = ? AND is_active = 1
         RETURNING
           stock_milli AS resulting_stock_milli,
           (stock_milli + ?) AS previous_stock_milli`,
        item.quantityMilli,
        now,
        item.productId,
        shopId,
        item.quantityMilli,
      );

      if (!stockResult) {
        throw new Error(
          `Product ${item.productName} is unavailable or changed while billing. Please try again.`,
        );
      }

      // Record stock movement audit trail entry with concurrency-safe values
      await db.runAsync(
        `INSERT INTO stock_movements (
          id, shop_id, product_id, bill_id, movement_type,
          quantity_milli, previous_stock_milli, resulting_stock_milli,
          notes, created_at
        ) VALUES (?, ?, ?, ?, 'sale', ?, ?, ?, ?, ?)`,
        randomUUID(),
        shopId,
        item.productId,
        billId,
        -item.quantityMilli,
        stockResult.previous_stock_milli,
        stockResult.resulting_stock_milli,
        `Sale in Bill #${billNumber}`,
        now,
      );
    }

    await db.runAsync(
      `INSERT INTO bill_items (
        id, bill_id, shop_id, product_id, product_name,
        quantity_milli, unit, unit_price_paisa, line_total_paisa, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      item.id,
      billId,
      shopId,
      item.productId,
      item.productName,
      item.quantityMilli,
      item.unit,
      line.unitPricePaisa,
      line.lineTotalPaisa,
      now,
    );
  }

}
