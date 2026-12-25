import type { MerchantOrder, OrderDetails, RestaurantSummary } from '@kfs/orders';
import { vi, type Mock } from 'vitest';
import type { BoardSubscriptionLike } from '../hooks/useMerchantBoard';
import type { MerchantOrdersService } from '@kfs/orders';

export function makeOrder(overrides: Partial<MerchantOrder> = {}): MerchantOrder {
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
    address: { label: 'المنزل', text: 'شارع الجيش، كفر الشيخ', details: null },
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

export const restaurant: RestaurantSummary = {
  id: 'f1000000-0000-0000-0000-000000000001',
  name: 'مطعم البركة',
  cityId: 'b1000000-0000-0000-0000-00000000000a',
  isAcceptingOrders: true,
  role: 'owner',
};

export function makeDetails(order: MerchantOrder): OrderDetails {
  return {
    order,
    lines: [
      {
        id: 'line-1',
        name: 'كشري وسط',
        unitPricePiastres: 4_000,
        quantity: 2,
        optionsDeltaPiastres: 500,
        lineTotalPiastres: 8_500,
        options: [{ id: 'opt-1', name: 'جبنة إضافية', priceDeltaPiastres: 500 }],
      },
    ],
    timeline: [
      {
        id: 'h1',
        fromStatus: null,
        toStatus: 'pending',
        note: null,
        at: '2026-12-23T10:00:00Z',
      },
    ],
  };
}

export interface FakeService extends MerchantOrdersService {
  readonly calls: {
    changeStatus: ReturnType<typeof vi.fn>;
    cancel: ReturnType<typeof vi.fn>;
    loadBoard: ReturnType<typeof vi.fn>;
    loadDetails: ReturnType<typeof vi.fn>;
    loadContact: ReturnType<typeof vi.fn>;
    loadRestaurants: ReturnType<typeof vi.fn>;
  };
}

export function makeService(overrides: Partial<MerchantOrdersService> = {}): FakeService {
  const calls = {
    changeStatus: vi.fn(async () => ({ ok: true as const, data: null })),
    cancel: vi.fn(async () => ({ ok: true as const, data: null })),
    loadBoard: vi.fn(async () => ({ ok: true as const, data: [] })),
    loadDetails: vi.fn(async () => ({ ok: true as const, data: makeDetails(makeOrder()) })),
    loadContact: vi.fn(async () => ({
      ok: true as const,
      data: { fullName: 'عميل أ', phone: '+201000000001' },
    })),
    loadRestaurants: vi.fn(async () => ({ ok: true as const, data: [restaurant] })),
  };
  return { ...calls, ...overrides, calls } as FakeService;
}

export interface FakeSubscription extends BoardSubscriptionLike {
  readonly handlers: {
    onOrder: (order: MerchantOrder) => void;
    onStatus: (status: 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED') => void;
  };
  readonly unsubscribe: Mock<() => void>;
  readonly emitOrder: (order: MerchantOrder) => void;
  readonly emitStatus: (status: 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED') => void;
}

export function makeSubscriptionFactory(): {
  subscribe: (handlers: {
    onOrder: (order: MerchantOrder) => void;
    onStatus: (status: 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED') => void;
  }) => FakeSubscription;
  readonly subscriptions: FakeSubscription[];
} {
  const subscriptions: FakeSubscription[] = [];
  const subscribe = (handlers: {
    onOrder: (order: MerchantOrder) => void;
    onStatus: (status: 'SUBSCRIBED' | 'CHANNEL_ERROR' | 'TIMED_OUT' | 'CLOSED') => void;
  }) => {
    const subscription: FakeSubscription = {
      handlers,
      unsubscribe: vi.fn<() => void>(),
      emitOrder: (order) => handlers.onOrder(order),
      emitStatus: (status) => handlers.onStatus(status),
    };
    subscriptions.push(subscription);
    return subscription;
  };
  return { subscribe, subscriptions };
}
