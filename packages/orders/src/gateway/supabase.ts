import { isOrderStatus, type OrderStatus } from '@kfs/shared';
import type { ChannelStatus } from '../connection';
import type { CancelOrderInput, MerchantOrdersGateway, UpdateStatusInput } from '../service';
import type {
  MerchantOrder,
  OrderContact,
  OrderLine,
  OrderLineOption,
  OrderTimelineEntry,
  RestaurantSummary,
} from '../types';

export interface RawError {
  readonly code?: string | null;
  readonly message?: string | null;
}

export interface QueryResult {
  readonly data: unknown;
  readonly error: RawError | null;
}

interface SelectChainLike extends PromiseLike<QueryResult> {
  eq(column: string, value: string): SelectChainLike;
  order(column: string, options?: { ascending?: boolean }): SelectChainLike;
  limit(count: number): SelectChainLike;
  maybeSingle(): PromiseLike<QueryResult>;
}

interface FromLike {
  select(columns?: string): SelectChainLike;
}

export interface RealtimePayloadLike {
  readonly new: unknown;
  readonly old: unknown;
}

export interface RealtimeChannelLike {
  unsubscribe(): void;
  on(
    event: 'postgres_changes',
    filter: { event: string; schema: string; table: string; filter?: string },
    callback: (payload: RealtimePayloadLike) => void,
  ): RealtimeChannelLike;
  subscribe(callback: (status: string) => void): RealtimeChannelLike;
}

/**
 * Structural subset of the Supabase client. Declaring it here keeps this package
 * free of a runtime dependency and lets the tests drive a fake client.
 */
export interface SupabaseOrdersLike {
  from(table: string): FromLike;
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<QueryResult>;
  channel(name: string): RealtimeChannelLike;
}

export interface RawOrderRow {
  readonly id: string;
  readonly order_number: string;
  readonly status: string;
  readonly restaurant_id: string;
  readonly city_id: string;
  readonly customer_id: string;
  readonly subtotal_piastres: number;
  readonly delivery_fee_piastres: number;
  readonly discount_piastres: number;
  readonly total_piastres: number;
  readonly customer_note: string | null;
  readonly address_snapshot: unknown;
  readonly placed_at: string;
  readonly updated_at: string;
  readonly confirmed_at: string | null;
  readonly delivered_at: string | null;
  readonly cancelled_at: string | null;
  readonly cancellation_reason: string | null;
  readonly order_items?: readonly { readonly count?: number }[];
}

export interface RawLineRow {
  readonly id: string;
  readonly name_snapshot: string;
  readonly unit_price_piastres: number;
  readonly quantity: number;
  readonly options_delta_piastres: number;
  readonly line_total_piastres: number;
  readonly order_item_options?: readonly RawOptionRow[];
}

export interface RawOptionRow {
  readonly id: string;
  readonly name_snapshot: string;
  readonly price_delta_piastres: number;
}

export interface RawTimelineRow {
  readonly id: string;
  readonly from_status: string | null;
  readonly to_status: string;
  readonly note: string | null;
  readonly created_at: string;
}

export class OrdersGatewayError extends Error {
  readonly code: string | null;

  constructor(error: RawError | null) {
    super(error?.message ?? 'orders gateway error');
    this.name = 'OrdersGatewayError';
    this.code = error?.code ?? null;
  }
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asOptionalString(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function asNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function statusOf(value: unknown): OrderStatus {
  return typeof value === 'string' && isOrderStatus(value) ? value : 'pending';
}

function mapAddress(snapshot: unknown): MerchantOrder['address'] {
  const source =
    typeof snapshot === 'object' && snapshot !== null ? (snapshot as Record<string, unknown>) : {};
  return {
    label: asOptionalString(source.label),
    text: asString(source.text),
    details: asOptionalString(source.details),
  };
}

export function mapOrderRow(row: RawOrderRow): MerchantOrder {
  const counts = Array.isArray(row.order_items) ? row.order_items : [];
  const itemCount = counts.reduce((sum, entry) => sum + asNumber(entry.count), 0);
  return {
    id: row.id,
    orderNumber: row.order_number,
    status: statusOf(row.status),
    restaurantId: row.restaurant_id,
    cityId: row.city_id,
    customerId: row.customer_id,
    subtotalPiastres: asNumber(row.subtotal_piastres),
    deliveryFeePiastres: asNumber(row.delivery_fee_piastres),
    discountPiastres: asNumber(row.discount_piastres),
    totalPiastres: asNumber(row.total_piastres),
    customerNote: asOptionalString(row.customer_note),
    address: mapAddress(row.address_snapshot),
    placedAt: row.placed_at,
    updatedAt: row.updated_at,
    confirmedAt: asOptionalString(row.confirmed_at),
    deliveredAt: asOptionalString(row.delivered_at),
    cancelledAt: asOptionalString(row.cancelled_at),
    cancellationReason: asOptionalString(row.cancellation_reason),
    itemCount,
  };
}

export function mapLineRow(row: RawLineRow): OrderLine {
  const options: OrderLineOption[] = (row.order_item_options ?? []).map((option) => ({
    id: option.id,
    name: option.name_snapshot,
    priceDeltaPiastres: asNumber(option.price_delta_piastres),
  }));
  return {
    id: row.id,
    name: row.name_snapshot,
    unitPricePiastres: asNumber(row.unit_price_piastres),
    quantity: asNumber(row.quantity),
    optionsDeltaPiastres: asNumber(row.options_delta_piastres),
    lineTotalPiastres: asNumber(row.line_total_piastres),
    options,
  };
}

export function mapTimelineRow(row: RawTimelineRow): OrderTimelineEntry {
  return {
    id: row.id,
    fromStatus:
      typeof row.from_status === 'string' && isOrderStatus(row.from_status)
        ? row.from_status
        : null,
    toStatus: statusOf(row.to_status),
    note: asOptionalString(row.note),
    at: row.created_at,
  };
}

function unwrap<T>(result: QueryResult, fallback: T): T {
  if (result.error !== null) throw new OrdersGatewayError(result.error);
  return (result.data ?? fallback) as T;
}

const BOARD_COLUMNS = '*, order_items(count)';
const BOARD_LIMIT = 200;

export interface SupabaseOrdersGatewayOptions {
  readonly userId: string;
}

export function createSupabaseOrdersGateway(
  client: SupabaseOrdersLike,
  options: SupabaseOrdersGatewayOptions,
): MerchantOrdersGateway {
  async function fetchOrder(orderId: string): Promise<MerchantOrder | null> {
    const result = await client
      .from('orders')
      .select(BOARD_COLUMNS)
      .eq('id', orderId)
      .maybeSingle();
    if (result.error !== null) throw new OrdersGatewayError(result.error);
    return result.data === null ? null : mapOrderRow(result.data as RawOrderRow);
  }

  return {
    async listRestaurants() {
      const result = await client
        .from('restaurant_members')
        .select('role, restaurant:restaurants(id,name_ar,city_id,is_accepting_orders)')
        .eq('user_id', options.userId);
      const rows = unwrap<readonly Record<string, unknown>[]>(result, []);
      const summaries: RestaurantSummary[] = [];
      for (const row of rows) {
        const restaurant = row.restaurant as Record<string, unknown> | null | undefined;
        if (restaurant === null || restaurant === undefined) continue;
        const role = row.role;
        summaries.push({
          id: asString(restaurant.id),
          name: asString(restaurant.name_ar),
          cityId: asString(restaurant.city_id),
          isAcceptingOrders: restaurant.is_accepting_orders === true,
          role: role === 'owner' || role === 'manager' || role === 'staff' ? role : 'staff',
        });
      }
      return summaries;
    },

    async listBoard(restaurantId) {
      const result = await client
        .from('orders')
        .select(BOARD_COLUMNS)
        .eq('restaurant_id', restaurantId)
        .order('placed_at', { ascending: false })
        .limit(BOARD_LIMIT);
      const rows = unwrap<readonly RawOrderRow[]>(result, []);
      return rows.map(mapOrderRow);
    },

    async loadDetails(orderId) {
      const order = await fetchOrder(orderId);
      if (order === null)
        throw new OrdersGatewayError({ code: 'P0002', message: 'ORDER_NOT_FOUND' });

      const linesResult = await client
        .from('order_items')
        .select('*, order_item_options(*)')
        .eq('order_id', orderId);
      const lines = unwrap<readonly RawLineRow[]>(linesResult, []).map(mapLineRow);

      const historyResult = await client
        .from('order_status_history')
        .select('*')
        .eq('order_id', orderId)
        .order('created_at', { ascending: true });
      const timeline = unwrap<readonly RawTimelineRow[]>(historyResult, []).map(mapTimelineRow);

      return { order, lines, timeline };
    },

    async loadContact(orderId) {
      const result = await client.rpc('order_contact', { p_order: orderId });
      const payload = unwrap<Record<string, unknown>>(result, {});
      return {
        fullName: asOptionalString(payload.full_name),
        phone: asOptionalString(payload.phone),
      } satisfies OrderContact;
    },

    async updateStatus(input: UpdateStatusInput) {
      const result = await client.rpc('update_order_status', {
        p_order: input.orderId,
        p_status: input.status,
        p_note: input.note ?? null,
      });
      unwrap(result, null);
      return fetchOrder(input.orderId);
    },

    async cancelOrder(input: CancelOrderInput) {
      const result = await client.rpc('cancel_order', {
        p_order: input.orderId,
        p_reason: input.reason,
      });
      unwrap(result, null);
      return fetchOrder(input.orderId);
    },
  };
}

export interface BoardSubscriptionHandlers {
  readonly onOrder: (order: MerchantOrder) => void;
  readonly onStatus: (status: ChannelStatus) => void;
}

export interface BoardSubscription {
  unsubscribe(): void;
}

/**
 * Subscribes to the orders of one restaurant. Realtime applies the same RLS
 * policies, so the filter is a convenience, not the authorization boundary.
 * The row arrives without its line count; `itemCount: 0` marks it for a re-read.
 */
export function subscribeToBoard(
  client: SupabaseOrdersLike,
  options: {
    readonly restaurantId: string;
    readonly handlers: BoardSubscriptionHandlers;
    readonly channelName?: string;
  },
): BoardSubscription {
  const { restaurantId, handlers } = options;
  const channel = client
    .channel(options.channelName ?? `restaurant-orders:${restaurantId}`)
    .on(
      'postgres_changes',
      {
        event: '*',
        schema: 'public',
        table: 'orders',
        filter: `restaurant_id=eq.${restaurantId}`,
      },
      (payload) => {
        const row = payload.new as RawOrderRow | null;
        if (row === null || typeof row !== 'object' || typeof row.id !== 'string') return;
        handlers.onOrder(mapOrderRow(row));
      },
    )
    .subscribe((status) => {
      handlers.onStatus(status as ChannelStatus);
    });

  return {
    unsubscribe() {
      channel.unsubscribe();
    },
  };
}
