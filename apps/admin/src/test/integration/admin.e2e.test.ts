// @vitest-environment node
/**
 * Live-stack check of the admin console data layer: real GoTrue, real TOTP, real
 * RLS, real admin RPCs. Skipped unless a seeded local stack is provided, which CI
 * does after `supabase db reset` and `psql -f supabase/tests/fixtures_e2e.psql`.
 *
 * The suite enrolls its own factor and removes it afterwards, so it can run
 * repeatedly against the same database.
 */
import { createHmac } from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAuthService, createMemorySessionStore } from '@kfs/auth';
import { createSupabaseAuthGateway, type SupabaseAuthLike } from '@kfs/auth/supabase';
import { createAdminService, type AdminGateway } from '@kfs/admin';
import { createSupabaseAdminGateway, type SupabaseAdminLike } from '@kfs/admin/supabase';

const url = process.env.SUPABASE_E2E_URL ?? '';
const anonKey = process.env.SUPABASE_E2E_ANON_KEY ?? '';
const suite = url !== '' && anonKey !== '' ? describe : describe.skip;

const ADMIN = { email: 'admin@kfs.test', password: 'Passw0rd!123' };
const OWNER = { email: 'owner@kfs.test', password: 'Passw0rd!123' };
const CITY_ID = 'b1000000-0000-0000-0000-0000000000c1';
const RESTAURANT_ID = 'f1000000-0000-0000-0000-0000000000e1';
const MENU_CATEGORY_ID = 'a1000000-0000-0000-0000-0000000000f1';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function decodeBase32(secret: string): Buffer {
  const clean = secret.toUpperCase().replace(/=+$/u, '').replace(/\s+/gu, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const character of clean) {
    const index = BASE32.indexOf(character);
    if (index < 0) throw new Error(`invalid base32 character: ${character}`);
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** RFC 6238 TOTP, SHA-1, six digits, thirty-second step — what GoTrue accepts. */
function totp(secret: string, at: number = Date.now()): string {
  const counter = Math.floor(at / 1000 / 30);
  const message = Buffer.alloc(8);
  message.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  message.writeUInt32BE(counter % 2 ** 32, 4);
  const digest = createHmac('sha1', decodeBase32(secret)).update(message).digest();
  const offset = (digest.at(-1) ?? 0) & 0x0f;
  const binary = digest.subarray(offset, offset + 4).readUInt32BE(0) & 0x7fffffff;
  return String(binary % 1_000_000).padStart(6, '0');
}

function newClient(): SupabaseClient {
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

async function signIn(client: SupabaseClient): Promise<string> {
  const { data, error } = await client.auth.signInWithPassword(ADMIN);
  if (error !== null) throw new Error(`sign-in failed: ${error.message}`);
  if (data.session === null) throw new Error('sign-in returned no session');
  return data.user.id;
}

function authServiceFor(client: SupabaseClient) {
  return createAuthService({
    gateway: createSupabaseAuthGateway(client as unknown as SupabaseAuthLike),
    store: createMemorySessionStore(),
  });
}

function adminServiceFor(client: SupabaseClient, userId: string) {
  const gateway: AdminGateway = createSupabaseAdminGateway(client as unknown as SupabaseAdminLike, {
    userId,
  });
  return createAdminService({ gateway });
}

suite('admin console against the live stack', () => {
  let client: SupabaseClient;
  let second: SupabaseClient | null = null;
  let adminId = '';
  let factorId = '';
  const zoneName = `منطقة اختبار ${Date.now()}`;

  beforeAll(async () => {
    client = newClient();
    adminId = await signIn(client);

    const auth = authServiceFor(client);
    // Start from a clean slate: a factor left by an interrupted run would block
    // enrollment and we would not hold its secret.
    const status = await auth.mfaStatus();
    if (status.ok && status.data.verifiedFactorId !== null) {
      await client.auth.mfa.unenroll({ factorId: status.data.verifiedFactorId });
    }

    const enrollment = await auth.enrollTotp();
    if (!enrollment.ok) throw new Error(`enroll failed: ${enrollment.messageAr}`);
    factorId = enrollment.data.factorId;

    const confirmed = await auth.confirmTotp(factorId, totp(enrollment.data.secret));
    if (!confirmed.ok) throw new Error(`confirm failed: ${confirmed.messageAr}`);
  }, 60_000);

  afterAll(async () => {
    if (factorId !== '') {
      await client.auth.mfa.unenroll({ factorId }).catch(() => undefined);
    }
    await client.auth.signOut().catch(() => undefined);
    await second?.auth.signOut().catch(() => undefined);
  });

  it('reports aal2 once the factor is verified', async () => {
    const status = await authServiceFor(client).mfaStatus();
    expect(status.ok).toBe(true);
    if (!status.ok) return;
    expect(status.data.currentLevel).toBe('aal2');
    expect(status.data.verifiedFactors).toBe(1);
  });

  it('writes a zone, reads it back and audits it', async () => {
    const service = adminServiceFor(client, adminId);

    const saved = await service.saveZone({
      id: null,
      cityId: CITY_ID,
      nameAr: zoneName,
      feePiastres: 1750,
      minOrderPiastres: 5000,
      etaMinMinutes: 20,
      etaMaxMinutes: 50,
      isActive: true,
      boundaryGeojson: null,
    });
    expect(saved.ok).toBe(true);

    const zones = await service.loadZones(CITY_ID);
    expect(zones.ok).toBe(true);
    if (!zones.ok) return;
    const created = zones.data.find((zone) => zone.nameAr === zoneName);
    expect(created?.feePiastres).toBe(1750);

    const audit = await service.loadAudit(CITY_ID, 20);
    expect(audit.ok).toBe(true);
    if (!audit.ok) return;
    expect(audit.data.some((entry) => entry.action === 'admin.coverage_zones.insert')).toBe(true);
  }, 30_000);

  it('refuses an aal1 token once a factor is enrolled', async () => {
    // A second sign-in starts at aal1: the password alone must not be enough.
    second = newClient();
    const secondId = await signIn(second);
    const service = adminServiceFor(second, secondId);

    const attempt = await service.saveZone({
      id: null,
      cityId: CITY_ID,
      nameAr: `${zoneName} مرفوضة`,
      feePiastres: 1000,
      minOrderPiastres: 0,
      etaMinMinutes: 10,
      etaMaxMinutes: 20,
      isActive: true,
      boundaryGeojson: null,
    });

    expect(attempt.ok).toBe(false);
    if (attempt.ok) return;
    expect(attempt.code).toBe('mfa_required');
  }, 30_000);

  it('keeps the console closed to a customer account', async () => {
    const customer = newClient();
    const { error } = await customer.auth.signInWithPassword({
      email: 'customer@kfs.test',
      password: 'Passw0rd!123',
    });
    expect(error).toBeNull();
    const { data } = await customer.auth.getUser();
    const service = adminServiceFor(customer, data.user?.id ?? '');

    const identity = await service.loadIdentity();
    expect(identity.ok).toBe(false);
    if (identity.ok) return;
    expect(identity.code).toBe('forbidden');
    await customer.auth.signOut();
  }, 30_000);

  /**
   * ADR-0020: an administrator writes through RPCs, never through the table. The
   * second factor does not unlock the table either — the privilege is gone, so
   * PostgREST answers 42501 before RLS is consulted.
   */
  it('refuses direct administrative writes over PostgREST even at aal2', async () => {
    const zone = await client
      .from('coverage_zones')
      .insert({ city_id: CITY_ID, name_ar: 'منطقة مباشرة', delivery_fee_piastres: 100 })
      .select('id');
    expect(zone.error?.code).toBe('42501');

    const setting = await client
      .from('settings')
      .update({ value: false })
      .eq('key', 'orders.coupon_enabled');
    expect(setting.error?.code).toBe('42501');

    const role = await client
      .from('user_platform_roles')
      .insert({ user_id: adminId, role: 'super_admin', city_id: null })
      .select('user_id');
    expect(role.error?.code).toBe('42501');

    const restaurant = await client
      .from('restaurants')
      .insert({ city_id: CITY_ID, name_ar: 'مطعم مباشر', slug: `direct-${Date.now()}` })
      .select('id');
    expect(restaurant.error?.code).toBe('42501');

    const status = await client
      .from('restaurants')
      .update({ status: 'suspended' })
      .eq('id', RESTAURANT_ID)
      .select('id');
    expect(status.error?.code).toBe('42501');

    const membership = await client
      .from('restaurant_members')
      .insert({ restaurant_id: RESTAURANT_ID, user_id: adminId, role: 'owner' })
      .select('id');
    expect(membership.error?.code).toBe('42501');

    const coupon = await client
      .from('coupons')
      .insert({
        city_id: CITY_ID,
        restaurant_id: null,
        code: 'CITYWIDE',
        type: 'fixed',
        value: 500,
      })
      .select('id');
    expect(coupon.error?.code).toBe('42501');
  }, 30_000);

  it('refuses the same direct writes with an aal1 token', async () => {
    const aal1 = newClient();
    await signIn(aal1);
    const status = await authServiceFor(aal1).mfaStatus();
    expect(status.ok).toBe(true);
    if (!status.ok) return;
    expect(status.data.currentLevel).toBe('aal1');

    const zone = await aal1
      .from('coverage_zones')
      .insert({ city_id: CITY_ID, name_ar: 'منطقة بلا عامل ثان', delivery_fee_piastres: 100 })
      .select('id');
    expect(zone.error?.code).toBe('42501');

    const role = await aal1
      .from('user_platform_roles')
      .insert({ user_id: adminId, role: 'super_admin', city_id: null })
      .select('user_id');
    expect(role.error?.code).toBe('42501');

    const rpc = await aal1.rpc('admin_save_zone', {
      p_zone: null,
      p_city: CITY_ID,
      p_name_ar: 'منطقة بلا عامل ثان',
      p_fee_piastres: 1000,
      p_min_order_piastres: 0,
      p_eta_min_minutes: 10,
      p_eta_max_minutes: 20,
      p_is_active: true,
      p_boundary_geojson: null,
    });
    expect(rpc.error?.code).toBe('42501');
    expect(rpc.error?.message).toBe('MFA_REQUIRED');

    await aal1.auth.signOut();
  }, 60_000);

  it('keeps the merchant write path open over PostgREST', async () => {
    const owner = newClient();
    const { error } = await owner.auth.signInWithPassword(OWNER);
    expect(error).toBeNull();

    const item = await owner
      .from('menu_items')
      .insert({
        restaurant_id: RESTAURANT_ID,
        category_id: MENU_CATEGORY_ID,
        name_ar: `طبق ${Date.now()}`,
        price_piastres: 2500,
      })
      .select('id')
      .single();
    expect(item.error).toBeNull();
    expect(typeof item.data?.id).toBe('string');

    await owner.auth.signOut();
  }, 30_000);
});
