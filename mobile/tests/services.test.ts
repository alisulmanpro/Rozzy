/**
 * Task 7: screens get their data through createAppServices(). Tests swap in fakes,
 * and every write reports what it changed so the right screens read again (Task 8).
 */
jest.mock('@/data/repositories/productRepository', () => ({
  createProduct: jest.fn(async (input: { name: string }) => ({ id: 'p1', ...input })),
  listProducts: jest.fn(async () => []),
  getProductById: jest.fn(),
  updateProduct: jest.fn(),
  deleteProduct: jest.fn(async () => {
    throw new Error('in use');
  }),
}));

import { createAppServices, type BillService } from '@/data/services';

describe('createAppServices', () => {
  it('uses a fake service when a test passes one', async () => {
    const fakeBills: BillService = {
      create: jest.fn(),
      cancel: jest.fn(),
      getById: jest.fn(async () => null),
      list: jest.fn(async () => []),
    };
    const services = createAppServices({ bills: fakeBills });
    expect(services.bills).toBe(fakeBills);
    await expect(services.bills.list()).resolves.toEqual([]);
  });

  it('reports a successful write, and only after it succeeded', async () => {
    const changed = jest.fn();
    const services = createAppServices({}, changed);

    await services.products.create({ name: 'Cheeni', unit: 'kg', pricePaisa: 15000 });
    expect(changed).toHaveBeenCalledWith('products');

    changed.mockClear();
    await expect(services.products.remove('p1')).rejects.toThrow('in use');
    expect(changed).not.toHaveBeenCalled();

    await services.products.list('');
    expect(changed).not.toHaveBeenCalled();
  });
});
