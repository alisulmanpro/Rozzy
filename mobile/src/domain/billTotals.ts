/**
 * Totals and the "can this bill be saved?" check for the Bill screen (Task 7).
 * Pure functions, so they are tested without a screen.
 */
import { cartLineInput, parseMoneyText, previewCart, type CartItem, type CartPreview } from './cart';
import type { Paisa } from './money';
import { formatQuantity } from './quantity';

export type BillTotalsInput = {
  items: readonly CartItem[];
  discount: string;
  paidAmount: string;
  paymentType: string;
};

export type BillTotals = {
  preview: CartPreview;
  discountPaisa: Paisa;
  subtotalPaisa: Paisa;
  totalPaisa: Paisa;
  paidPaisa: Paisa;
  outstandingPaisa: Paisa;
};

export function billTotals(input: BillTotalsInput): BillTotals {
  const discountPaisa = parseMoneyText(input.discount) ?? 0;
  const paidInput = input.paidAmount.trim() === '' ? null : (parseMoneyText(input.paidAmount) ?? 0);

  // the same function createBill uses, so what you see is what gets saved
  const preview = previewCart(input.items, discountPaisa, null);
  const totalPaisa = Math.max(0, preview.totals.totalPaisa);
  // Cash with nothing typed means "paid in full"
  const paidPaisa = paidInput ?? (input.paymentType === 'Cash' ? totalPaisa : 0);

  return {
    preview,
    discountPaisa,
    subtotalPaisa: preview.totals.subtotalPaisa,
    totalPaisa,
    paidPaisa,
    outstandingPaisa: Math.max(0, totalPaisa - paidPaisa),
  };
}

export type LowStockLine = { name: string; requested: string; available: string; unit: string };

export type BillCheck =
  | { ok: true; lowStock: LowStockLine[] }
  | { ok: false; title: string; message: string };

/** Everything that must be right before Save. Low stock is allowed, but the shopkeeper is asked first. */
export function checkBill(items: readonly CartItem[], totals: BillTotals, hasCustomer: boolean): BillCheck {
  if (items.length === 0) {
    return { ok: false, title: 'Bill khaali hai', message: 'Pehle kam az kam ek product add karein.' };
  }

  const lowStock: LowStockLine[] = [];

  for (const item of items) {
    const line = cartLineInput(item);

    if (!line) {
      return {
        ok: false,
        title: 'Quantity ya rate ghalat hai',
        message: `${item.product.name} ki quantity aur rate sahi enter karein.`,
      };
    }

    const free = line.pricing.kind === 'total' ? line.pricing.totalPaisa <= 0 : line.pricing.pricePaisa <= 0;
    if (free) {
      return { ok: false, title: 'Rate ghalat hai', message: `${item.product.name} ka rate Rs 0 se zyada enter karein.` };
    }

    if (line.quantityMilli > item.product.stockMilli) {
      lowStock.push({
        name: item.product.name,
        requested: formatQuantity(line.quantityMilli, item.unit),
        available: formatQuantity(item.product.stockMilli, item.unit),
        unit: item.unit,
      });
    }
  }

  if (totals.preview.totals.issues.includes('discount_exceeds_subtotal')) {
    return { ok: false, title: 'Discount ghalat hai', message: 'Discount subtotal se zyada nahi ho sakta.' };
  }
  if (totals.paidPaisa > totals.totalPaisa) {
    return { ok: false, title: 'Payment ghalat hai', message: 'Received amount total se zyada nahi ho sakta.' };
  }
  if (totals.outstandingPaisa > 0 && !hasCustomer) {
    return {
      ok: false,
      title: 'Customer select karein',
      message: 'Udhaar ya partial payment ke liye customer zaroori hai.',
    };
  }

  return { ok: true, lowStock };
}

export function lowStockMessage(lines: readonly LowStockLine[]): string {
  const details = lines
    .map((i) => `• ${i.name}: Chahiye ${i.requested} ${i.unit} (Available: ${i.available} ${i.unit})`)
    .join('\n');
  return `Mandarja zail products ka stock kam/khatam hai:\n\n${details}\n\nKya aap negative stock ke sath bill save karna chahte hain?`;
}
