// @vitest-environment node
/**
 * Live-stack check of the dashboard data layer: real GoTrue, real RLS, real
 * Realtime, real RPCs. Skipped unless a seeded local stack is provided, which CI
 * does after `supabase db reset` and `psql -f supabase/tests/fixtures_e2e.psql`.
 * Every run places its own orders, so the suite leaves no state behind.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createMerchantOrdersService, type MerchantOrder, type OrderStatus } from '@kfs/orders';
import {
  createSupabaseOrdersGateway,
  subscribeToBoard,
  type SupabaseOrdersLike,
} from '@kfs/orders/supabase';

const url = process.env.SUPABASE_E2E_URL ?? '';
const anonKey = process.env.SUPABASE_E2E_ANON_KEY ?? '';
const suite = url !== '' && anonKey !== '' ? describe : describe.skip;

const OWNER = { email: 'owner@kfs.test', password: 'Passw0rd!123' };
const CUSTOMER = { email: 'customer@kfs.test', password: 'Passw0rd!123' };
const RESTAURANT_ID = 'f1000000-0000-0000-0000-0000000000e1';
const ZONE_ID = 'd1000000-0000-0000-0000-0000000000d1';
const ADDRESS_ID = 'a3000000-0000-0000-0000-0000000000f4';
const KOSHARY = 'a2000000-0000-0000-0000-0000000000f2';
const PIGEON = 'a2000000-0000-0000-0000-0000000000f3';

const clients: SupabaseClient[] = [];

async function signIn(credentials: { email: string; password: string }): Promise<SupabaseClient> {
  const client = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  clients.push(client);
  const { data, error } = await client.auth.signInWithPassword(credentials);
  if (error !== null) throw new Error(`sign-in failed: ${error.message}`);
  if (data.session === null) throw new Error('sign-in returned no session');
  return client;
}

async function serviceFor(client: SupabaseClient) {
  const { data } = await client.auth.getUser();
  return createMerchantOrdersService({
    gateway: createSupabaseOrdersGateway(client as unknown as SupabaseOrdersLike, {
      userId: data.user?.id ?? '',
    }),
  });
}

async function placeOrder(customer: SupabaseClient): Promise<string> {
  const { data, error } = await customer.rpc('place_order', {
    p_idem: `e2e-${Date.now()}-${Math.random().toString(16).slice(2)}`,
    p_payload: {
      restaurant_id: RESTAURANT_ID,
      zone_id: ZONE_ID,
      address_id: ADDRESS_ID,
      customer_note: 'بدون شطة من فضلك',
      items: [
        { menu_item_id: KOSHARY, quantity: 2, option_choice_ids: [] },
        { menu_item_id: PIGEON, quantity: 1, option_choice_ids: [] },
      ],
    },
  });
  if (error !== null) throw new Error(`place_order failed: ${error.message}`);
  return String((data as { order_id: string }).order_id);
}

suite('merchant dashboard against the live stack', () => {
  let customer: SupabaseClient;
  let customerId = '';
  let orderId = '';

  beforeAll(async () => {
    customer = await signIn(CUSTOMER);
    const { data } = await customer.auth.getUser();
    customerId = data.user?.id ?? '';
    orderId = await placeOrder(customer);
  }, 30_000);

  afterAll(async () => {
    await Promise.all(clients.map(async (client) => client.removeAllChannels()));
  });

  it('signs the owner in and lists exactly their restaurant', async () => {
    const service = await serviceFor(await signIn(OWNER));

    const result = await service.loadRestaurants();

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data).toHaveLength(1);
    expect(result.data[0]).toMatchObject({ name: 'مطعم البركة', role: 'owner' });
  });

  it('reads the board with the order the customer just placed', async () => {
    const service = await serviceFor(await signIn(OWNER));

    const board = await service.loadBoard(RESTAURANT_ID);

    expect(board.ok).toBe(true);
    if (!board.ok) return;
    const order = board.data.find((entry) => entry.id === orderId);
    expect(order).toMatchObject({
      status: 'pending',
      itemCount: 2,
      subtotalPiastres: 17_500,
      deliveryFeePiastres: 1_500,
      totalPiastres: 19_000,
    });
    expect(order?.address.text).toContain('شارع الجيش');
  });

  it('reads the lines, the timeline and the customer contact of one order', async () => {
    const service = await serviceFor(await signIn(OWNER));

    const details = await service.loadDetails(orderId);
    expect(details.ok).toBe(true);
    if (details.ok) {
      expect(details.data.lines).toHaveLength(2);
      expect(details.data.lines.map((line) => line.name)).toContain('كشري وسط');
      expect(details.data.lines.map((line) => line.lineTotalPiastres)).toContain(8_000);
      expect(details.data.order.customerNote).toBe('بدون شطة من فضلك');
      expect(details.data.timeline[0]?.toStatus).toBe('pending');
    }

    const contact = await service.loadContact(orderId);
    expect(contact).toEqual({
      ok: true,
      data: { fullName: 'عميل تجريبي', phone: '+201000000099' },
    });
  });

  /**
   * Realtime is not replayable and the local Realtime container needs a moment
   * after `db reset` before it streams, so the step is retried along the
   * kitchen journey: every attempt is a real, allowed transition.
   */
  it('delivers a status change over Realtime', async () => {
    const owner = await signIn(OWNER);
    const orders = owner as unknown as SupabaseOrdersLike;
    const service = await serviceFor(owner);
    const journey: readonly OrderStatus[] = ['confirmed', 'preparing', 'out_for_delivery'];

    let delivered: MerchantOrder | null = null;

    for (const [index, status] of journey.entries()) {
      if (delivered !== null) break;

      let markSubscribed = () => undefined as void;
      const subscribed = new Promise<void>((resolve) => {
        markSubscribed = resolve;
      });

      let markEvent = (_order: MerchantOrder) => undefined as void;
      const event = new Promise<MerchantOrder>((resolve) => {
        markEvent = resolve;
      });

      const subscription = subscribeToBoard(orders, {
        restaurantId: RESTAURANT_ID,
        channelName: `e2e-${Date.now()}-${index}`,
        handlers: {
          onOrder: (row) => {
            if (row.id === orderId && row.status === status) markEvent(row);
          },
          onStatus: (channel) => {
            if (channel === 'SUBSCRIBED') markSubscribed();
          },
        },
      });

      await subscribed;
      const changed = await service.changeStatus({ orderId, status });
      expect(changed.ok).toBe(true);
      if (changed.ok && changed.data !== null) {
        expect(changed.data.status).toBe(status);
      }

      delivered = await Promise.race([
        event,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 8_000)),
      ]);
      subscription.unsubscribe();
    }

    expect(delivered).not.toBeNull();
    // A realtime row carries no line count; the board re-reads to fill it in.
    expect(delivered?.itemCount).toBe(0);
  }, 60_000);

  it('refuses a repeated status and a jump straight to delivered', async () => {
    const service = await serviceFor(await signIn(OWNER));
    const fresh = await placeOrder(customer);

    const confirm = await service.changeStatus({ orderId: fresh, status: 'confirmed' });
    expect(confirm.ok).toBe(true);

    const again = await service.changeStatus({ orderId: fresh, status: 'confirmed' });
    expect(again).toMatchObject({ ok: false, code: 'unchanged' });

    const jump = await service.changeStatus({ orderId: fresh, status: 'delivered' });
    expect(jump).toMatchObject({ ok: false, code: 'invalid_transition' });
  }, 30_000);

  it('shows a customer only their own orders and never the contact sheet', async () => {
    const service = await serviceFor(await signIn(CUSTOMER));

    const restaurants = await service.loadRestaurants();
    expect(restaurants).toEqual({ ok: true, data: [] });

    const board = await service.loadBoard(RESTAURANT_ID);
    expect(board.ok).toBe(true);
    if (board.ok) {
      expect(board.data.length).toBeGreaterThan(0);
      expect(board.data.every((order) => order.customerId === customerId)).toBe(true);
    }

    const contact = await service.loadContact(orderId);
    expect(contact).toMatchObject({ ok: false, code: 'forbidden' });

    const write = await service.changeStatus({ orderId, status: 'preparing' });
    expect(write).toMatchObject({ ok: false, code: 'forbidden' });
  }, 30_000);
});
