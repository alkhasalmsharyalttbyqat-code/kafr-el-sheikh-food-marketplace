-- P7 · admin console: city governance, zones, coupons, feature flags, audit.
-- Every admin write goes through a SECURITY DEFINER RPC; audit rows are written by
-- a trigger so that no write path can skip the trail (section 18 · P7 acceptance).

-- ── Access helpers ──────────────────────────────────────────────────────────

/**
 * TOTP is mandatory for administrators (section 9.3). A session that never
 * enrolled a factor is still allowed: the console forces enrollment on first
 * login, and this guard blocks an enrolled account from acting on an aal1 token.
 */
create or replace function app.admin_mfa_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
    or not exists (
      select 1
      from auth.mfa_factors f
      where f.user_id = auth.uid()
        and f.status = 'verified'
    );
$$;

revoke all on function app.admin_mfa_ok() from public, anon;
grant execute on function app.admin_mfa_ok() to authenticated;

/**
 * One gate for every admin RPC: signed in, in scope for the city, second factor
 * satisfied. Raises the same tokens the client maps to Arabic messages.
 */
create or replace function app.require_admin(p_city uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if app.uid() is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if not app.is_city_admin(p_city) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if not app.admin_mfa_ok() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
end;
$$;

revoke all on function app.require_admin(uuid) from public, anon;
grant execute on function app.require_admin(uuid) to authenticated;

-- ── Audit trail for admin-managed tables ────────────────────────────────────

/**
 * Writes an audit row for any client-driven change to a governance table.
 * Migration and seed writes run without a request identity and are skipped.
 */
create or replace function public.tg_admin_audit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app.uid();
  v_row jsonb;
  v_before jsonb;
  v_city uuid;
  v_entity uuid;
begin
  if v_actor is null then
    return null;
  end if;

  if tg_op = 'DELETE' then
    v_row := to_jsonb(old);
  else
    v_row := to_jsonb(new);
  end if;
  v_before := case when tg_op = 'INSERT' then null else to_jsonb(old) end;
  v_city := nullif(v_row ->> 'city_id', '')::uuid;
  v_entity := nullif(v_row ->> 'id', '')::uuid;

  if tg_table_name = 'cities' then
    v_city := v_entity;
  end if;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, city_id, before, after)
  values (
    v_actor,
    'admin.' || tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    v_entity,
    v_city,
    v_before,
    case when tg_op = 'DELETE' then null else to_jsonb(new) end
  );

  return null;
end;
$$;

create trigger tg_cities_audit
  after insert or update or delete on public.cities
  for each row execute function public.tg_admin_audit();

create trigger tg_coverage_zones_audit
  after insert or update or delete on public.coverage_zones
  for each row execute function public.tg_admin_audit();

create trigger tg_coupons_audit
  after insert or update or delete on public.coupons
  for each row execute function public.tg_admin_audit();

create trigger tg_settings_audit
  after insert or update or delete on public.settings
  for each row execute function public.tg_admin_audit();

-- ── Cities ──────────────────────────────────────────────────────────────────

/**
 * Cities are platform-level: only a super admin may open or close one.
 * Closing a city does not touch its restaurants; it stops new traffic.
 */
create or replace function public.admin_set_city_active(p_city uuid, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before public.cities;
begin
  if app.uid() is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if not app.is_super_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if not app.admin_mfa_ok() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;

  select * into v_before from public.cities where id = p_city for update;

  if not found then
    raise exception 'CITY_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_before.is_active = coalesce(p_active, v_before.is_active) then
    return jsonb_build_object('city_id', p_city, 'is_active', v_before.is_active, 'changed', false);
  end if;

  update public.cities
  set is_active = p_active, updated_at = now()
  where id = p_city;

  return jsonb_build_object('city_id', p_city, 'is_active', p_active, 'changed', true);
end;
$$;

-- ── Coverage zones ──────────────────────────────────────────────────────────

create or replace function public.admin_save_zone(
  p_zone uuid,
  p_city uuid,
  p_name_ar text,
  p_fee_piastres bigint,
  p_min_order_piastres bigint,
  p_eta_min_minutes smallint,
  p_eta_max_minutes smallint,
  p_is_active boolean default true,
  p_boundary_geojson jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := btrim(coalesce(p_name_ar, ''));
  v_zone public.coverage_zones;
  v_boundary extensions.geography;
begin
  perform app.require_admin(p_city);

  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception 'ZONE_NAME_INVALID' using errcode = '22023';
  end if;

  if coalesce(p_fee_piastres, -1) < 0 or coalesce(p_min_order_piastres, -1) < 0 then
    raise exception 'ZONE_AMOUNT_INVALID' using errcode = '22023';
  end if;

  if coalesce(p_eta_min_minutes, -1) < 0
     or coalesce(p_eta_max_minutes, -1) < 0
     or p_eta_max_minutes < p_eta_min_minutes
     or p_eta_max_minutes > 240 then
    raise exception 'ZONE_ETA_INVALID' using errcode = '22023';
  end if;

  if p_boundary_geojson is not null then
    if coalesce(p_boundary_geojson ->> 'type', '') not in ('Polygon', 'MultiPolygon') then
      raise exception 'ZONE_BOUNDARY_INVALID' using errcode = '22023';
    end if;
    v_boundary := extensions.ST_SetSRID(
      extensions.ST_GeomFromGeoJSON(p_boundary_geojson), 4326
    )::extensions.geography;
  end if;

  if p_zone is null then
    insert into public.coverage_zones (
      city_id, name_ar, delivery_fee_piastres, min_order_piastres,
      eta_min_minutes, eta_max_minutes, is_active, boundary
    )
    values (
      p_city, v_name, p_fee_piastres, p_min_order_piastres,
      p_eta_min_minutes, p_eta_max_minutes, coalesce(p_is_active, true), v_boundary
    )
    returning * into v_zone;
  else
    select * into v_zone from public.coverage_zones where id = p_zone for update;

    if not found then
      raise exception 'ZONE_NOT_FOUND' using errcode = 'P0002';
    end if;

    if v_zone.city_id <> p_city then
      raise exception 'FORBIDDEN' using errcode = '42501';
    end if;

    update public.coverage_zones
    set name_ar = v_name,
        delivery_fee_piastres = p_fee_piastres,
        min_order_piastres = p_min_order_piastres,
        eta_min_minutes = p_eta_min_minutes,
        eta_max_minutes = p_eta_max_minutes,
        is_active = coalesce(p_is_active, v_zone.is_active),
        boundary = case when p_boundary_geojson is null then boundary else v_boundary end,
        updated_at = now()
    where id = p_zone
    returning * into v_zone;
  end if;

  return jsonb_build_object(
    'zone_id', v_zone.id,
    'city_id', v_zone.city_id,
    'name_ar', v_zone.name_ar,
    'is_active', v_zone.is_active
  );
exception
  when unique_violation then
    raise exception 'ZONE_NAME_TAKEN' using errcode = '23505';
end;
$$;

-- ── Public coupons ──────────────────────────────────────────────────────────

create or replace function public.admin_save_coupon(
  p_coupon uuid,
  p_city uuid,
  p_code text,
  p_type text,
  p_value bigint,
  p_min_order_piastres bigint default 0,
  p_max_discount_piastres bigint default null,
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_usage_limit_total integer default null,
  p_usage_limit_per_user integer default null,
  p_is_active boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, '')));
  v_coupon public.coupons;
begin
  perform app.require_admin(p_city);

  if v_code !~ '^[A-Z0-9_-]{3,24}$' then
    raise exception 'COUPON_CODE_INVALID' using errcode = '22023';
  end if;

  if p_type not in ('percent', 'fixed') then
    raise exception 'COUPON_TYPE_INVALID' using errcode = '22023';
  end if;

  if p_value is null or p_value <= 0 then
    raise exception 'COUPON_VALUE_INVALID' using errcode = '22023';
  end if;

  if p_type = 'percent' and p_value > 100 then
    raise exception 'COUPON_VALUE_INVALID' using errcode = '22023';
  end if;

  if coalesce(p_min_order_piastres, 0) < 0 then
    raise exception 'COUPON_VALUE_INVALID' using errcode = '22023';
  end if;

  if p_max_discount_piastres is not null and p_max_discount_piastres <= 0 then
    raise exception 'COUPON_VALUE_INVALID' using errcode = '22023';
  end if;

  if p_ends_at is not null and p_ends_at <= coalesce(p_starts_at, now()) then
    raise exception 'COUPON_WINDOW_INVALID' using errcode = '22023';
  end if;

  if p_usage_limit_total is not null and p_usage_limit_total <= 0 then
    raise exception 'COUPON_LIMIT_INVALID' using errcode = '22023';
  end if;

  if p_usage_limit_per_user is not null and p_usage_limit_per_user <= 0 then
    raise exception 'COUPON_LIMIT_INVALID' using errcode = '22023';
  end if;

  if p_coupon is null then
    insert into public.coupons (
      city_id, restaurant_id, code, type, value, min_order_piastres,
      max_discount_piastres, starts_at, ends_at, usage_limit_total,
      usage_limit_per_user, is_active
    )
    values (
      p_city, null, v_code, p_type, p_value, coalesce(p_min_order_piastres, 0),
      p_max_discount_piastres, coalesce(p_starts_at, now()), p_ends_at,
      p_usage_limit_total, p_usage_limit_per_user, coalesce(p_is_active, true)
    )
    returning * into v_coupon;
  else
    select * into v_coupon from public.coupons where id = p_coupon for update;

    if not found then
      raise exception 'COUPON_NOT_FOUND' using errcode = 'P0002';
    end if;

    if v_coupon.city_id <> p_city then
      raise exception 'FORBIDDEN' using errcode = '42501';
    end if;

    -- A restaurant coupon stays attached to its restaurant; the console only
    -- creates city-wide ones.
    update public.coupons
    set code = v_code,
        type = p_type,
        value = p_value,
        min_order_piastres = coalesce(p_min_order_piastres, 0),
        max_discount_piastres = p_max_discount_piastres,
        starts_at = coalesce(p_starts_at, v_coupon.starts_at),
        ends_at = p_ends_at,
        usage_limit_total = p_usage_limit_total,
        usage_limit_per_user = p_usage_limit_per_user,
        is_active = coalesce(p_is_active, v_coupon.is_active),
        updated_at = now()
    where id = p_coupon
    returning * into v_coupon;
  end if;

  return jsonb_build_object(
    'coupon_id', v_coupon.id,
    'city_id', v_coupon.city_id,
    'code', v_coupon.code,
    'is_active', v_coupon.is_active
  );
exception
  when unique_violation then
    raise exception 'COUPON_CODE_TAKEN' using errcode = '23505';
end;
$$;

/** Quick toggles so the console never has to resend a whole row. */
create or replace function public.admin_set_zone_active(p_zone uuid, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_zone public.coverage_zones;
begin
  select * into v_zone from public.coverage_zones where id = p_zone for update;

  if not found then
    raise exception 'ZONE_NOT_FOUND' using errcode = 'P0002';
  end if;

  perform app.require_admin(v_zone.city_id);

  update public.coverage_zones
  set is_active = coalesce(p_active, v_zone.is_active), updated_at = now()
  where id = p_zone
  returning * into v_zone;

  return jsonb_build_object('zone_id', v_zone.id, 'is_active', v_zone.is_active);
end;
$$;

create or replace function public.admin_set_coupon_active(p_coupon uuid, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_coupon public.coupons;
begin
  select * into v_coupon from public.coupons where id = p_coupon for update;

  if not found then
    raise exception 'COUPON_NOT_FOUND' using errcode = 'P0002';
  end if;

  perform app.require_admin(v_coupon.city_id);

  update public.coupons
  set is_active = coalesce(p_active, v_coupon.is_active), updated_at = now()
  where id = p_coupon
  returning * into v_coupon;

  return jsonb_build_object('coupon_id', v_coupon.id, 'is_active', v_coupon.is_active);
end;
$$;

-- ── Settings and feature flags ──────────────────────────────────────────────

/**
 * The allow-list is the contract: an unknown key is rejected instead of being
 * written, so a typo cannot silently disable a feature. `auth.phone_verification`
 * is pinned to false: the launch stays zero-cost (D-04, ADR-0012).
 */
create or replace function app.setting_value_ok(p_key text, p_value jsonb)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
begin
  return case p_key
    when 'orders.coupon_enabled' then jsonb_typeof(p_value) = 'boolean'
    when 'orders.push_enabled' then jsonb_typeof(p_value) = 'boolean'
    when 'catalog.search_enabled' then jsonb_typeof(p_value) = 'boolean'
    when 'ui.customer_home_v2' then jsonb_typeof(p_value) = 'boolean'
    when 'ui.show_promotions' then jsonb_typeof(p_value) = 'boolean'
    when 'auth.phone_verification' then p_value = 'false'::jsonb
    when 'orders.rate_limit_per_minute' then
      jsonb_typeof(p_value) = 'number' and (p_value #>> '{}')::int between 1 and 100
    when 'orders.max_active_per_customer' then
      jsonb_typeof(p_value) = 'number' and (p_value #>> '{}')::int between 1 and 20
    else false
  end;
end;
$$;

revoke all on function app.setting_value_ok(text, jsonb) from public, anon;

create or replace function public.admin_set_setting(p_key text, p_city uuid, p_value jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_key text := btrim(coalesce(p_key, ''));
  v_before jsonb;
begin
  if p_city is null then
    if app.uid() is null then
      raise exception 'AUTH_REQUIRED' using errcode = '42501';
    end if;
    if not app.is_super_admin() then
      raise exception 'FORBIDDEN' using errcode = '42501';
    end if;
    if not app.admin_mfa_ok() then
      raise exception 'MFA_REQUIRED' using errcode = '42501';
    end if;
  else
    perform app.require_admin(p_city);
  end if;

  if not app.setting_value_ok(v_key, p_value) then
    raise exception 'SETTING_INVALID' using errcode = '22023';
  end if;

  select value into v_before
  from public.settings
  where key = v_key and city_id is not distinct from p_city;

  insert into public.settings (key, city_id, value, updated_by)
  values (v_key, p_city, p_value, app.uid())
  on conflict (key, city_id) do update
    set value = excluded.value,
        updated_by = excluded.updated_by,
        updated_at = now();

  return jsonb_build_object('key', v_key, 'city_id', p_city, 'value', p_value, 'before', v_before);
end;
$$;

-- ── Read models for the console ─────────────────────────────────────────────

/** Operational numbers for one city. Aggregates only; no personal data. */
create or replace function public.admin_city_stats(p_city uuid, p_days integer default 7)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_days integer := least(greatest(coalesce(p_days, 7), 1), 90);
  v_since timestamptz := now() - make_interval(days => v_days);
  v_result jsonb;
begin
  perform app.require_admin(p_city);

  select jsonb_build_object(
    'days', v_days,
    'orders_total', count(*) filter (where o.created_at >= v_since),
    'orders_delivered', count(*) filter (where o.status = 'delivered' and o.created_at >= v_since),
    'orders_cancelled', count(*) filter (where o.status in ('cancelled', 'rejected') and o.created_at >= v_since),
    'orders_active', count(*) filter (where o.status in ('pending', 'confirmed', 'preparing', 'out_for_delivery')),
    'gmv_piastres', coalesce(sum(o.total_piastres) filter (
      where o.status = 'delivered' and o.created_at >= v_since
    ), 0),
    'avg_basket_piastres', coalesce(round(avg(o.total_piastres) filter (
      where o.status = 'delivered' and o.created_at >= v_since
    )), 0)
  )
  into v_result
  from public.orders o
  where o.city_id = p_city;

  v_result := v_result || jsonb_build_object(
    'active_restaurants', (
      select count(*) from public.restaurants r
      where r.city_id = p_city and r.status = 'active' and r.deleted_at is null
    ),
    'pending_restaurants', (
      select count(*) from public.restaurants r
      where r.city_id = p_city and r.status = 'pending' and r.deleted_at is null
    ),
    'active_zones', (
      select count(*) from public.coverage_zones z
      where z.city_id = p_city and z.is_active
    ),
    'active_coupons', (
      select count(*) from public.coupons c
      where c.city_id = p_city and c.is_active
        and (c.ends_at is null or c.ends_at > now())
    )
  );

  return v_result;
end;
$$;

/** Free-tier consumption history (A17). Platform-level: super admin only. */
create or replace function public.admin_usage_snapshots(p_limit integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 30), 1), 120);
begin
  if app.uid() is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if not app.is_super_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'captured_on', u.captured_on,
        'metric', u.metric,
        'value', u.value,
        'threshold_pct', u.threshold_pct
      )
      order by u.captured_on desc, u.metric
    )
    from (
      select * from public.usage_snapshots
      order by captured_on desc
      limit v_limit
    ) u
  ), '[]'::jsonb);
end;
$$;

-- ── Grants ──────────────────────────────────────────────────────────────────

revoke all on function public.admin_set_city_active(uuid, boolean) from public, anon;
revoke all on function public.admin_save_zone(uuid, uuid, text, bigint, bigint, smallint, smallint, boolean, jsonb) from public, anon;
revoke all on function public.admin_set_zone_active(uuid, boolean) from public, anon;
revoke all on function public.admin_save_coupon(uuid, uuid, text, text, bigint, bigint, bigint, timestamptz, timestamptz, integer, integer, boolean) from public, anon;
revoke all on function public.admin_set_coupon_active(uuid, boolean) from public, anon;
revoke all on function public.admin_set_setting(text, uuid, jsonb) from public, anon;
revoke all on function public.admin_city_stats(uuid, integer) from public, anon;
revoke all on function public.admin_usage_snapshots(integer) from public, anon;

grant execute on function public.admin_set_city_active(uuid, boolean) to authenticated;
grant execute on function public.admin_save_zone(uuid, uuid, text, bigint, bigint, smallint, smallint, boolean, jsonb) to authenticated;
grant execute on function public.admin_set_zone_active(uuid, boolean) to authenticated;
grant execute on function public.admin_save_coupon(uuid, uuid, text, text, bigint, bigint, bigint, timestamptz, timestamptz, integer, integer, boolean) to authenticated;
grant execute on function public.admin_set_coupon_active(uuid, boolean) to authenticated;
grant execute on function public.admin_set_setting(text, uuid, jsonb) to authenticated;
grant execute on function public.admin_city_stats(uuid, integer) to authenticated;
grant execute on function public.admin_usage_snapshots(integer) to authenticated;

-- ── Second factor on the account RPCs the console also uses ────────────────

/**
 * `admin_grant_role` and `admin_set_blocked` predate the console. They are the
 * two remaining privileged writes a browser can reach, so they get the same gate
 * as the rest: an enrolled administrator must present an aal2 token.
 */
create or replace function public.admin_grant_role(p_user uuid, p_role text, p_city uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app.uid();
begin
  if v_actor is null or not app.is_super_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if not app.admin_mfa_ok() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;

  if p_role is null or p_role not in ('customer', 'admin', 'super_admin') then
    raise exception 'INVALID_ROLE' using errcode = '22023';
  end if;

  if p_role = 'admin' and p_city is null then
    raise exception 'CITY_REQUIRED' using errcode = '22023';
  end if;

  if p_role <> 'admin' and p_city is not null then
    raise exception 'CITY_NOT_ALLOWED' using errcode = '22023';
  end if;

  if p_role = 'admin' and not exists (select 1 from public.cities c where c.id = p_city) then
    raise exception 'INVALID_CITY' using errcode = '22023';
  end if;

  if not exists (select 1 from public.profiles p where p.id = p_user) then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0002';
  end if;

  insert into public.user_platform_roles (user_id, role, city_id)
  values (p_user, p_role, p_city)
  on conflict do nothing;

  return jsonb_build_object('ok', true, 'role', p_role, 'city_id', p_city);
end;
$$;

create or replace function public.admin_set_blocked(p_user uuid, p_blocked boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app.uid();
begin
  if v_actor is null or not app.is_super_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if not app.admin_mfa_ok() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;

  if p_user = v_actor then
    raise exception 'CANNOT_BLOCK_SELF' using errcode = '22023';
  end if;

  update public.profiles set is_blocked = p_blocked where id = p_user;

  if not found then
    raise exception 'USER_NOT_FOUND' using errcode = 'P0002';
  end if;

  update auth.users
     set banned_until = case
       when p_blocked then now() + interval '100 years'
       else null
     end
   where id = p_user;

  return jsonb_build_object('ok', true, 'is_blocked', p_blocked);
end;
$$;

-- ── Default feature flags (platform level, no city override) ────────────────

insert into public.settings (key, city_id, value)
values
  ('orders.coupon_enabled', null, 'true'::jsonb),
  ('orders.push_enabled', null, 'false'::jsonb),
  ('orders.rate_limit_per_minute', null, '5'::jsonb),
  ('orders.max_active_per_customer', null, '5'::jsonb),
  ('catalog.search_enabled', null, 'true'::jsonb),
  ('ui.customer_home_v2', null, 'false'::jsonb),
  ('ui.show_promotions', null, 'true'::jsonb),
  ('auth.phone_verification', null, 'false'::jsonb)
on conflict do nothing;
