import type { CartDraftService } from '@/data/services';
import type { ProductRecord } from '@/domain/records';
import { billTotals, checkBill } from '@/domain/billTotals';
import { startCartDraftSync } from '@/state/cartDraftSync';
import { draftFromCart, useCartStore, type BillDraft } from '@/state/cartStore';
import { bumpData, useDataVersionStore } from '@/state/dataVersion';

const cheeni: ProductRecord = {
  id: 'p1',
  shop_id: 's1',
  name: 'Cheeni',
  aliases: [],
  barcode: null,
  unit: 'kg',
  pricePaisa: 15000,
  stockMilli: 5000,
  lowStockMilli: 1000,
  isActive: true,
  createdAt: '',
  updatedAt: '',
};

const cart = () => useCartStore.getState();

function fakeDrafts(initial: BillDraft | null = null) {
  let stored = initial;
  const drafts: CartDraftService = {
    save: jest.fn(async (d) => {
      stored = d as BillDraft;
    }),
    load: jest.fn(async () => stored as never),
    clear: jest.fn(async () => {
      stored = null;
    }),
  };
  return { drafts, stored: () => stored };
}

beforeEach(() => {
  cart().reset();
  jest.useRealTimers();
});

describe('cart store (Task 8)', () => {
  it('+ on the same product adds one more unit to the same line', () => {
    cart().addProduct(cheeni);
    cart().addProduct(cheeni);
    expect(cart().items).toHaveLength(1);
    expect(cart().items[0].quantity).toBe('2');
    expect(cart().items[0].key).toBe('line-1');
  });

  it('typing a rate releases a spoken fixed total, and junk text is refused', () => {
    cart().addPending([{ product: cheeni, quantityMilli: 3000, unit: 'kg', pricing: { kind: 'total', totalPaisa: 30000 } }]);
    const key = cart().items[0].key;
    expect(cart().items[0].fixedTotalPaisa).toBe(30000);

    cart().updateItem(key, 'price', 'abc');
    expect(cart().items[0].fixedTotalPaisa).toBe(30000);

    cart().updateItem(key, 'price', '120');
    expect(cart().items[0]).toMatchObject({ price: '120', fixedTotalPaisa: null });
  });

  it('reset gives a new bill id (B14: one id per bill)', () => {
    const first = cart().clientBillId;
    cart().reset();
    expect(cart().clientBillId).not.toBe(first);
  });

  it('restore keeps lines added before the draft loaded, with keys that do not clash', () => {
    cart().addProduct(cheeni); // line-1, e.g. added by voice before the draft loaded
    const draft: BillDraft = {
      clientBillId: 'bill-from-draft',
      cart: [{ ...cart().items[0], key: 'line-1', product: { ...cheeni, id: 'p9', name: 'Ata' } }],
      customer: null,
      discount: '10',
      paidAmount: '',
      paymentType: 'Cash',
      paymentMethod: 'cash',
    };
    cart().restore(draft);

    expect(cart().clientBillId).toBe('bill-from-draft');
    expect(cart().items.map((i) => i.product.name)).toEqual(['Ata', 'Cheeni']);
    expect(new Set(cart().items.map((i) => i.key)).size).toBe(2);
    cart().addProduct({ ...cheeni, id: 'p5' });
    expect(new Set(cart().items.map((i) => i.key)).size).toBe(3);
  });
});

describe('cart draft sync', () => {
  it('loads the saved draft, then saves after the delay', async () => {
    jest.useFakeTimers();
    cart().addProduct(cheeni);
    const saved = draftFromCart(cart());
    cart().reset();

    const { drafts, stored } = fakeDrafts(saved);
    const sync = startCartDraftSync(drafts, 400);
    await sync.ready;
    expect(cart().items).toHaveLength(1);
    expect(cart().clientBillId).toBe(saved.clientBillId);

    cart().setDiscount('5');
    expect(drafts.save).not.toHaveBeenCalled();
    jest.advanceTimersByTime(400);
    await Promise.resolve();
    expect(drafts.save).toHaveBeenCalledTimes(1);
    expect(stored()?.discount).toBe('5');

    // an empty cart clears the draft
    cart().removeItem(cart().items[0].key);
    await sync.flush();
    expect(drafts.clear).toHaveBeenCalled();
    sync.stop();
  });

  it('after stop nothing is saved', async () => {
    jest.useFakeTimers();
    const { drafts } = fakeDrafts();
    const sync = startCartDraftSync(drafts, 400);
    await sync.ready;
    sync.stop();
    cart().addProduct(cheeni);
    jest.advanceTimersByTime(1000);
    expect(drafts.save).not.toHaveBeenCalled();
  });
});

describe('bill totals and checks (Task 7: out of the screen)', () => {
  it('Cash with nothing typed is paid in full; Udhaar needs a customer', () => {
    cart().addProduct(cheeni);
    const cash = billTotals({ items: cart().items, discount: '0', paidAmount: '', paymentType: 'Cash' });
    expect(cash).toMatchObject({ totalPaisa: 15000, paidPaisa: 15000, outstandingPaisa: 0 });
    expect(checkBill(cart().items, cash, false)).toEqual({ ok: true, lowStock: [] });

    const udhaar = billTotals({ items: cart().items, discount: '0', paidAmount: '0', paymentType: 'Udhaar' });
    expect(checkBill(cart().items, udhaar, false)).toMatchObject({ ok: false, title: 'Customer select karein' });
    expect(checkBill(cart().items, udhaar, true).ok).toBe(true);
  });

  it('flags low stock but still lets the bill save after asking', () => {
    cart().addProduct(cheeni);
    cart().updateItem(cart().items[0].key, 'quantity', '7');
    const totals = billTotals({ items: cart().items, discount: '0', paidAmount: '', paymentType: 'Cash' });
    const check = checkBill(cart().items, totals, false);
    expect(check.ok && check.lowStock[0]).toMatchObject({ name: 'Cheeni', requested: '7', available: '5' });
  });

  it('refuses an empty bill, a zero rate and a discount above the subtotal', () => {
    const none = billTotals({ items: [], discount: '0', paidAmount: '', paymentType: 'Cash' });
    expect(checkBill([], none, false)).toMatchObject({ ok: false, title: 'Bill khaali hai' });

    cart().addProduct(cheeni);
    cart().updateItem(cart().items[0].key, 'price', '0');
    const free = billTotals({ items: cart().items, discount: '0', paidAmount: '', paymentType: 'Cash' });
    expect(checkBill(cart().items, free, false)).toMatchObject({ ok: false, title: 'Rate ghalat hai' });

    cart().updateItem(cart().items[0].key, 'price', '150');
    const big = billTotals({ items: cart().items, discount: '500', paidAmount: '', paymentType: 'Cash' });
    expect(checkBill(cart().items, big, false)).toMatchObject({ ok: false, title: 'Discount ghalat hai' });
  });
});

describe('data versions', () => {
  it('bump moves only the kinds that changed', () => {
    const before = useDataVersionStore.getState().versions;
    bumpData('products', 'bills');
    const after = useDataVersionStore.getState().versions;
    expect(after.products).toBe(before.products + 1);
    expect(after.bills).toBe(before.bills + 1);
    expect(after.customers).toBe(before.customers);
  });
});
