-- P2 · guard triggers, audit trail (S11) and D-08 location revocation.

-- The status trail must be writable even though clients cannot INSERT into
-- order_status_history. Trigger functions cannot be called directly.
create or replace function public.tg_orders_record_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.order_status_history (order_id, from_status, to_status, changed_by)
  values (new.id, old.status, new.status, app.actor_profile_id());
  return null;
end;
$$;

create or replace function public.tg_orders_record_initial_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.order_status_history (order_id, from_status, to_status, changed_by)
  values (new.id, null, new.status, app.actor_profile_id());
  return null;
end;
$$;

-- ── Audit trail ─────────────────────────────────────────────────────────────
create or replace function app.audit_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old jsonb;
  v_new jsonb;
  v_row jsonb;
begin
  if tg_op = 'DELETE' then
    v_old := to_jsonb(old);
    v_row := v_old;
  elsif tg_op = 'UPDATE' then
    v_old := to_jsonb(old);
    v_new := to_jsonb(new);
    v_row := v_new;
  else
    v_new := to_jsonb(new);
    v_row := v_new;
  end if;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, city_id, before, after)
  values (
    app.actor_profile_id(),
    lower(tg_op),
    tg_table_name,
    app.try_uuid(v_row ->> 'id'),
    app.try_uuid(v_row ->> 'city_id'),
    v_old,
    v_new
  );

  return null;
end;
$$;

create trigger cities_audit after insert or update or delete on public.cities
  for each row execute function app.audit_row();
create trigger coverage_zones_audit after insert or update or delete on public.coverage_zones
  for each row execute function app.audit_row();
create trigger restaurants_audit after insert or update or delete on public.restaurants
  for each row execute function app.audit_row();
create trigger restaurant_members_audit after insert or update or delete on public.restaurant_members
  for each row execute function app.audit_row();
create trigger user_platform_roles_audit after insert or update or delete on public.user_platform_roles
  for each row execute function app.audit_row();
create trigger coupons_audit after insert or update or delete on public.coupons
  for each row execute function app.audit_row();
create trigger promotions_audit after insert or update or delete on public.promotions
  for each row execute function app.audit_row();
create trigger settings_audit after insert or update or delete on public.settings
  for each row execute function app.audit_row();

-- ── Privilege guards (S5: no self-escalation) ───────────────────────────────
create or replace function public.tg_restaurants_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status
     or new.rating_avg is distinct from old.rating_avg
     or new.rating_count is distinct from old.rating_count
     or new.deleted_at is distinct from old.deleted_at
     or new.city_id is distinct from old.city_id
     or new.slug is distinct from old.slug then
    if not (app.is_city_admin(old.city_id) or app.is_super_admin()) then
      raise exception 'restaurants: only city administration may change status, rating, city, slug or deletion'
        using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

create trigger restaurants_guard before update on public.restaurants
  for each row execute function public.tg_restaurants_guard();

create or replace function public.tg_profiles_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.is_blocked is distinct from old.is_blocked and not app.is_super_admin() then
    raise exception 'profiles: only platform administration may block an account'
      using errcode = '42501';
  end if;
  if new.id is distinct from old.id then
    raise exception 'profiles: identity cannot be rewritten' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_guard before update on public.profiles
  for each row execute function public.tg_profiles_guard();

create or replace function public.tg_restaurant_members_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_remaining_owners integer;
begin
  if tg_op = 'UPDATE' then
    if new.restaurant_id is distinct from old.restaurant_id
       or new.user_id is distinct from old.user_id then
      raise exception 'restaurant_members: a membership cannot be moved'
        using errcode = '42501';
    end if;

    if new.role is distinct from old.role
       and old.user_id = auth.uid()
       and not app.is_super_admin() then
      raise exception 'restaurant_members: you cannot change your own role'
        using errcode = '42501';
    end if;
  end if;

  if old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner' or not new.is_active) then
    select count(*) into v_remaining_owners
    from public.restaurant_members m
    where m.restaurant_id = old.restaurant_id
      and m.role = 'owner'
      and m.is_active
      and m.id <> old.id;

    if v_remaining_owners = 0 then
      raise exception 'restaurant_members: a restaurant must keep an active owner'
        using errcode = '23514';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger restaurant_members_guard before update or delete on public.restaurant_members
  for each row execute function public.tg_restaurant_members_guard();

-- ── D-08: location sharing stops the moment the order ends ──────────────────
create or replace function public.tg_orders_revoke_location_shares()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status in ('delivered', 'cancelled', 'rejected') then
    update public.order_location_shares
       set revoked_at = coalesce(revoked_at, now()),
           shared_lat = null,
           shared_lng = null
     where order_id = new.id and revoked_at is null;

    update public.driver_location_shares
       set revoked_at = coalesce(revoked_at, now())
     where order_id = new.id and revoked_at is null;
  end if;
  return null;
end;
$$;

create trigger orders_revoke_location_shares after update of status on public.orders
  for each row execute function public.tg_orders_revoke_location_shares();
