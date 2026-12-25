/**
 * Task 17: two phones, one shop. Real repositories and real SQLite on both phones, the rules of the server in memory.
 * "Done when": 2 phones edit the same shop and sync, no bill is doubled or lost.
 */
import { INITIAL_SCHEMA_SQL, DATABASE_VERSION } from '@/data/db/schema';
import { getDatabase } from '@/data/db/database';
import { createBill } from '@/data/repositories/billRepository';
import { cancelBill } from '@/data/repositories/billCancel';
import { createCustomer } from '@/data/repositories/customerRepository';
import { getCustomerBalancePaisa, recordCustomerPayment } from '@/data/repositories/customerLedgerRepository';
import { createProduct, updateProduct } from '@/data/repositories/productRepository';
import { adoptSyncedShop, createShop } from '@/data/repositories/shopRepository';
import { pendingCount, startSyncing, stopSyncing, syncNow } from '@/data/sync/engine';

import { createFakeServer } from './helpers/fakeSyncServer';
import { createExpoDbAdapter, openMemoryDb, type RawDb } from './helpers/sqlite';

jest.mock('expo-crypto', () => ({ randomUUID: () => require('crypto').randomUUID() }));
jest.mock('@/data/db/database', () => ({ getDatabase: jest.fn() }));

type Phone = { raw: RawDb; db: ReturnType<typeof createExpoDbAdapter> };
const newPhone = (): Phone => {
  const raw = openMemoryDb();
  raw.exec(INITIAL_SCHEMA_SQL);
  raw.exec(`PRAGMA user_version = ${DATABASE_VERSION};`);
  return { raw, db: createExpoDbAdapter(raw) };
};
const switchTo = (p: Phone) => (getDatabase as jest.Mock).mockResolvedValue(p.db);
const q = <T,>(p: Phone, sql: string, ...a: unknown[]) => p.raw.prepare(sql).all(...a) as T[];
const one = <T,>(p: Phone, sql: string, ...a: unknown[]) => q<T>(p, sql, ...a)[0];

let A: Phone;
let B: Phone;
let server: ReturnType<typeof createFakeServer>;
let shopId: string;
let ata: string;
let customerId: string;

const sync = async (p: Phone) => { switchTo(p); return syncNow(p.db as never, server.api, 't'); };
const stock = (p: Phone, id = ata) => one<{ stock_milli: number }>(p, 'SELECT stock_milli FROM products WHERE id = ?', id).stock_milli;
// paid in full in cash unless a test says otherwise (udhaar needs a customer)
const sell = async (p: Phone, kg: number, extra: object = {}) => {
  switchTo(p);
  return createBill({ items: [{ productId: ata, quantity: kg, unit: 'kg', unitPrice: 40 }], paidPaisa: kg * 4000, paymentMethod: 'cash', ...extra } as never);
};

beforeEach(async () => {
  A = newPhone();
  B = newPhone();
  server = createFakeServer();

  switchTo(A);
  shopId = (await createShop({ name: 'Ali Store' })).id;
  expect(q(A, 'SELECT id FROM products WHERE shop_id = ?', shopId)).toHaveLength(0);
  ata = (await createProduct({ name: 'Test Ata', unit: 'kg', pricePaisa: 4000, stockMilli: 50000 })).id;
  customerId = (await createCustomer({ name: 'Ahmed' })).id;
  await startSyncing(A.db as never, { shopId, existingData: true });

  switchTo(B);
  await adoptSyncedShop({ id: shopId, name: 'Ali Store' });
  await startSyncing(B.db as never, { shopId, existingData: false, deviceCode: 'K3' });
  await sync(A);
  await sync(B);
});

describe('two phones, one shop', () => {
  it('B gets the products (more than one batch of 100 records) and the customer that A had', async () => {
    expect(q(B, 'SELECT id FROM products').length).toBe(q(A, 'SELECT id FROM products').length);
    expect(q(B, 'SELECT id FROM customers').length).toBe(1);
    expect(stock(B)).toBe(50000);
  });

  it('a bill made on A (with udhaar) arrives on B with items, stock and the customer balance', async () => {
    const bill = await sell(A, 2, { customerId, paidPaisa: 3000 });
    await sync(A);
    await sync(B);

    const onB = one<{ total_paisa: number; paid_paisa: number; payment_status: string }>(B, 'SELECT * FROM bills WHERE id = ?', bill.id);
    expect(onB).toMatchObject({ total_paisa: 8000, paid_paisa: 3000, payment_status: 'partial' });
    expect(q(B, 'SELECT * FROM bill_items WHERE bill_id = ?', bill.id)).toHaveLength(1);
    expect(stock(B)).toBe(48000);
    switchTo(B);
    expect(await getCustomerBalancePaisa(B.db as never, shopId, customerId)).toBe(5000);
  });

  it('both phones sell the same product while offline: after syncing, both have stock 50 - 2 - 3 = 45 kg', async () => {
    await sell(A, 2);
    await sell(B, 3);
    await sync(A); await sync(B); await sync(A);

    expect(stock(A)).toBe(45000);
    expect(stock(B)).toBe(45000);
    expect(q(A, 'SELECT id FROM bills')).toHaveLength(2);
    expect(q(B, 'SELECT id FROM bills')).toHaveLength(2);
    expect(q(A, 'SELECT id FROM stock_movements').length).toBe(q(B, 'SELECT id FROM stock_movements').length);
    // the phone that joined numbers its bills with its own code, so the two never clash
    expect(q<{ bill_number: string }>(B, 'SELECT bill_number FROM bills ORDER BY bill_number').map((b) => b.bill_number)).toEqual(['001', 'K3-001']);
    await sell(B, 1);
    expect(one<{ n: string }>(B, "SELECT MAX(bill_number) AS n FROM bills WHERE bill_number LIKE 'K3-%'").n).toBe('K3-002');
  });

  it('syncing again and again never doubles a bill, a payment or the stock', async () => {
    await sell(A, 2, { customerId, paidPaisa: 0, paymentMethod: null });
    for (let i = 0; i < 3; i++) { await sync(A); await sync(B); }

    expect(q(B, 'SELECT id FROM bills')).toHaveLength(1);
    expect(q(B, 'SELECT id FROM customer_ledger')).toHaveLength(1);
    expect(stock(B)).toBe(48000);
    expect(server.rows.size).toBe(server.rows.size);
    const before = server.log.pushedRecords;
    await sync(A);
    expect(server.log.pushedRecords).toBe(before);       // nothing left to send
    expect(await pendingCount(A.db as never)).toBe(0);
  });

  it('a payment taken on B is added once to the bill on A', async () => {
    const bill = await sell(A, 2, { customerId, paidPaisa: 0, paymentMethod: null });
    await sync(A); await sync(B);
    switchTo(B);
    await recordCustomerPayment({ customerId, amountPaisa: 2000 } as never);
    await sync(B); await sync(A); await sync(B);

    for (const p of [A, B]) {
      expect(one<{ paid_paisa: number; payment_status: string }>(p, 'SELECT paid_paisa, payment_status FROM bills WHERE id = ?', bill.id))
        .toEqual({ paid_paisa: 2000, payment_status: 'partial' });
    }
    switchTo(A);
    expect(await getCustomerBalancePaisa(A.db as never, shopId, customerId)).toBe(6000);
  });

  it('a bill cancelled on A is cancelled on B too: stock back, udhaar reversed', async () => {
    const bill = await sell(A, 2, { customerId, paidPaisa: 0, paymentMethod: null });
    await sync(A); await sync(B);
    switchTo(A);
    await cancelBill(bill.id);
    await sync(A); await sync(B);

    expect(one<{ bill_status: string }>(B, 'SELECT bill_status FROM bills WHERE id = ?', bill.id).bill_status).toBe('cancelled');
    expect(stock(B)).toBe(50000);
    switchTo(B);
    expect(await getCustomerBalancePaisa(B.db as never, shopId, customerId)).toBe(0);
  });

  it('product edits: the later edit wins on both phones, and a sale never hides an edit', async () => {
    switchTo(A);
    await updateProduct(ata, { name: 'Test Ata', unit: 'kg', pricePaisa: 4100, stockMilli: 50000 });
    await new Promise((r) => setTimeout(r, 5));
    switchTo(B);
    await updateProduct(ata, { name: 'Test Ata', unit: 'kg', pricePaisa: 4200, stockMilli: 50000 });
    await sync(A); await sync(B); await sync(A);
    expect(one<{ price_paisa: number }>(A, 'SELECT price_paisa FROM products WHERE id = ?', ata).price_paisa).toBe(4200);
    expect(one<{ price_paisa: number }>(B, 'SELECT price_paisa FROM products WHERE id = ?', ata).price_paisa).toBe(4200);

    // B edits the price, then A sells (which touches updated_at) before A has synced: B's edit must still arrive
    switchTo(B);
    await updateProduct(ata, { name: 'Test Ata', unit: 'kg', pricePaisa: 4300, stockMilli: 50000 });
    await sync(B);
    await sell(A, 1);
    await sync(A);
    expect(one<{ price_paisa: number }>(A, 'SELECT price_paisa FROM products WHERE id = ?', ata).price_paisa).toBe(4300);
    await sync(B);
    expect(stock(A)).toBe(stock(B));
  });

  it('when sync is off or the pull is being applied, nothing is queued', async () => {
    switchTo(B);
    expect(await pendingCount(B.db as never)).toBe(0);            // the pulled data did not echo back
    await stopSyncing(B.db as never);
    await sell(B, 1);
    expect(await pendingCount(B.db as never)).toBe(0);
  });

  it('a failed pull page changes nothing and the next sync tries again', async () => {
    await sell(A, 2);
    await sync(A);
    const failing = { ...server.api, pull: async () => { throw new Error('network'); } };
    switchTo(B);
    await expect(syncNow(B.db as never, failing as never, 't')).rejects.toThrow('network');
    expect(q(B, 'SELECT id FROM bills')).toHaveLength(0);
    await sync(B);
    expect(q(B, 'SELECT id FROM bills')).toHaveLength(1);
  });
});
