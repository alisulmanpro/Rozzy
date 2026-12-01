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
      price: 150,
      stockQuantity: 10,
      lowStockThreshold: 2,
      isActive: true,
      createdAt: '',
      updatedAt: '',
    },
    quantity: 2,
    unitPrice: 150,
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
    expect(consumed[0].quantity).toBe(2);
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
