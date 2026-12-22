import { randomUUID } from 'expo-crypto';

import { computeBill } from '@/domain/billing';
import { MoneyError, type Paisa } from '@/domain/money';

import { getDatabase } from '@/data/db/database';
import { writeTransaction } from '@/data/db/writeQueue';
import { requireActiveShopId } from '@/data/repositories/shopRepository';
import type { BillPaymentStatus, CreateBillInput, BillRecord } from '@/domain/records';

import { prepareBillLines, writeBillLines } from './billLines';
import { getBillById } from './billQueries';
export type { BillPaymentMethod, StockMovementType, StockMovementRecord, BillPaymentStatus, CreateBillItemInput, CreateBillInput, BillItemRecord, BillRecord, CancelBillResult } from '@/domain/records';

function requirePaisa(value: number, label: string): Paisa {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new MoneyError(`Enter a valid ${label}.`);
  }

  return value;
}

export async function createBill(
  input: CreateBillInput,
): Promise<BillRecord> {
  if (!Array.isArray(input.items) || input.items.length === 0) {
    throw new Error('Add at least one item to the bill.');
  }

  const db = await getDatabase();
  const shopId = await requireActiveShopId();

  if (input.voiceSession && input.voiceSession.shopId !== shopId) {
    throw new Error('The active shop has changed.');
  }

  const discountPaisa = requirePaisa(input.discountPaisa ?? 0, 'discount');
  const paidPaisa = requirePaisa(input.paidPaisa, 'paid amount');

  const customerId = input.customerId?.trim() || null;
  const paymentMethod = input.paymentMethod ?? null;

  if (
    paymentMethod !== null &&
    !['cash', 'bank', 'other'].includes(paymentMethod)
  ) {
    throw new Error('Select a valid payment method.');
  }

  if (paidPaisa > 0 && !paymentMethod) {
    throw new Error('Select a payment method for the received amount.');
  }

  if (input.notes && input.notes.length > 1000) {
    throw new Error('Bill notes cannot exceed 1000 characters.');
  }

  const clientBillId = input.clientBillId?.trim() || null;
  let billId = randomUUID();
  const now = new Date().toISOString();

  await writeTransaction(db, async () => {
    if (input.voiceSession) {
      const session = await db.getFirstAsync<{ shop_id: string }>(
        `SELECT a.shop_id
         FROM google_accounts a
         JOIN device_settings active
           ON active.setting_key = 'active_shop_id'
           AND active.setting_value = a.shop_id
         JOIN device_settings session
           ON session.setting_key = 'session_active'
           AND session.setting_value = '1'
         WHERE a.account_id = ? AND a.shop_id = ?`,
        input.voiceSession.accountId,
        shopId,
      );

      if (!session) {
        throw new Error('The voice billing session is no longer active.');
      }

      if (!clientBillId) {
        throw new Error('Voice billing requires a unique bill ID.');
      }
    }

    if (clientBillId) {
      const existing = await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM bills WHERE shop_id = ? AND client_bill_id = ?`,
        shopId,
        clientBillId,
      );

      if (existing) {
        // Already saved by an earlier tap: give that bill back, change nothing.
        billId = existing.id;
        return;
      }
    }

    if (customerId) {
      const customer = await db.getFirstAsync<{ id: string }>(
        `SELECT id FROM customers
         WHERE id = ? AND shop_id = ?`,
        customerId,
        shopId,
      );

      if (!customer) {
        throw new Error('Selected customer was not found in this shop.');
      }
    }

    const { preparedItems, lineInputs } = await prepareBillLines(db, shopId, input.items);

    // The same function the Bill screen uses for its preview.
    const totals = computeBill(lineInputs, discountPaisa, paidPaisa);

    if (totals.issues.includes('discount_exceeds_subtotal')) {
      throw new Error('Discount cannot exceed the bill subtotal.');
    }

    if (totals.issues.includes('paid_exceeds_total')) {
      throw new Error('Received amount cannot exceed the bill total.');
    }

    const { subtotalPaisa, totalPaisa, outstandingPaisa } = totals;

    if (outstandingPaisa > 0 && !customerId) {
      throw new Error(
        'Select a customer to save an outstanding balance.',
      );
    }

    const paymentStatus: BillPaymentStatus =
      paidPaisa === totalPaisa
        ? 'paid'
        : paidPaisa > 0
          ? 'partial'
          : 'udhaar';

    // Task 17: the phone that made the shop numbers 001, 002 ...; a phone that joined later numbers K3-001, K3-002 ...
    // (its own short code), so two phones never make the same bill number while offline.
    const code = (
      await db.getFirstAsync<{ value: string }>("SELECT value FROM sync_config WHERE key = 'device_code'")
    )?.value;
    const numberRow = code
      ? await db.getFirstAsync<{ next_number: number }>(
          `SELECT COALESCE(MAX(CAST(SUBSTR(bill_number, ?) AS INTEGER)), 0) + 1 AS next_number
           FROM bills WHERE shop_id = ? AND bill_number LIKE ? ESCAPE '\\'`,
          code.length + 2,
          shopId,
          `${code}-%`,
        )
      : await db.getFirstAsync<{ next_number: number }>(
          `SELECT COALESCE(MAX(CAST(bill_number AS INTEGER)), 0) + 1
           AS next_number
           FROM bills
           WHERE shop_id = ?`,
          shopId,
        );

    const serial = String(numberRow?.next_number ?? 1).padStart(3, '0');
    const billNumber = code ? `${code}-${serial}` : serial;

    await db.runAsync(
      `INSERT INTO bills (
        id, shop_id, bill_number, customer_id, bill_status,
        subtotal_paisa, discount_paisa, total_paisa, paid_paisa,
        payment_status, payment_method, notes, created_at, updated_at,
        client_bill_id
      ) VALUES (?, ?, ?, ?, 'finalized', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      billId,
      shopId,
      billNumber,
      customerId,
      subtotalPaisa,
      discountPaisa,
      totalPaisa,
      paidPaisa,
      paymentStatus,
      paymentMethod,
      input.notes?.trim() || null,
      now,
      now,
      clientBillId,
    );

    await writeBillLines(db, { shopId, billId, billNumber, now }, preparedItems, totals);

    if (outstandingPaisa > 0 && customerId) {
      await db.runAsync(
        `INSERT INTO customer_ledger (
          id, shop_id, customer_id, bill_id, entry_type,
          direction, amount_paisa, payment_method, notes, created_at
        ) VALUES (?, ?, ?, ?, 'bill_udhaar', 'debit', ?, NULL, ?, ?)`,
        randomUUID(),
        shopId,
        customerId,
        billId,
        outstandingPaisa,
        `Outstanding balance for bill ${billNumber}`,
        now,
      );
    }

    // The cart is now a bill: its saved draft goes in the same transaction.
    if (!input.voiceSession) {
      await db.runAsync('DELETE FROM cart_drafts WHERE shop_id = ?', shopId);
    }
  });

  const bill = await getBillById(billId);

  if (!bill) {
    throw new Error('Bill was saved but could not be retrieved.');
  }

  return bill;
}

export { getBillById, listBills } from './billQueries';
export { cancelBill } from './billCancel';
