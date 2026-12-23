-- P7 hardening · the second factor is decided by the token, not by enrolment state.
--
-- Before this migration `app.admin_mfa_ok()` returned true for any account with
-- no verified factor, so an administrator who never enrolled could run every
-- admin RPC with an aal1 token. Enrolment is self-service on GoTrue (it manages
-- only the caller's own factors and cannot write platform data), so the guard
-- below can demand aal2 unconditionally without locking a new administrator out:
-- they enrol, verify, and the session is upgraded to aal2 before any RPC runs.
--
-- A verified factor is not sufficient on its own: the claim must also be aal2,
-- because a token minted before the challenge still carries aal1.

create or replace function app.admin_mfa_ok()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2';
$$;

revoke all on function app.admin_mfa_ok() from public, anon;
grant execute on function app.admin_mfa_ok() to authenticated;

comment on function app.admin_mfa_ok() is
  'True only for an aal2 token. Enrolment state is irrelevant: an unenrolled administrator is refused, not waved through.';

/**
 * Platform-level twin of `app.require_admin(city)` for RPCs that have no city
 * argument (role grants, blocking, city activation, usage history).
 */
create or replace function app.require_super_admin()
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

  if not app.is_super_admin() then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if not app.admin_mfa_ok() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
  end if;
end;
$$;

revoke all on function app.require_super_admin() from public, anon;
grant execute on function app.require_super_admin() to authenticated;

-- ── Platform RPCs now share the one gate ────────────────────────────────────

create or replace function public.admin_set_city_active(p_city uuid, p_active boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before public.cities;
begin
  perform app.require_super_admin();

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
  perform app.require_super_admin();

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

create or replace function public.admin_grant_role(p_user uuid, p_role text, p_city uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app.require_super_admin();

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
  perform app.require_super_admin();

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

-- ── City-scoped RPCs that had no second-factor check at all ─────────────────

create or replace function public.admin_approve_restaurant(
  p_restaurant uuid,
  p_approve boolean,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_city uuid;
  v_before public.restaurants;
  v_status text;
begin
  if app.uid() is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if p_note is not null and length(btrim(p_note)) > 500 then
    raise exception 'NOTE_TOO_LONG' using errcode = '22001';
  end if;

  select * into v_before
  from public.restaurants
  where id = p_restaurant and deleted_at is null
  for update;

  if not found then
    raise exception 'RESTAURANT_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_city := v_before.city_id;

  perform app.require_admin(v_city);

  v_status := case when p_approve then 'active' else 'suspended' end;

  if v_before.status = v_status then
    return jsonb_build_object(
      'restaurant_id', p_restaurant,
      'status', v_status,
      'changed', false
    );
  end if;

  update public.restaurants
  set status = v_status,
      is_accepting_orders = case when p_approve then is_accepting_orders else false end,
      updated_at = now()
  where id = p_restaurant;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, city_id, before, after)
  values (
    app.uid(),
    case when p_approve then 'restaurant.approve' else 'restaurant.suspend' end,
    'restaurant',
    p_restaurant,
    v_city,
    jsonb_build_object('status', v_before.status, 'is_accepting_orders', v_before.is_accepting_orders),
    jsonb_build_object('status', v_status, 'note', nullif(btrim(coalesce(p_note, '')), ''))
  );

  return jsonb_build_object(
    'restaurant_id', p_restaurant,
    'status', v_status,
    'changed', true
  );
end;
$$;

create or replace function public.admin_review_restaurant_application(
  p_application uuid,
  p_approve boolean,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app.uid();
  v_app public.restaurant_applications;
  v_restaurant_id uuid;
  v_slug text;
begin
  if v_actor is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select * into v_app
  from public.restaurant_applications
  where id = p_application
  for update;

  if not found then
    raise exception 'APPLICATION_NOT_FOUND' using errcode = 'P0002';
  end if;

  perform app.require_admin(v_app.city_id);

  if v_app.status <> 'pending' then
    raise exception 'APPLICATION_ALREADY_DECIDED' using errcode = '22023';
  end if;

  if p_note is not null and length(p_note) > 500 then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;

  if p_approve then
    v_slug := app.unique_restaurant_slug(v_app.restaurant_name_ar);

    insert into public.restaurants (
      city_id, name_ar, slug, description_ar, phone, address_text, status, is_accepting_orders
    ) values (
      v_app.city_id, v_app.restaurant_name_ar, v_slug, v_app.description_ar,
      v_app.phone, v_app.address_text, 'active', false
    ) returning id into v_restaurant_id;

    insert into public.restaurant_members (restaurant_id, user_id, role)
    values (v_restaurant_id, v_app.applicant_id, 'owner');
  end if;

  update public.restaurant_applications
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = v_actor,
         decided_at = now(),
         decision_note = p_note,
         restaurant_id = v_restaurant_id
   where id = p_application;

  return jsonb_build_object(
    'ok', true,
    'status', case when p_approve then 'approved' else 'rejected' end,
    'restaurant_id', v_restaurant_id
  );
end;
$$;

-- ── Order RPCs: the admin scope needs the second factor, staff scope does not ─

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

  if v_scope = 'admin' and not app.admin_mfa_ok() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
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

  if v_scope = 'admin' and not app.admin_mfa_ok() then
    raise exception 'MFA_REQUIRED' using errcode = '42501';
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

-- ── Customer contact: the admin branch is a privileged read of personal data ─

create or replace function public.order_contact(p_order uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app.uid();
  v_order public.orders;
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select * into v_order from public.orders o where o.id = p_order;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if app.is_restaurant_staff(v_order.restaurant_id) then
    null;
  elsif app.is_city_admin(v_order.city_id) or app.is_super_admin() then
    if not app.admin_mfa_ok() then
      raise exception 'MFA_REQUIRED' using errcode = '42501';
    end if;
  else
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles p where p.id = v_order.customer_id;

  return jsonb_build_object(
    'order_id', v_order.id,
    'full_name', v_profile.full_name,
    'phone', v_profile.phone
  );
end;
$$;

-- ── Grants: `create or replace` keeps them, new helper needs its own ────────

revoke all on function public.admin_set_city_active(uuid, boolean) from public, anon;
revoke all on function public.admin_usage_snapshots(integer) from public, anon;
revoke all on function public.admin_grant_role(uuid, text, uuid) from public, anon;
revoke all on function public.admin_set_blocked(uuid, boolean) from public, anon;
revoke all on function public.admin_approve_restaurant(uuid, boolean, text) from public, anon;
revoke all on function public.admin_review_restaurant_application(uuid, boolean, text) from public, anon;
revoke all on function public.update_order_status(uuid, text, text) from public, anon;
revoke all on function public.cancel_order(uuid, text) from public, anon;
revoke all on function public.order_contact(uuid) from public, anon;

grant execute on function public.admin_set_city_active(uuid, boolean) to authenticated;
grant execute on function public.admin_usage_snapshots(integer) to authenticated;
grant execute on function public.admin_grant_role(uuid, text, uuid) to authenticated;
grant execute on function public.admin_set_blocked(uuid, boolean) to authenticated;
grant execute on function public.admin_approve_restaurant(uuid, boolean, text) to authenticated;
grant execute on function public.admin_review_restaurant_application(uuid, boolean, text) to authenticated;
grant execute on function public.update_order_status(uuid, text, text) to authenticated;
grant execute on function public.cancel_order(uuid, text) to authenticated;
grant execute on function public.order_contact(uuid) to authenticated;
