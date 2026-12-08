/** Words for a customer's balance and ledger (Task 7: out of the screen, tested without React). */
import { formatPaisa, rupeesToPaisa, type Paisa } from './money';
import type { CustomerLedgerEntry } from './records';

export function formatDateTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-PK', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export function ledgerTitle(entry: CustomerLedgerEntry): string {
  if (entry.entry_type === 'bill_udhaar') return entry.bill_number ? `Bill #${entry.bill_number}` : 'Udhaar added';
  if (entry.entry_type === 'payment_received') {
    return `Payment wasool hui${entry.payment_method ? ` (${entry.payment_method.toUpperCase()})` : ''}`;
  }
  return entry.notes || 'Balance adjustment';
}

/** Positive = the customer owes us; negative = advance. */
export function balanceLabel(outstanding: Paisa): string {
  if (outstanding > 0) return 'Kul udhaar baqi';
  if (outstanding < 0) return 'Customer ka advance / Jama raqam';
  return 'Hisaab bebaak (0 baqi)';
}

export function balanceShort(outstanding: Paisa): string {
  if (outstanding > 0) return `Kul baqi: ${formatPaisa(outstanding)}`;
  if (outstanding < 0) return `Advance jama: ${formatPaisa(-outstanding)}`;
  return 'Hisaab bebaak';
}

export type PaymentCheck =
  | { ok: false; error: string }
  | { ok: true; amountPaisa: Paisa; /** Ask first when part or all of it becomes advance. */ confirm: string | null };

export function checkPayment(amountText: string, outstanding: Paisa): PaymentCheck {
  let amountPaisa = 0;
  try {
    amountPaisa = rupeesToPaisa(amountText);
  } catch {
    amountPaisa = 0;
  }
  if (amountPaisa <= 0) return { ok: false, error: 'Durust raqam enter karein (zero se zyada).' };

  if (outstanding <= 0) {
    return {
      ok: true,
      amountPaisa,
      confirm: `Customer ka koi udhaar baqi nahi hai.\nYeh poori raqam (${formatPaisa(amountPaisa)}) customer ke advance / jama balance mein darj hogi.\n\nKya aap jari rakhna chahte hain?`,
    };
  }
  if (amountPaisa > outstanding) {
    return {
      ok: true,
      amountPaisa,
      confirm: `Customer ka kul udhaar ${formatPaisa(outstanding)} hai.\nAap ${formatPaisa(amountPaisa)} wasool kar rahe hain.\n\nExtra ${formatPaisa(amountPaisa - outstanding)} customer ke advance / jama balance mein darj hoga.\n\nKya aap jari rakhna chahte hain?`,
    };
  }
  return { ok: true, amountPaisa, confirm: null };
}
