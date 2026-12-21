import type { OrderStatus } from '@kfs/shared';

export type { OrderStatus };

export interface OrderAddress {
  readonly label: string | null;
  readonly text: string;
  readonly details: string | null;
}

export interface MerchantOrder {
  readonly id: string;
  readonly orderNumber: string;
  readonly status: OrderStatus;
  readonly restaurantId: string;
  readonly cityId: string;
  readonly customerId: string;
  readonly subtotalPiastres: number;
  readonly deliveryFeePiastres: number;
  readonly discountPiastres: number;
  readonly totalPiastres: number;
  readonly customerNote: string | null;
  readonly address: OrderAddress;
  /** Postgres timestamps, kept as returned so ordering can use microseconds. */
  readonly placedAt: string;
  readonly updatedAt: string;
  readonly confirmedAt: string | null;
  readonly deliveredAt: string | null;
  readonly cancelledAt: string | null;
  readonly cancellationReason: string | null;
  readonly itemCount: number;
}

export interface OrderLineOption {
  readonly id: string;
  readonly name: string;
  readonly priceDeltaPiastres: number;
}

export interface OrderLine {
  readonly id: string;
  readonly name: string;
  readonly unitPricePiastres: number;
  readonly quantity: number;
  readonly optionsDeltaPiastres: number;
  readonly lineTotalPiastres: number;
  readonly options: readonly OrderLineOption[];
}

export interface OrderTimelineEntry {
  readonly id: string;
  readonly fromStatus: OrderStatus | null;
  readonly toStatus: OrderStatus;
  readonly note: string | null;
  readonly at: string;
}

export interface OrderDetails {
  readonly order: MerchantOrder;
  readonly lines: readonly OrderLine[];
  readonly timeline: readonly OrderTimelineEntry[];
}

export interface OrderContact {
  readonly fullName: string | null;
  readonly phone: string | null;
}

export interface RestaurantSummary {
  readonly id: string;
  readonly name: string;
  readonly cityId: string;
  readonly isAcceptingOrders: boolean;
  readonly role: 'owner' | 'manager' | 'staff';
}
