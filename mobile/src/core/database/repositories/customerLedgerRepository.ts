import { randomUUID } from 'expo-crypto';

import { formatPaisa } from '@/domain/money';

import { getDatabase } from '../database';
import { writeTransaction } from '../writeQueue';
import { getActiveShop } from './shopRepository';

export type PaymentMethod = 'cash' | 'bank' | 'other';

export type CustomerLedgerEntry = {
  id: string;
  entry_type: 'bill_udhaar' | 'payment_received' | 'adjustment';
  direction: 'debit' | 'credit';
  amount_paisa: number;
  payment_method: string | null;
  notes: string | null;
  created_at: string;
  bill_number: string | null;
};

export type RecordPaymentInput = {
  customerId: string;
  amountPaisa: number; // whole paisa
  paymentMethod?: PaymentMethod;
  notes?: string;
};

/**
 * Returns all ledger history entries for a given customer in the active shop.
 */
export async function listCustomerLedger(
  customerId: string,
): Promise<CustomerLedgerEntry[]> {
  const db = await getDatabase();
  const shop = await getActiveShop();

  if (!shop) {
    throw new Error('No active shop found.');
  }

  return db.getAllAsync<CustomerLedgerEntry>(
    `SELECT
       l.id,
       l.entry_type,
       l.direction,
       l.amount_paisa,
       l.payment_method,
       l.notes,
       l.created_at,
       b.bill_number
     FROM customer_ledger l
     LEFT JOIN bills b
       ON b.id = l.bill_id AND b.shop_id = l.shop_id
     WHERE l.shop_id = ? AND l.customer_id = ?
     ORDER BY l.created_at DESC`,
    shop.id,
    customerId,
  );
}

/**
 * Records a customer repayment with atomic transaction safety and ledger credit entry.
 * Validates customer existence, positive non-zero amount, and valid payment method.
 */
export async function recordCustomerPayment(
  input: RecordPaymentInput,
): Promise<CustomerLedgerEntry> {
  const { customerId, amountPaisa, paymentMethod = 'cash', notes } = input;

  if (!customerId?.trim()) {
    throw new Error('Customer ID is required.');
  }

  if (!Number.isSafeInteger(amountPaisa) || amountPaisa <= 0) {
    throw new Error('Enter a valid payment amount greater than zero.');
  }

  const validMethods: PaymentMethod[] = ['cash', 'bank', 'other'];
  if (paymentMethod && !validMethods.includes(paymentMethod)) {
    throw new Error('Select a valid payment method (cash, bank, or other).');
  }

  if (notes && notes.length > 500) {
    throw new Error('Payment notes cannot exceed 500 characters.');
  }

  const db = await getDatabase();
  const shop = await getActiveShop();

  if (!shop) {
    throw new Error('No active shop found.');
  }

  // Verify customer belongs to the active shop
  const customer = await db.getFirstAsync<{ id: string; name: string }>(
    `SELECT id, name FROM customers WHERE id = ? AND shop_id = ?`,
    customerId,
    shop.id,
  );

  if (!customer) {
    throw new Error('Customer not found in the active shop.');
  }

  const entryId = randomUUID();
  const now = new Date().toISOString();

  await writeTransaction(db, async () => {
    const balance = await getCustomerBalancePaisa(db, shop.id, customerId);

    if (amountPaisa > balance) {
      throw new Error(
        `${customer.name} ka baqi sirf ${formatPaisa(balance)} hai. Is se zyada payment nahi li ja sakti.`,
      );
    }

    await db.runAsync(
      `INSERT INTO customer_ledger (
        id, shop_id, customer_id, bill_id, entry_type, direction,
        amount_paisa, payment_method, notes, created_at
      ) VALUES (?, ?, ?, NULL, 'payment_received', 'credit', ?, ?, ?, ?)`,
      entryId,
      shop.id,
      customerId,
      amountPaisa,
      paymentMethod,
      notes?.trim() || null,
      now,
    );

    await allocatePaymentToBills(db, {
      shopId: shop.id,
      customerId,
      ledgerEntryId: entryId,
      amountPaisa,
      paymentMethod,
      now,
    });
  });

  const entry = await db.getFirstAsync<CustomerLedgerEntry>(
    `SELECT
       l.id,
       l.entry_type,
       l.direction,
       l.amount_paisa,
       l.payment_method,
       l.notes,
       l.created_at,
       b.bill_number
     FROM customer_ledger l
     LEFT JOIN bills b
       ON b.id = l.bill_id AND b.shop_id = l.shop_id
     WHERE l.id = ? AND l.shop_id = ?`,
    entryId,
    shop.id,
  );

  if (!entry) {
    throw new Error('Payment entry was recorded but could not be retrieved.');
  }

  return entry;
}

type LedgerDb = Awaited<ReturnType<typeof getDatabase>>;

/** What the customer owes: udhaar (debit) minus payments and reversals (credit). */
export async function getCustomerBalancePaisa(
  db: LedgerDb,
  shopId: string,
  customerId: string,
): Promise<number> {
  const row = await db.getFirstAsync<{ balance: number }>(
    `SELECT COALESCE(SUM(CASE WHEN direction = 'debit' THEN amount_paisa ELSE -amount_paisa END), 0) AS balance
     FROM customer_ledger
     WHERE shop_id = ? AND customer_id = ?`,
    shopId,
    customerId,
  );

  return row?.balance ?? 0;
}

/**
 * B15, one rule: a payment pays the customer's oldest open bills first.
 * Each bill's paid amount and status (udhaar -> partial -> paid) follow, and
 * bill_payments records which payment paid which bill. So the sum of the open
 * bills always equals the ledger balance.
 */
async function allocatePaymentToBills(
  db: LedgerDb,
  args: {
    shopId: string;
    customerId: string;
    ledgerEntryId: string;
    amountPaisa: number;
    paymentMethod: PaymentMethod;
    now: string;
  },
): Promise<void> {
  let left = args.amountPaisa;

  const openBills = await db.getAllAsync<{ id: string; total_paisa: number; paid_paisa: number }>(
    `SELECT id, total_paisa, paid_paisa
     FROM bills
     WHERE shop_id = ? AND customer_id = ?
       AND bill_status = 'finalized'
       AND paid_paisa < total_paisa
     ORDER BY created_at ASC, rowid ASC`,
    args.shopId,
    args.customerId,
  );

  for (const bill of openBills) {
    if (left <= 0) break;

    const pay = Math.min(left, bill.total_paisa - bill.paid_paisa);
    const paid = bill.paid_paisa + pay;
    const status = paid === bill.total_paisa ? 'paid' : 'partial';

    await db.runAsync(
      `UPDATE bills
       SET paid_paisa = ?, payment_status = ?, payment_method = COALESCE(payment_method, ?), updated_at = ?
       WHERE id = ? AND shop_id = ?`,
      paid,
      status,
      args.paymentMethod,
      args.now,
      bill.id,
      args.shopId,
    );

    await db.runAsync(
      `INSERT INTO bill_payments (id, shop_id, bill_id, ledger_entry_id, amount_paisa, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      randomUUID(),
      args.shopId,
      bill.id,
      args.ledgerEntryId,
      pay,
      args.now,
    );

    left -= pay;
  }
}
