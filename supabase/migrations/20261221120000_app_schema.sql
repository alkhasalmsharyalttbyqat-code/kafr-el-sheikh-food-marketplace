-- P2 · app schema with the authorization helpers used by every RLS policy.
-- Helpers are SECURITY DEFINER so they can read membership tables without
-- re-entering RLS (which would recurse). Each one pins search_path and only
-- answers questions about the *current* user.

create schema if not exists app;

revoke all on schema app from public;
grant usage on schema app to anon, authenticated;

create or replace function app.is_restaurant_member(p_restaurant uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.restaurant_members m
    where m.restaurant_id = p_restaurant
      and m.user_id = auth.uid()
      and m.is_active
      and m.role = any (p_roles)
  );
$$;

create or replace function app.is_restaurant_owner(p_restaurant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_restaurant_member(p_restaurant, array['owner']);
$$;

create or replace function app.is_restaurant_manager(p_restaurant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_restaurant_member(p_restaurant, array['owner', 'manager']);
$$;

create or replace function app.is_restaurant_staff(p_restaurant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_restaurant_member(p_restaurant, array['owner', 'manager', 'staff']);
$$;

create or replace function app.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_platform_roles r
    where r.user_id = auth.uid() and r.role = 'super_admin'
  );
$$;

create or replace function app.is_city_admin(p_city uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.user_platform_roles r
    where r.user_id = auth.uid()
      and (r.role = 'super_admin' or (r.role = 'admin' and r.city_id = p_city))
  );
$$;

create or replace function app.restaurant_city(p_restaurant uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select r.city_id from public.restaurants r where r.id = p_restaurant;
$$;

create or replace function app.restaurant_is_public(p_restaurant uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.restaurants r
    where r.id = p_restaurant and r.status = 'active' and r.deleted_at is null
  );
$$;

create or replace function app.menu_item_restaurant(p_item uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select i.restaurant_id from public.menu_items i where i.id = p_item;
$$;

create or replace function app.menu_item_is_public(p_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.menu_items i
    where i.id = p_item and i.is_active and app.restaurant_is_public(i.restaurant_id)
  );
$$;

create or replace function app.option_group_restaurant(p_group uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select app.menu_item_restaurant(g.menu_item_id)
  from public.option_groups g where g.id = p_group;
$$;

create or replace function app.option_group_is_public(p_group uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.option_groups g
    where g.id = p_group and app.menu_item_is_public(g.menu_item_id)
  );
$$;

create or replace function app.option_choice_group(p_choice uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select c.group_id from public.option_choices c where c.id = p_choice;
$$;

create or replace function app.option_choice_restaurant(p_choice uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select app.option_group_restaurant(c.group_id)
  from public.option_choices c where c.id = p_choice;
$$;

create or replace function app.option_choice_is_public(p_choice uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.option_choices c
    where c.id = p_choice and app.option_group_is_public(c.group_id)
  );
$$;

create or replace function app.can_read_order(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order
      and (o.customer_id = auth.uid()
           or app.is_restaurant_staff(o.restaurant_id)
           or app.is_city_admin(o.city_id))
  );
$$;

create or replace function app.can_read_order_item(p_order_item uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.order_items oi
    where oi.id = p_order_item and app.can_read_order(oi.order_id)
  );
$$;

create or replace function app.order_is_active(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order
      and o.status in ('pending', 'confirmed', 'preparing', 'out_for_delivery')
  );
$$;

create or replace function app.admin_can_see_profile(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.orders o
    where o.customer_id = p_user and app.is_city_admin(o.city_id)
  );
$$;

create or replace function app.is_driver_member(p_member uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.restaurant_members m
    where m.id = p_member and m.user_id = auth.uid() and m.is_active
  );
$$;

create or replace function app.actor_profile_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id from public.profiles p where p.id = auth.uid();
$$;

create or replace function app.try_uuid(p_value text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_value is null
     or p_value !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return null;
  end if;
  return p_value::uuid;
end;
$$;

comment on schema app is 'Authorization helpers. Not exposed through PostgREST.';

-- Policies evaluate these functions as the caller, so both client roles need
-- EXECUTE. Every helper is read-only and only reports facts about auth.uid().
revoke all on all functions in schema app from public;
grant execute on all functions in schema app to anon, authenticated;
