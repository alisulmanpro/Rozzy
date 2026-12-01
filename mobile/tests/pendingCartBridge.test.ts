import {
  consumePendingCartItems,
  clearPendingCartItems,
  setPendingCartItems,
  type PendingCartItem,
} from '@/shared/utils/pendingCartBridge';

const mockItems: PendingCartItem[] = [
  {
    product: {
      id: 'p1',
      shop_id: 's1',
      name: 'Cheeni',
      aliases: [],
      barcode: null,
      unit: 'kg',
      pricePaisa: 15000,
      stockMilli: 10000,
      lowStockMilli: 2000,
      isActive: true,
      createdAt: '',
      updatedAt: '',
    },
    quantityMilli: 2000,
    unit: 'kg',
    pricing: { kind: 'per_unit', pricePaisa: 15000, priceUnit: 'kg' },
  },
];

describe('pendingCartBridge', () => {
  beforeEach(async () => {
    await clearPendingCartItems();
  });

  it('sets and consumes pending items', async () => {
    await setPendingCartItems(mockItems);
    const consumed = await consumePendingCartItems();
    expect(consumed).toHaveLength(1);
    expect(consumed[0].product.name).toBe('Cheeni');
    expect(consumed[0].quantityMilli).toBe(2000);
    expect(consumed[0].unit).toBe('kg');
    expect(consumed[0].pricing).toEqual({ kind: 'per_unit', pricePaisa: 15000, priceUnit: 'kg' });
  });

  it('is single-use: a second consume is empty (prevents duplicate additions)', async () => {
    await setPendingCartItems(mockItems);
    await consumePendingCartItems();
    const consumedSecond = await consumePendingCartItems();
    expect(consumedSecond).toHaveLength(0);
  });

  it('clears items on cancellation without consuming them', async () => {
    await setPendingCartItems(mockItems);
    await clearPendingCartItems();
    const consumedAfterCancel = await consumePendingCartItems();
    expect(consumedAfterCancel).toHaveLength(0);
  });
});
