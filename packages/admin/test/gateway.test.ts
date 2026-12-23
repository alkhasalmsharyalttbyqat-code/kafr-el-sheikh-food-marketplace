import { describe, expect, it } from 'vitest';
import {
  AdminGatewayError,
  createSupabaseAdminGateway,
  type QueryResult,
  type SupabaseAdminLike,
} from '../src/gateway/supabase';

interface Call {
  kind: 'select' | 'rpc';
  table: string;
  columns?: string;
  filters: [string, unknown][];
  limit?: number;
  args?: Record<string, unknown>;
}

/** Minimal stand-in for the PostgREST builder, recording what the gateway asks for. */
function createFakeClient(responses: Record<string, unknown>) {
  const calls: Call[] = [];

  function build(table: string, columns: string | undefined): unknown {
    const call: Call = { kind: 'select', table, columns, filters: [] };
    calls.push(call);
    const mutable = call;
    const chain = {
      eq(column: string, value: string) {
        mutable.filters.push([column, value]);
        return chain;
      },
      is(column: string, value: null) {
        mutable.filters.push([column, value]);
        return chain;
      },
      order() {
        return chain;
      },
      limit(count: number) {
        mutable.limit = count;
        return chain;
      },
      maybeSingle(): Promise<QueryResult> {
        return Promise.resolve({ data: responses[table] ?? null, error: null });
      },
      then(onFulfilled: (value: QueryResult) => unknown) {
        return Promise.resolve({
          data: responses[table] ?? [],
          error: null,
        }).then(onFulfilled);
      },
    };
    return chain;
  }

  const client: SupabaseAdminLike = {
    from(table: string) {
      return {
        select(columns?: string) {
          return build(table, columns) as never;
        },
      };
    },
    rpc(fn: string, args?: Record<string, unknown>) {
      calls.push({ kind: 'rpc', table: fn, filters: [], args });
      return Promise.resolve({ data: responses[fn] ?? null, error: null });
    },
  };

  return { client, calls };
}

describe('createSupabaseAdminGateway', () => {
  it('reads the identity of the signed-in admin', async () => {
    const { client } = createFakeClient({
      user_platform_roles: { role: 'admin', city_id: 'city-1' },
    });
    const gateway = createSupabaseAdminGateway(client, { userId: 'user-1' });

    const identity = await gateway.loadIdentity();

    expect(identity).toEqual({ userId: 'user-1', role: 'admin', cityId: 'city-1' });
  });

  it('refuses an account without an admin role', async () => {
    const { client } = createFakeClient({
      user_platform_roles: { role: 'customer', city_id: null },
    });
    const gateway = createSupabaseAdminGateway(client, { userId: 'user-1' });

    await expect(gateway.loadIdentity()).rejects.toBeInstanceOf(AdminGatewayError);
  });

  it('scopes the order list to the admin city', async () => {
    const { client, calls } = createFakeClient({ orders: [] });
    const gateway = createSupabaseAdminGateway(client, { userId: 'user-1' });

    await gateway.listOrders('city-1', 25);

    const call = calls.find((entry) => entry.table === 'orders');
    expect(call?.filters).toContainEqual(['city_id', 'city-1']);
    expect(call?.limit).toBe(25);
  });

  it('hides soft-deleted restaurants', async () => {
    const { client, calls } = createFakeClient({ restaurants: [] });
    const gateway = createSupabaseAdminGateway(client, { userId: 'user-1' });

    await gateway.listRestaurants('city-1');

    const call = calls.find((entry) => entry.table === 'restaurants');
    expect(call?.filters).toContainEqual(['deleted_at', null]);
  });

  it('merges platform defaults with the city overrides', async () => {
    const { client, calls } = createFakeClient({ settings: [] });
    const gateway = createSupabaseAdminGateway(client, { userId: 'user-1' });

    await gateway.listSettings('city-1');

    const settingsCalls = calls.filter((entry) => entry.table === 'settings');
    expect(settingsCalls).toHaveLength(2);
    expect(settingsCalls[0]?.filters).toContainEqual(['city_id', null]);
    expect(settingsCalls[1]?.filters).toContainEqual(['city_id', 'city-1']);
  });

  it('maps a coupon row, including nullable limits', async () => {
    const { client } = createFakeClient({
      coupons: [
        {
          id: 'coupon-1',
          city_id: 'city-1',
          code: 'KFS20',
          type: 'percent',
          value: 20,
          min_order_piastres: 5000,
          max_discount_piastres: null,
          starts_at: '2027-01-01T00:00:00Z',
          ends_at: null,
          usage_limit_total: null,
          usage_limit_per_user: 2,
          is_active: true,
        },
      ],
    });
    const gateway = createSupabaseAdminGateway(client, { userId: 'user-1' });

    const [coupon] = await gateway.listCoupons('city-1');

    expect(coupon).toMatchObject({
      code: 'KFS20',
      maxDiscountPiastres: null,
      usageLimitTotal: null,
      usageLimitPerUser: 2,
    });
  });

  it('sends the zone write through the audited RPC', async () => {
    const { client, calls } = createFakeClient({ admin_save_zone: { zone_id: 'z1' } });
    const gateway = createSupabaseAdminGateway(client, { userId: 'user-1' });

    await gateway.saveZone({
      id: null,
      cityId: 'city-1',
      nameAr: 'وسط البلد',
      feePiastres: 1500,
      minOrderPiastres: 3000,
      etaMinMinutes: 15,
      etaMaxMinutes: 45,
      isActive: true,
    });

    const call = calls.find((entry) => entry.table === 'admin_save_zone');
    expect(call?.args).toMatchObject({
      p_zone: null,
      p_city: 'city-1',
      p_name_ar: 'وسط البلد',
      p_fee_piastres: 1500,
      p_boundary_geojson: null,
    });
  });

  it('surfaces a PostgREST error as a gateway error', async () => {
    const client: SupabaseAdminLike = {
      from: () => ({ select: () => ({}) as never }),
      rpc: () => Promise.resolve({ data: null, error: { code: '42501', message: 'FORBIDDEN' } }),
    };
    const gateway = createSupabaseAdminGateway(client, { userId: 'user-1' });

    await expect(gateway.setCityActive('city-1', false)).rejects.toMatchObject({
      code: '42501',
      message: 'FORBIDDEN',
    });
  });
});
