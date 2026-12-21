import { describe, expect, it, vi } from 'vitest';
import {
  createSupabaseOrdersGateway,
  mapOrderRow,
  subscribeToBoard,
  type QueryResult,
  type RawOrderRow,
  type SupabaseOrdersLike,
} from '../src/gateway/supabase';

interface ChainCall {
  readonly table: string;
  readonly columns: string | undefined;
  readonly filters: (readonly [string, string])[];
  readonly order?: { readonly column: string; readonly ascending: boolean };
  readonly limit?: number;
}

interface ChannelRecord {
  filter: string;
  callback: (payload: { new: unknown; old: unknown }) => void;
  status: (status: string) => void;
  readonly unsubscribe: () => void;
}

function createFakeClient(routes: {
  readonly tables: Record<string, unknown>;
  readonly rpc?: Record<string, unknown>;
}): {
  client: SupabaseOrdersLike;
  calls: ChainCall[];
  rpcCalls: { fn: string; args: Record<string, unknown> | undefined }[];
  channels: ChannelRecord[];
} {
  const calls: ChainCall[] = [];
  const rpcCalls: { fn: string; args: Record<string, unknown> | undefined }[] = [];
  const channels: ChannelRecord[] = [];
  const result = (value: unknown): QueryResult => ({ data: value ?? null, error: null });

  function chain(call: ChainCall, data: unknown) {
    const builder = {
      eq(column: string, value: string) {
        call.filters.push([column, value]);
        return builder;
      },
      order(column: string, options?: { ascending?: boolean }) {
        Object.assign(call, { order: { column, ascending: options?.ascending ?? true } });
        return builder;
      },
      limit(count: number) {
        Object.assign(call, { limit: count });
        return builder;
      },
      maybeSingle() {
        return Promise.resolve(result(data));
      },
      then(resolve: (value: QueryResult) => unknown, reject?: (reason: unknown) => unknown) {
        return Promise.resolve(result(data)).then(resolve, reject);
      },
    };
    return builder;
  }

  const client = {
    from(table: string) {
      return {
        select(columns?: string) {
          const call: ChainCall = { table, columns, filters: [] };
          calls.push(call);
          return chain(call, routes.tables[table]);
        },
      };
    },
    rpc(fn: string, args?: Record<string, unknown>) {
      rpcCalls.push({ fn, args });
      return Promise.resolve(result(routes.rpc?.[fn]));
    },
    channel() {
      const record: ChannelRecord = {
        filter: '',
        callback: () => undefined,
        status: () => undefined,
        unsubscribe: vi.fn(),
      };
      channels.push(record);
      const channel = {
        unsubscribe: record.unsubscribe,
        on(
          _event: 'postgres_changes',
          filter: { filter?: string },
          callback: (payload: { new: unknown; old: unknown }) => void,
        ) {
          record.filter = filter.filter ?? '';
          record.callback = callback;
          return channel;
        },
        subscribe(callback: (status: string) => void) {
          record.status = callback;
          return channel;
        },
      };
      return channel;
    },
  };

  return { client: client as unknown as SupabaseOrdersLike, calls, rpcCalls, channels };
}

const rawOrder: RawOrderRow = {
  id: 'ee000000-0000-0000-0000-000000000001',
  order_number: 'KFS-000001',
  status: 'pending',
  restaurant_id: 'f1000000-0000-0000-0000-000000000001',
  city_id: 'b1000000-0000-0000-0000-00000000000a',
  customer_id: 'c1000000-0000-0000-0000-000000000001',
  subtotal_piastres: 10_000,
  delivery_fee_piastres: 1_500,
  discount_piastres: 0,
  total_piastres: 11_500,
  customer_note: 'بدون شطة',
  address_snapshot: { label: 'المنزل', text: 'شارع الجيش', details: null },
  placed_at: '2026-12-23T10:00:00+00:00',
  updated_at: '2026-12-23T10:00:00+00:00',
  confirmed_at: null,
  delivered_at: null,
  cancelled_at: null,
  cancellation_reason: null,
  order_items: [{ count: 3 }],
};

describe('mapOrderRow', () => {
  it('maps snake_case rows and sums the line count', () => {
    const order = mapOrderRow(rawOrder);
    expect(order.orderNumber).toBe('KFS-000001');
    expect(order.itemCount).toBe(3);
    expect(order.address.text).toBe('شارع الجيش');
    expect(order.totalPiastres).toBe(11_500);
  });

  it('keeps an unknown status from breaking the board', () => {
    expect(mapOrderRow({ ...rawOrder, status: 'teleported' }).status).toBe('pending');
  });

  it('treats a missing count as zero, which marks the row for a re-read', () => {
    expect(mapOrderRow({ ...rawOrder, order_items: undefined }).itemCount).toBe(0);
  });
});

describe('createSupabaseOrdersGateway', () => {
  it('lists only the restaurants the user belongs to', async () => {
    const { client, calls } = createFakeClient({
      tables: {
        restaurant_members: [
          {
            role: 'owner',
            restaurant: {
              id: 'f1000000-0000-0000-0000-000000000001',
              // The table has name_ar only; the domain type keeps the short name.
              name_ar: 'مطعم أ',
              city_id: 'b1000000-0000-0000-0000-00000000000a',
              is_accepting_orders: true,
            },
          },
        ],
      },
    });
    const gateway = createSupabaseOrdersGateway(client, { userId: 'u1' });

    const restaurants = await gateway.listRestaurants();

    expect(restaurants).toEqual([
      {
        id: 'f1000000-0000-0000-0000-000000000001',
        name: 'مطعم أ',
        cityId: 'b1000000-0000-0000-0000-00000000000a',
        isAcceptingOrders: true,
        role: 'owner',
      },
    ]);
    expect(calls[0]?.filters).toContainEqual(['user_id', 'u1']);
  });

  it('asks for the newest 200 orders of one restaurant with their line count', async () => {
    const { client, calls } = createFakeClient({ tables: { orders: [rawOrder] } });
    const gateway = createSupabaseOrdersGateway(client, { userId: 'u1' });

    const board = await gateway.listBoard('f1000000-0000-0000-0000-000000000001');

    expect(board).toHaveLength(1);
    expect(calls[0]?.columns).toContain('order_items(count)');
    expect(calls[0]?.filters).toContainEqual([
      'restaurant_id',
      'f1000000-0000-0000-0000-000000000001',
    ]);
    expect(calls[0]?.order).toEqual({ column: 'placed_at', ascending: false });
    expect(calls[0]?.limit).toBe(200);
  });

  it('loads the lines with their options and the history in order', async () => {
    const { client, calls } = createFakeClient({
      tables: {
        orders: rawOrder,
        order_items: [
          {
            id: 'i1',
            name_snapshot: 'كشري',
            unit_price_piastres: 4_000,
            quantity: 2,
            options_delta_piastres: 500,
            line_total_piastres: 8_500,
            order_item_options: [
              { id: 'o1', name_snapshot: 'جبنة إضافية', price_delta_piastres: 500 },
            ],
          },
        ],
        order_status_history: [
          {
            id: 'h1',
            from_status: null,
            to_status: 'pending',
            note: null,
            created_at: '2026-12-23T10:00:00Z',
          },
        ],
      },
    });
    const gateway = createSupabaseOrdersGateway(client, { userId: 'u1' });

    const details = await gateway.loadDetails(rawOrder.id);

    expect(details.lines[0]?.options[0]?.name).toBe('جبنة إضافية');
    expect(details.lines[0]?.lineTotalPiastres).toBe(8_500);
    expect(details.timeline[0]?.toStatus).toBe('pending');
    const history = calls.find((call) => call.table === 'order_status_history');
    expect(history?.order).toEqual({ column: 'created_at', ascending: true });
  });

  it('reads the contact through the scoped RPC', async () => {
    const { client, rpcCalls } = createFakeClient({
      tables: {},
      rpc: {
        order_contact: { order_id: rawOrder.id, full_name: 'عميل أ', phone: '+201000000001' },
      },
    });
    const gateway = createSupabaseOrdersGateway(client, { userId: 'u1' });

    const contact = await gateway.loadContact(rawOrder.id);

    expect(contact).toEqual({ fullName: 'عميل أ', phone: '+201000000001' });
    expect(rpcCalls[0]).toEqual({ fn: 'order_contact', args: { p_order: rawOrder.id } });
  });

  it('sends the status change to the RPC and re-reads the row', async () => {
    const { client, rpcCalls, calls } = createFakeClient({
      tables: { orders: { ...rawOrder, status: 'confirmed' } },
      rpc: { update_order_status: { order_id: rawOrder.id, status: 'confirmed' } },
    });
    const gateway = createSupabaseOrdersGateway(client, { userId: 'u1' });

    const order = await gateway.updateStatus({
      orderId: rawOrder.id,
      status: 'confirmed',
      note: null,
    });

    expect(rpcCalls[0]).toEqual({
      fn: 'update_order_status',
      args: { p_order: rawOrder.id, p_status: 'confirmed', p_note: null },
    });
    expect(calls.some((call) => call.filters.some(([column]) => column === 'id'))).toBe(true);
    expect(order?.status).toBe('confirmed');
  });

  it('cancels through cancel_order with the reason', async () => {
    const { client, rpcCalls } = createFakeClient({
      tables: { orders: { ...rawOrder, status: 'cancelled' } },
      rpc: { cancel_order: { order_id: rawOrder.id } },
    });
    const gateway = createSupabaseOrdersGateway(client, { userId: 'u1' });

    const order = await gateway.cancelOrder({ orderId: rawOrder.id, reason: 'نفدت الكمية' });

    expect(rpcCalls[0]).toEqual({
      fn: 'cancel_order',
      args: { p_order: rawOrder.id, p_reason: 'نفدت الكمية' },
    });
    expect(order?.status).toBe('cancelled');
  });
});

describe('subscribeToBoard', () => {
  it('filters by restaurant and forwards rows and status changes', () => {
    const { client, channels } = createFakeClient({ tables: {} });
    const onOrder = vi.fn();
    const onStatus = vi.fn();

    const subscription = subscribeToBoard(client, {
      restaurantId: 'f1000000-0000-0000-0000-000000000001',
      handlers: { onOrder, onStatus },
    });

    const channel = channels[0];
    expect(channel?.filter).toBe('restaurant_id=eq.f1000000-0000-0000-0000-000000000001');

    channel?.callback({ new: rawOrder, old: {} });
    expect(onOrder).toHaveBeenCalledTimes(1);
    expect(onOrder.mock.calls[0]?.[0]).toMatchObject({ id: rawOrder.id, itemCount: 3 });

    channel?.status('SUBSCRIBED');
    expect(onStatus).toHaveBeenCalledWith('SUBSCRIBED');

    subscription.unsubscribe();
    expect(channel?.unsubscribe).toHaveBeenCalled();
  });

  it('ignores a payload without a row', () => {
    const { client, channels } = createFakeClient({ tables: {} });
    const onOrder = vi.fn();

    subscribeToBoard(client, { restaurantId: 'r1', handlers: { onOrder, onStatus: vi.fn() } });

    channels[0]?.callback({ new: null, old: null });
    expect(onOrder).not.toHaveBeenCalled();
  });
});
