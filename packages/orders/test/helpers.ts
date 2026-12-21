import type { MerchantOrder } from '../src/types';

export function buildOrder(overrides: Partial<MerchantOrder> = {}): MerchantOrder {
  return {
    id: 'ee000000-0000-0000-0000-000000000001',
    orderNumber: 'KFS-000001',
    status: 'pending',
    restaurantId: 'f1000000-0000-0000-0000-000000000001',
    cityId: 'b1000000-0000-0000-0000-00000000000a',
    customerId: 'c1000000-0000-0000-0000-000000000001',
    subtotalPiastres: 10_000,
    deliveryFeePiastres: 1_500,
    discountPiastres: 0,
    totalPiastres: 11_500,
    customerNote: null,
    address: { label: 'المنزل', text: 'شارع الجيش', details: null },
    placedAt: '2026-12-23T10:00:00+00:00',
    updatedAt: '2026-12-23T10:00:00+00:00',
    confirmedAt: null,
    deliveredAt: null,
    cancelledAt: null,
    cancellationReason: null,
    itemCount: 2,
    ...overrides,
  };
}
