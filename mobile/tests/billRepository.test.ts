/**
 * createBill against a REAL SQLite (node:sqlite) with the real schema.
 * Proves that the database, the Bill screen preview and the receipt numbers agree.
 */
import { INITIAL_SCHEMA_SQL, DATABASE_VERSION } from '@/core/database/schema';
import { getDatabase } from '@/core/database/database';
import {
  createBill,
  getBillById,
} from '@/core/database/repositories/billRepository';
import { computeBill } from '@/domain/billing';
import { formatPaisa } from '@/domain/money';
import { formatStoredQuantity } from '@/domain/quantity';
import {
  addPendingToCart,
  cartCreateBillItem,
  cartLineInput,
  newCartItem,
  previewCart,
} from '@/features/billing/cart';
import type { ProductRecord } from '@/core/database/repositories/productRepository';

import { makeProduct } from './helpers/fixtures';
import { createExpoDbAdapter, openMemoryDb, type RawDb } from './helpers/sqlite';

jest.mock('expo-crypto', () => ({
  randomUUID: () => require('crypto').randomUUID(),
}));

jest.mock('@/core/database/database', () => ({
  getDatabase: jest.fn(),
}));

let rawDb: RawDb;

function insertProduct(
  id: string,
  name: string,
  unit: string,
  pricePaisa: number,
  stockMilli: number,
) {
  rawDb.exec(`
    INSERT INTO products (id, shop_id, name, unit, price_paisa, stock_milli, low_stock_milli, is_active, created_at, updated_at)
    VALUES ('${id}', 'shop1', '${name}', '${unit}', ${pricePaisa}, ${stockMilli}, 0, 1, datetime('now'), datetime('now'));
  `);
}

function stockOf(id: string): number {
  return (rawDb.prepare('SELECT stock_milli FROM products WHERE id = ?').get(id) as { stock_milli: number }).stock_milli;
}

beforeEach(() => {
  rawDb = openMemoryDb();
  rawDb.exec(INITIAL_SCHEMA_SQL);
  rawDb.exec(`PRAGMA user_version = ${DATABASE_VERSION};`);
  rawDb.exec(`
    INSERT INTO shops (id, name, created_at, updated_at) VALUES ('shop1', 'Test Shop', datetime('now'), datetime('now'));
    INSERT INTO device_settings (setting_key, setting_value, updated_at) VALUES ('active_shop_id', 'shop1', datetime('now'));
    INSERT INTO customers (id, shop_id, name, created_at, updated_at) VALUES ('cust1', 'shop1', 'Ahmed', datetime('now'), datetime('now'));
  `);
  // Ata Rs 40/kg with 50 kg, Anday Rs 360/dozen with 5 dozen, Doodh Rs 200/litre with 10 litre
  insertProduct('ata', 'Ata', 'kg', 4000, 50000);
  insertProduct('anday', 'Anday', 'dozen', 36000, 60000);
  insertProduct('doodh', 'Doodh', 'litre', 20000, 10000);

  (getDatabase as jest.Mock).mockResolvedValue(createExpoDbAdapter(rawDb));
});

describe('createBill: exact money and stock', () => {
  it('"3 kilo atta 100 rupee kilo k hisab se" -> Atta 3 kg Rs 300.00', async () => {
    const bill = await createBill({
      items: [{ productId: 'ata', quantity: '3', unit: 'kg', unitPrice: '100', priceUnit: 'kg' }],
      paidPaisa: 30000,
      paymentMethod: 'cash',
    });

    expect(bill.items).toHaveLength(1);
    expect(bill.items[0].quantity_milli).toBe(3000);
    expect(bill.items[0].unit).toBe('kg');
    expect(formatPaisa(bill.items[0].line_total_paisa)).toBe('Rs. 300.00');
    expect(bill.total_paisa).toBe(30000);
    expect(stockOf('ata')).toBe(47000);
  });

  it('"2 anday 120 rupe dargen k hisab se" -> Rs 20.00, no rounding error', async () => {
    const bill = await createBill({
      items: [{ productId: 'anday', quantity: '2', unit: 'piece', unitPrice: '120', priceUnit: 'dozen' }],
      paidPaisa: 2000,
      paymentMethod: 'cash',
    });

    const item = bill.items[0];
    expect(item.unit).toBe('piece'); // spoken unit is kept
    expect(item.quantity_milli).toBe(2000);
    expect(formatStoredQuantity(item.quantity_milli, item.unit)).toBe('2');
    expect(item.unit_price_paisa).toBe(1000); // Rs 10 per piece
    expect(formatPaisa(item.line_total_paisa)).toBe('Rs. 20.00');
    // 5 dozen - 2 pieces = 58 pieces, exactly
    expect(stockOf('anday')).toBe(58000);
  });

  it('B4: 2 anday at the catalogue price Rs 360/dozen is Rs 60.00 (not 60.01)', async () => {
    const bill = await createBill({
      items: [{ productId: 'anday', quantity: 2, unit: 'piece' }],
      paidPaisa: 6000,
      paymentMethod: 'cash',
    });

    expect(bill.items[0].line_total_paisa).toBe(6000);
  });

  it('uses the catalogue price only when no price was said', async () => {
    const bill = await createBill({
      items: [{ productId: 'ata', quantity: '2.5' }],
      paidPaisa: 10000,
      paymentMethod: 'cash',
    });

    expect(bill.items[0].line_total_paisa).toBe(10000); // 2.5 kg x Rs 40
    expect(bill.items[0].unit).toBe('kg');
  });

  it('a spoken line total is billed exactly (3 kg for Rs 100)', async () => {
    const bill = await createBill({
      items: [{ productId: 'ata', quantity: '3', unit: 'kg', lineTotal: '100' }],
      paidPaisa: 10000,
      paymentMethod: 'cash',
    });

    expect(bill.items[0].line_total_paisa).toBe(10000);
    expect(bill.total_paisa).toBe(10000);
  });

  it('500 gram of a kg product is sold as 500 gram and deducts 0.5 kg of stock', async () => {
    const bill = await createBill({
      items: [{ productId: 'ata', quantity: '500', unit: 'gram', unitPrice: '200', priceUnit: 'kg' }],
      paidPaisa: 10000,
      paymentMethod: 'cash',
    });

    expect(bill.items[0].unit).toBe('gram');
    expect(bill.items[0].quantity_milli).toBe(500);
    expect(bill.items[0].line_total_paisa).toBe(10000);
    expect(stockOf('ata')).toBe(49500);
  });

  it('records the stock movement in milli-units', async () => {
    await createBill({
      items: [{ productId: 'doodh', quantity: '1.5', unit: 'litre' }],
      paidPaisa: 30000,
      paymentMethod: 'cash',
    });

    const movement = rawDb
      .prepare("SELECT * FROM stock_movements WHERE product_id = 'doodh'")
      .get() as { quantity_milli: number; previous_stock_milli: number; resulting_stock_milli: number };

    expect(movement.quantity_milli).toBe(-1500);
    expect(movement.previous_stock_milli).toBe(10000);
    expect(movement.resulting_stock_milli).toBe(8500);
  });

  it('selling 0.1 kg ten times leaves exactly 0 (no 0.30000000000000004 drift)', async () => {
    insertProduct('zeera', 'Zeera', 'kg', 80000, 1000); // 1 kg

    for (let i = 0; i < 10; i += 1) {
      await createBill({
        items: [{ productId: 'zeera', quantity: '0.1', unit: 'kg' }],
        paidPaisa: 8000,
        paymentMethod: 'cash',
      });
    }

    expect(stockOf('zeera')).toBe(0);
  });

  it('can bill a custom item that is not in the catalogue, without touching stock', async () => {
    const bill = await createBill({
      items: [{ productName: 'Chai cup', quantity: '3', unit: 'piece', unitPrice: '25' }],
      paidPaisa: 7500,
      paymentMethod: 'cash',
    });

    expect(bill.items[0].line_total_paisa).toBe(7500);
    expect(rawDb.prepare('SELECT count(*) AS c FROM stock_movements').get()).toEqual({ c: 0 });
  });
});

describe('createBill: total = sum(lines) - discount', () => {
  it('works out subtotal, discount, total and udhaar in whole paisa', async () => {
    const bill = await createBill({
      items: [
        { productId: 'ata', quantity: '3', unit: 'kg', unitPrice: '100', priceUnit: 'kg' }, // 300.00
        { productId: 'anday', quantity: '2', unit: 'piece', unitPrice: '120', priceUnit: 'dozen' }, // 20.00
      ],
      customerId: 'cust1',
      discountPaisa: 2050, // Rs 20.50
      paidPaisa: 20000,
      paymentMethod: 'cash',
    });

    expect(bill.subtotal_paisa).toBe(32000);
    expect(bill.discount_paisa).toBe(2050);
    expect(bill.total_paisa).toBe(29950);
    expect(bill.subtotal_paisa - bill.discount_paisa).toBe(bill.total_paisa);
    expect(bill.items.reduce((sum, i) => sum + i.line_total_paisa, 0)).toBe(bill.subtotal_paisa);
    expect(bill.outstandingPaisa).toBe(9950);
    expect(bill.payment_status).toBe('partial');

    const ledger = rawDb
      .prepare("SELECT amount_paisa FROM customer_ledger WHERE bill_id = ?")
      .get(bill.id) as { amount_paisa: number };
    expect(ledger.amount_paisa).toBe(9950);
  });

  it('the Bill screen preview, the database and the receipt show the same numbers', async () => {
    const ata: ProductRecord = makeProduct({ id: 'ata', name: 'Ata', unit: 'kg', pricePaisa: 4000 });
    const anday: ProductRecord = makeProduct({ id: 'anday', name: 'Anday', unit: 'dozen', pricePaisa: 36000 });
    let key = 0;
    const nextKey = () => `k${(key += 1)}`;

    // 1 kg Ata from the product list, 2 anday said as "120 rupe dargen k hisab se",
    // and 3 kg Ata said with a total of Rs 100
    let cart = [newCartItem(nextKey(), ata)];
    cart = addPendingToCart(
      cart,
      [
        {
          product: anday,
          quantityMilli: 2000,
          unit: 'piece',
          pricing: { kind: 'per_unit', pricePaisa: 12000, priceUnit: 'dozen' },
        },
        {
          product: ata,
          quantityMilli: 3000,
          unit: 'kg',
          pricing: { kind: 'total', totalPaisa: 10000 },
        },
      ],
      nextKey,
    );
    expect(cart).toHaveLength(3);

    const discountPaisa = 333;
    const preview = previewCart(cart, discountPaisa, null);

    const bill = await createBill({
      items: cart.map(cartCreateBillItem),
      discountPaisa,
      paidPaisa: Math.max(0, preview.totals.totalPaisa),
      paymentMethod: 'cash',
    });

    // screen == database
    expect(bill.subtotal_paisa).toBe(preview.totals.subtotalPaisa);
    expect(bill.total_paisa).toBe(preview.totals.totalPaisa);
    expect(bill.items.map((i) => i.line_total_paisa)).toEqual(preview.lineTotals);

    // database == receipt (the receipt reads the same stored paisa)
    const receipt = await getBillById(bill.id);
    expect(receipt?.total_paisa).toBe(bill.total_paisa);
    expect(formatPaisa(receipt!.total_paisa)).toBe(formatPaisa(preview.totals.totalPaisa));

    // and all three equal a direct computeBill of the same lines
    const direct = computeBill(
      cart.map((item) => cartLineInput(item)!),
      discountPaisa,
    );
    expect(direct.totalPaisa).toBe(bill.total_paisa);
  });
});

describe('createBill: refusing bad bills', () => {
  it('refuses a discount bigger than the subtotal', async () => {
    await expect(
      createBill({
        items: [{ productId: 'ata', quantity: '1' }],
        discountPaisa: 4001,
        paidPaisa: 0,
      }),
    ).rejects.toThrow(/Discount cannot exceed/);
  });

  it('refuses a payment bigger than the total', async () => {
    await expect(
      createBill({
        items: [{ productId: 'ata', quantity: '1' }],
        paidPaisa: 4001,
        paymentMethod: 'cash',
      }),
    ).rejects.toThrow(/cannot exceed the bill total/);
  });

  it('refuses udhaar without a customer', async () => {
    await expect(
      createBill({ items: [{ productId: 'ata', quantity: '1' }], paidPaisa: 0 }),
    ).rejects.toThrow(/Select a customer/);
  });

  it('refuses a unit from another family (litre for a kg product)', async () => {
    await expect(
      createBill({
        items: [{ productId: 'ata', quantity: '1', unit: 'litre' }],
        paidPaisa: 0,
        customerId: 'cust1',
      }),
    ).rejects.toThrow(/sold in kg/);
  });

  it.each(['0', '-1', 'abc', '0.0004'])('refuses quantity %p', async (quantity) => {
    await expect(
      createBill({
        items: [{ productId: 'ata', quantity }],
        paidPaisa: 0,
        customerId: 'cust1',
      }),
    ).rejects.toThrow();
  });

  it('rolls everything back when one line fails (stock and bills untouched)', async () => {
    await expect(
      createBill({
        items: [
          { productId: 'ata', quantity: '2' },
          { productId: 'missing', quantity: '1' },
        ],
        paidPaisa: 0,
        customerId: 'cust1',
      }),
    ).rejects.toThrow(/no longer exists/);

    expect(stockOf('ata')).toBe(50000);
    expect(rawDb.prepare('SELECT count(*) AS c FROM bills').get()).toEqual({ c: 0 });
    expect(rawDb.prepare('SELECT count(*) AS c FROM stock_movements').get()).toEqual({ c: 0 });
  });
});
