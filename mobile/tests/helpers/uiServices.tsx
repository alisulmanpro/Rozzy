/** Helpers for UI tests (Task 19): a provider with fake services, so no database or network is needed. */
import type { ReactNode } from 'react';

import { ServicesProvider } from '@/data/ServicesProvider';
import { createAppServices, type AppServices } from '@/data/services';
import type { ProductRecord, Shop } from '@/domain/records';

export const cheeni: ProductRecord = {
  id: 'p1', shop_id: 's1', name: 'Cheeni', aliases: [], barcode: null, unit: 'kg', pricePaisa: 15000,
  stockMilli: 5000, lowStockMilli: 1000, isActive: true, createdAt: '', updatedAt: '',
};

export function fakeServices(over: Record<string, unknown> = {}): AppServices {
  return createAppServices(over as never);
}

export function withServices(services: AppServices, children: ReactNode) {
  return <ServicesProvider services={services}>{children}</ServicesProvider>;
}

export type { Shop };
