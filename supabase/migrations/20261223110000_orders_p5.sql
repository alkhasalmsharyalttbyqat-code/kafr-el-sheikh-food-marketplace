-- P5 · Ordering and pricing engine (cash on delivery only).
--
-- Every write path is an RPC: clients have no INSERT/UPDATE on orders, so the
-- totals, the snapshots and the state machine are decided here and nowhere else.
--
-- Error codes returned to clients (the Arabic copy is mapped in the client):
--   42501 AUTH_REQUIRED / FORBIDDEN
--   22023 invalid payload (cart, address, idempotency key, coupon code)
--   23514 state conflict (closed shop, min order, unavailable item, transition)
--   P0002 unknown restaurant or order
--   53400 rate limited
--
-- Note on the file name: P4 was merged with the timestamp 20261223100000, so P5
-- is dated after it to keep the lexicographic apply order. No applied migration
-- is renamed.

-- ── 1. Response shape, shared by every order RPC ────────────────────────────
create or replace function app.order_payload(p_order public.orders)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select jsonb_build_object(
    'order_id', p_order.id,
    'order_number', p_order.order_number,
    'status', p_order.status,
    'payment_method', p_order.payment_method,
    'fulfillment_type', p_order.fulfillment_type,
    'subtotal_piastres', p_order.subtotal_piastres,
    'delivery_fee_piastres', p_order.delivery_fee_piastres,
    'discount_piastres', p_order.discount_piastres,
    'total_piastres', p_order.total_piastres,
    'placed_at', p_order.placed_at
  );
$$;

-- ── 2. The only legal transitions (section 12.1 "مصفوفة انتقالات") ───────────
create or replace function app.order_transition_allowed(p_from text, p_to text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select (p_from, p_to) in (
    ('pending', 'confirmed'),
    ('pending', 'rejected'),
    ('pending', 'cancelled'),
    ('confirmed', 'preparing'),
    ('confirmed', 'cancelled'),
    ('preparing', 'out_for_delivery'),
    ('preparing', 'cancelled'),
    ('out_for_delivery', 'delivered'),
    ('out_for_delivery', 'cancelled')
  );
$$;

-- A customer may withdraw an order only while it is still pending and young
-- enough that the kitchen has not started (section 12.1 "نافذة زمنية").
create or replace function app.customer_cancel_window()
returns interval
language sql
immutable
set search_path = ''
as $$
  select interval '10 minutes';
$$;

-- Configurable per city, defaulting to the documented five orders per minute.
create or replace function app.order_rate_limit(p_city uuid)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select (s.value #>> '{}')::integer
       from public.settings s
      where s.key = 'orders.rate_limit_per_minute' and s.city_id = p_city),
    (select (s.value #>> '{}')::integer
       from public.settings s
      where s.key = 'orders.rate_limit_per_minute' and s.city_id is null),
    5
  );
$$;

-- Defence in depth: even a future definer function or a manual statement cannot
-- move an order along an illegal edge. Superuser maintenance can opt out with
-- `set_config('app.allow_status_override', 'on', true)`.
create or replace function public.tg_orders_status_matrix_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = old.status then
    return new;
  end if;

  if coalesce(current_setting('app.allow_status_override', true), 'off') = 'on' then
    return new;
  end if;

  if not app.order_transition_allowed(old.status, new.status) then
    raise exception 'ORDER_TRANSITION_NOT_ALLOWED' using errcode = '23514';
  end if;

  return new;
end;
$$;

create trigger orders_status_matrix_guard
  before update of status on public.orders
  for each row execute function public.tg_orders_status_matrix_guard();

-- ── 3. Coupon validation: read-only, never consumes (section 12.1) ──────────
create or replace function public.validate_coupon(
  p_code text,
  p_subtotal bigint,
  p_restaurant uuid
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app.uid();
  v_rest public.restaurants;
  v_coupon public.coupons;
  v_used integer;
  v_used_by_user integer;
  v_discount bigint;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if p_subtotal is null or p_subtotal < 0 then
    raise exception 'SUBTOTAL_INVALID' using errcode = '22023';
  end if;

  select * into v_rest
  from public.restaurants r
  where r.id = p_restaurant and r.status = 'active' and r.deleted_at is null;

  if not found then
    raise exception 'RESTAURANT_UNAVAILABLE' using errcode = 'P0002';
  end if;

  select * into v_coupon
  from public.coupons c
  where c.city_id = v_rest.city_id
    and c.code = upper(btrim(coalesce(p_code, '')))
    and (c.restaurant_id is null or c.restaurant_id = v_rest.id)
    and c.is_active
    and c.starts_at <= now()
    and (c.ends_at is null or c.ends_at > now());

  if not found then
    return jsonb_build_object('valid', false, 'reason', 'COUPON_INVALID');
  end if;

  if p_subtotal < v_coupon.min_order_piastres then
    return jsonb_build_object(
      'valid', false,
      'reason', 'COUPON_MIN_ORDER',
      'min_order_piastres', v_coupon.min_order_piastres
    );
  end if;

  select count(*) into v_used
  from public.coupon_redemptions r
  join public.orders o on o.id = r.order_id
  where r.coupon_id = v_coupon.id
    and o.status not in ('cancelled', 'rejected');

  if v_coupon.usage_limit_total is not null and v_used >= v_coupon.usage_limit_total then
    return jsonb_build_object('valid', false, 'reason', 'COUPON_EXHAUSTED');
  end if;

  select count(*) into v_used_by_user
  from public.coupon_redemptions r
  join public.orders o on o.id = r.order_id
  where r.coupon_id = v_coupon.id
    and r.user_id = v_uid
    and o.status not in ('cancelled', 'rejected');

  if v_coupon.usage_limit_per_user is not null
     and v_used_by_user >= v_coupon.usage_limit_per_user then
    return jsonb_build_object('valid', false, 'reason', 'COUPON_USED');
  end if;

  v_discount := case
    when v_coupon.type = 'percent' then (p_subtotal * v_coupon.value) / 100
    else least(v_coupon.value, p_subtotal)
  end;

  if v_coupon.max_discount_piastres is not null then
    v_discount := least(v_discount, v_coupon.max_discount_piastres);
  end if;

  v_discount := least(v_discount, p_subtotal);

  return jsonb_build_object(
    'valid', true,
    'coupon_id', v_coupon.id,
    'code', v_coupon.code,
    'type', v_coupon.type,
    'discount_piastres', v_discount
  );
end;
$$;

-- ── 4. place_order: the only way an order is created ────────────────────────
create or replace function public.place_order(p_payload jsonb, p_idem text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app.uid();
  v_rest public.restaurants;
  v_zone public.coverage_zones;
  v_rdz public.restaurant_delivery_zones;
  v_address public.addresses;
  v_coupon public.coupons;
  v_order public.orders;
  v_existing public.orders;
  v_items jsonb;
  v_item jsonb;
  v_opts jsonb;
  v_opt jsonb;
  v_lines jsonb := '[]'::jsonb;
  v_mi public.menu_items;
  v_menu_item_id uuid;
  v_qty integer;
  v_unit bigint;
  v_delta bigint;
  v_line bigint;
  v_subtotal bigint := 0;
  v_fee bigint := 0;
  v_discount bigint := 0;
  v_total bigint;
  v_min_order bigint := 0;
  v_zone_id uuid;
  v_address_id uuid;
  v_note text;
  v_coupon_code text;
  v_fulfillment text := coalesce(p_payload ->> 'fulfillment_type', 'delivery');
  v_recent integer;
  v_used integer;
  v_used_by_user integer;
  v_order_item_id uuid;
  v_address_snapshot jsonb;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if p_idem is null or length(p_idem) < 8 or length(p_idem) > 128 then
    raise exception 'IDEMPOTENCY_KEY_INVALID' using errcode = '22023';
  end if;

  -- A retry after a dropped connection returns the order that already exists.
  select * into v_existing
  from public.orders o
  where o.customer_id = v_uid and o.idempotency_key = p_idem;

  if found then
    return app.order_payload(v_existing) || jsonb_build_object('replayed', true);
  end if;

  if v_fulfillment <> 'delivery' then
    -- Pickup is C18, deferred to v1.x (section 5.1).
    raise exception 'FULFILLMENT_UNSUPPORTED' using errcode = '22023';
  end if;

  select count(*) into v_recent
  from public.orders o
  where o.customer_id = v_uid and o.created_at > now() - interval '1 minute';

  select * into v_rest
  from public.restaurants r
  where r.id = app.try_uuid(p_payload ->> 'restaurant_id')
    and r.status = 'active'
    and r.deleted_at is null
  for share;

  if not found then
    raise exception 'RESTAURANT_UNAVAILABLE' using errcode = 'P0002';
  end if;

  if not v_rest.is_accepting_orders then
    raise exception 'RESTAURANT_CLOSED' using errcode = '23514';
  end if;

  if v_recent >= app.order_rate_limit(v_rest.city_id) then
    raise exception 'RATE_LIMITED' using errcode = '53400';
  end if;

  v_zone_id := app.try_uuid(p_payload ->> 'zone_id');
  v_address_id := app.try_uuid(p_payload ->> 'address_id');

  if v_zone_id is null or v_address_id is null then
    raise exception 'ADDRESS_INVALID' using errcode = '22023';
  end if;

  select * into v_address
  from public.addresses a
  where a.id = v_address_id and a.user_id = v_uid;

  if not found then
    raise exception 'ADDRESS_INVALID' using errcode = '22023';
  end if;

  if v_address.city_id <> v_rest.city_id then
    raise exception 'CITY_MISMATCH' using errcode = '23514';
  end if;

  if v_address.zone_id <> v_zone_id then
    raise exception 'ADDRESS_ZONE_MISMATCH' using errcode = '23514';
  end if;

  select * into v_zone
  from public.coverage_zones z
  where z.id = v_zone_id and z.city_id = v_rest.city_id and z.is_active;

  if not found then
    raise exception 'ZONE_NOT_SERVED' using errcode = '23514';
  end if;

  select * into v_rdz
  from public.restaurant_delivery_zones d
  where d.restaurant_id = v_rest.id and d.zone_id = v_zone_id
  for share;

  if not found then
    raise exception 'ZONE_NOT_SERVED' using errcode = '23514';
  end if;

  v_fee := v_rdz.delivery_fee_piastres;
  v_min_order := greatest(v_rdz.min_order_piastres, v_rest.min_order_piastres);

  v_note := nullif(btrim(coalesce(p_payload ->> 'customer_note', '')), '');
  if v_note is not null and length(v_note) > 500 then
    raise exception 'NOTE_TOO_LONG' using errcode = '22001';
  end if;

  v_items := p_payload -> 'items';
  if v_items is null or jsonb_typeof(v_items) <> 'array' then
    raise exception 'CART_EMPTY' using errcode = '22023';
  end if;

  if jsonb_array_length(v_items) = 0 then
    raise exception 'CART_EMPTY' using errcode = '22023';
  end if;

  if jsonb_array_length(v_items) > 50 then
    raise exception 'CART_TOO_LARGE' using errcode = '22023';
  end if;

  for v_item in select value from jsonb_array_elements(v_items) loop
    v_menu_item_id := app.try_uuid(v_item ->> 'menu_item_id');

    if v_menu_item_id is null
       or coalesce(v_item ->> 'quantity', '') !~ '^[0-9]{1,2}$' then
      raise exception 'ITEM_INVALID' using errcode = '22023';
    end if;

    v_qty := (v_item ->> 'quantity')::integer;

    if v_qty < 1 or v_qty > 99 then
      raise exception 'ITEM_INVALID' using errcode = '22023';
    end if;

    select * into v_mi
    from public.menu_items i
    where i.id = v_menu_item_id
      and i.restaurant_id = v_rest.id
      and i.is_active
      and i.is_available
    for share;

    if not found then
      raise exception 'ITEM_UNAVAILABLE' using errcode = '23514';
    end if;

    if not exists (
      select 1 from public.menu_categories c
      where c.id = v_mi.category_id and c.is_active
    ) then
      raise exception 'ITEM_UNAVAILABLE' using errcode = '23514';
    end if;

    v_opts := coalesce(v_item -> 'option_choice_ids', '[]'::jsonb);

    if jsonb_typeof(v_opts) <> 'array' then
      raise exception 'OPTION_SELECTION_INVALID' using errcode = '23514';
    end if;

    if exists (
      select 1
      from jsonb_array_elements_text(v_opts) chosen(value)
      where app.try_uuid(chosen.value) is null
    ) then
      raise exception 'OPTION_SELECTION_INVALID' using errcode = '23514';
    end if;

    if (
      select count(*) from jsonb_array_elements_text(v_opts)
    ) <> (
      select count(distinct value) from jsonb_array_elements_text(v_opts)
    ) then
      raise exception 'OPTION_SELECTION_INVALID' using errcode = '23514';
    end if;

    if exists (
      select 1
      from jsonb_array_elements_text(v_opts) chosen(value)
      left join public.option_choices oc on oc.id = app.try_uuid(chosen.value)
      left join public.option_groups og on og.id = oc.group_id
      where oc.id is null
         or og.menu_item_id is distinct from v_mi.id
         or not oc.is_available
    ) then
      raise exception 'OPTION_SELECTION_INVALID' using errcode = '23514';
    end if;

    if exists (
      select 1
      from public.option_groups og
      where og.menu_item_id = v_mi.id
        and (
          select count(*)
          from jsonb_array_elements_text(v_opts) chosen(value)
          join public.option_choices oc on oc.id = app.try_uuid(chosen.value)
          where oc.group_id = og.id
        ) not between og.min_select and og.max_select
    ) then
      raise exception 'OPTION_SELECTION_INVALID' using errcode = '23514';
    end if;

    select coalesce(sum(oc.price_delta_piastres), 0)
    into v_delta
    from jsonb_array_elements_text(v_opts) chosen(value)
    join public.option_choices oc on oc.id = app.try_uuid(chosen.value);

    v_unit := v_mi.price_piastres;
    v_line := v_unit * v_qty + v_delta * v_qty;
    v_subtotal := v_subtotal + v_line;

    v_lines := v_lines || jsonb_build_object(
      'menu_item_id', v_mi.id,
      'name', v_mi.name_ar,
      'unit', v_unit,
      'qty', v_qty,
      'delta', v_delta * v_qty,
      'line_total', v_line,
      'options', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', oc.id,
          'name', oc.name_ar,
          'delta', oc.price_delta_piastres
        ) order by og.sort_order, oc.sort_order, oc.id)
        from jsonb_array_elements_text(v_opts) chosen(value)
        join public.option_choices oc on oc.id = app.try_uuid(chosen.value)
        join public.option_groups og on og.id = oc.group_id
      ), '[]'::jsonb)
    );
  end loop;

  if v_subtotal < v_min_order then
    raise exception 'MIN_ORDER_NOT_MET' using errcode = '23514';
  end if;

  v_coupon_code := nullif(btrim(coalesce(p_payload ->> 'coupon_code', '')), '');

  if v_coupon_code is not null then
    select * into v_coupon
    from public.coupons c
    where c.city_id = v_rest.city_id
      and c.code = upper(v_coupon_code)
      and (c.restaurant_id is null or c.restaurant_id = v_rest.id)
      and c.is_active
      and c.starts_at <= now()
      and (c.ends_at is null or c.ends_at > now())
    for update;

    if not found then
      raise exception 'COUPON_INVALID' using errcode = '22023';
    end if;

    if v_subtotal < v_coupon.min_order_piastres then
      raise exception 'COUPON_MIN_ORDER' using errcode = '23514';
    end if;

    select count(*) into v_used
    from public.coupon_redemptions r
    join public.orders o on o.id = r.order_id
    where r.coupon_id = v_coupon.id
      and o.status not in ('cancelled', 'rejected');

    if v_coupon.usage_limit_total is not null and v_used >= v_coupon.usage_limit_total then
      raise exception 'COUPON_EXHAUSTED' using errcode = '23514';
    end if;

    select count(*) into v_used_by_user
    from public.coupon_redemptions r
    join public.orders o on o.id = r.order_id
    where r.coupon_id = v_coupon.id
      and r.user_id = v_uid
      and o.status not in ('cancelled', 'rejected');

    if v_coupon.usage_limit_per_user is not null
       and v_used_by_user >= v_coupon.usage_limit_per_user then
      raise exception 'COUPON_USED' using errcode = '23514';
    end if;

    v_discount := case
      when v_coupon.type = 'percent' then (v_subtotal * v_coupon.value) / 100
      else least(v_coupon.value, v_subtotal)
    end;

    if v_coupon.max_discount_piastres is not null then
      v_discount := least(v_discount, v_coupon.max_discount_piastres);
    end if;

    v_discount := least(v_discount, v_subtotal);
  end if;

  v_total := v_subtotal + v_fee - v_discount;

  v_address_snapshot := jsonb_build_object(
    'label', v_address.label,
    'text', v_address.address_text,
    'details', v_address.details,
    'zone_id', v_address.zone_id,
    'city_id', v_address.city_id
  );

  begin
    insert into public.orders (
      city_id, restaurant_id, customer_id, zone_id, status, fulfillment_type,
      payment_method, subtotal_piastres, delivery_fee_piastres, discount_piastres,
      total_piastres, coupon_id, address_snapshot, customer_note, idempotency_key
    ) values (
      v_rest.city_id, v_rest.id, v_uid, v_zone_id, 'pending', 'delivery',
      'cash', v_subtotal, v_fee, v_discount,
      v_total, v_coupon.id, v_address_snapshot, v_note, p_idem
    )
    returning * into v_order;
  exception when unique_violation then
    -- Two retries raced; the winner's row is the answer for both.
    select * into v_existing
    from public.orders o
    where o.customer_id = v_uid and o.idempotency_key = p_idem;

    if not found then
      raise;
    end if;

    return app.order_payload(v_existing) || jsonb_build_object('replayed', true);
  end;

  for v_item in select value from jsonb_array_elements(v_lines) loop
    insert into public.order_items (
      order_id, menu_item_id, name_snapshot, unit_price_piastres, quantity,
      options_delta_piastres, line_total_piastres
    ) values (
      v_order.id,
      app.try_uuid(v_item ->> 'menu_item_id'),
      v_item ->> 'name',
      (v_item ->> 'unit')::bigint,
      (v_item ->> 'qty')::smallint,
      (v_item ->> 'delta')::bigint,
      (v_item ->> 'line_total')::bigint
    )
    returning id into v_order_item_id;

    for v_opt in select value from jsonb_array_elements(v_item -> 'options') loop
      insert into public.order_item_options (
        order_item_id, option_choice_id, name_snapshot, price_delta_piastres
      ) values (
        v_order_item_id,
        app.try_uuid(v_opt ->> 'id'),
        v_opt ->> 'name',
        (v_opt ->> 'delta')::bigint
      );
    end loop;
  end loop;

  if v_coupon.id is not null then
    insert into public.coupon_redemptions (coupon_id, user_id, order_id)
    values (v_coupon.id, v_uid, v_order.id);
  end if;

  insert into public.outbox_events (type, payload)
  values ('order.created', jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'restaurant_id', v_order.restaurant_id,
    'customer_id', v_order.customer_id,
    'city_id', v_order.city_id,
    'total_piastres', v_order.total_piastres
  ));

  insert into public.audit_log (actor_id, action, entity_type, entity_id, city_id, after)
  values (v_uid, 'order.place', 'order', v_order.id, v_order.city_id,
          app.order_payload(v_order));

  return app.order_payload(v_order) || jsonb_build_object('replayed', false);
end;
$$;

-- ── 5. update_order_status: restaurant and administration lifecycle ─────────
create or replace function public.update_order_status(
  p_order uuid,
  p_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app.uid();
  v_order public.orders;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_scope text;
  v_from text;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select * into v_order from public.orders o where o.id = p_order for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_from := v_order.status;

  if app.is_restaurant_staff(v_order.restaurant_id) then
    v_scope := 'restaurant';
  elsif app.is_city_admin(v_order.city_id) or app.is_super_admin() then
    v_scope := 'admin';
  else
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if p_status is null or p_status not in (
    'confirmed', 'preparing', 'out_for_delivery', 'delivered', 'cancelled', 'rejected'
  ) then
    raise exception 'STATUS_INVALID' using errcode = '22023';
  end if;

  if v_order.status = p_status then
    raise exception 'STATUS_UNCHANGED' using errcode = '23514';
  end if;

  if not app.order_transition_allowed(v_order.status, p_status) then
    raise exception 'ORDER_TRANSITION_NOT_ALLOWED' using errcode = '23514';
  end if;

  if p_status in ('cancelled', 'rejected')
     and (v_note is null or length(v_note) < 3) then
    raise exception 'CANCEL_REASON_REQUIRED' using errcode = '22023';
  end if;

  if p_status = 'rejected' and v_scope <> 'restaurant' and v_scope <> 'admin' then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  update public.orders o
  set status = p_status,
      confirmed_at = case when p_status = 'confirmed' then now() else o.confirmed_at end,
      delivered_at = case when p_status = 'delivered' then now() else o.delivered_at end,
      cancelled_at = case when p_status in ('cancelled', 'rejected') then now() else o.cancelled_at end,
      cancellation_reason = case
        when p_status in ('cancelled', 'rejected') then left(v_note, 300)
        else o.cancellation_reason
      end
  where o.id = v_order.id
  returning * into v_order;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, city_id, before, after)
  values (v_uid, 'order.status', 'order', v_order.id, v_order.city_id,
          jsonb_build_object('status', v_from),
          jsonb_build_object('status', p_status, 'note', v_note, 'scope', v_scope));

  insert into public.outbox_events (type, payload)
  values ('order.status_changed', jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'status', v_order.status,
    'customer_id', v_order.customer_id,
    'restaurant_id', v_order.restaurant_id
  ));

  return app.order_payload(v_order);
end;
$$;

-- ── 6. cancel_order: customer window, merchant, administration ──────────────
create or replace function public.cancel_order(p_order uuid, p_reason text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app.uid();
  v_order public.orders;
  v_reason text := nullif(btrim(coalesce(p_reason, '')), '');
  v_scope text;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select * into v_order from public.orders o where o.id = p_order for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_reason is null or length(v_reason) < 3 then
    raise exception 'CANCEL_REASON_REQUIRED' using errcode = '22023';
  end if;

  if v_order.status in ('delivered', 'cancelled', 'rejected') then
    raise exception 'ORDER_ALREADY_CLOSED' using errcode = '23514';
  end if;

  if v_order.customer_id = v_uid then
    v_scope := 'customer';
  elsif app.is_restaurant_staff(v_order.restaurant_id) then
    v_scope := 'restaurant';
  elsif app.is_city_admin(v_order.city_id) or app.is_super_admin() then
    v_scope := 'admin';
  else
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if v_scope = 'customer' then
    if v_order.status <> 'pending'
       or v_order.placed_at < now() - app.customer_cancel_window() then
      raise exception 'CANCEL_WINDOW_CLOSED' using errcode = '23514';
    end if;
  elsif v_scope = 'restaurant' then
    if v_order.status not in ('pending', 'confirmed', 'preparing') then
      raise exception 'CANCEL_NOT_ALLOWED' using errcode = '23514';
    end if;
  end if;

  update public.orders o
  set status = 'cancelled',
      cancelled_at = now(),
      cancellation_reason = left(v_reason, 300)
  where o.id = v_order.id
  returning * into v_order;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, city_id, after)
  values (v_uid, 'order.cancel', 'order', v_order.id, v_order.city_id,
          jsonb_build_object('reason', v_reason, 'scope', v_scope));

  insert into public.outbox_events (type, payload)
  values ('order.cancelled', jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'customer_id', v_order.customer_id,
    'restaurant_id', v_order.restaurant_id,
    'reason', v_reason
  ));

  return app.order_payload(v_order);
end;
$$;

-- ── 7. Grants: signed-in callers only ───────────────────────────────────────
revoke execute on function public.place_order(jsonb, text) from public, anon;
revoke execute on function public.validate_coupon(text, bigint, uuid) from public, anon;
revoke execute on function public.update_order_status(uuid, text, text) from public, anon;
revoke execute on function public.cancel_order(uuid, text) from public, anon;

grant execute on function public.place_order(jsonb, text) to authenticated;
grant execute on function public.validate_coupon(text, bigint, uuid) to authenticated;
grant execute on function public.update_order_status(uuid, text, text) to authenticated;
grant execute on function public.cancel_order(uuid, text) to authenticated;
