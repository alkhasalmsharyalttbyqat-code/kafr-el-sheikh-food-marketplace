-- P3 · blocked accounts are cut off inside RLS (section 9.3).
-- app.uid() returns NULL for a blocked account, so every ownership check and
-- every authorization helper fails closed without touching each policy's
-- wording beyond swapping auth.uid() for app.uid().

create or replace function app.is_blocked_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.is_blocked from public.profiles p where p.id = auth.uid()),
    false
  );
$$;

create or replace function app.uid()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.id
  from public.profiles p
  where p.id = auth.uid() and not p.is_blocked;
$$;

-- Authorization helpers now go through app.uid().
create or replace function app.is_restaurant_member(p_restaurant uuid, p_roles text[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.restaurant_members m
    where m.restaurant_id = p_restaurant
      and m.user_id = app.uid()
      and m.is_active
      and m.role = any (p_roles)
  );
$$;

create or replace function app.is_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_platform_roles r
    where r.user_id = app.uid() and r.role = 'super_admin'
  );
$$;

create or replace function app.is_city_admin(p_city uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_platform_roles r
    where r.user_id = app.uid()
      and (r.role = 'super_admin' or (r.role = 'admin' and r.city_id = p_city))
  );
$$;

create or replace function app.can_read_order(p_order uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order
      and (o.customer_id = app.uid()
           or app.is_restaurant_staff(o.restaurant_id)
           or app.is_city_admin(o.city_id))
  );
$$;

create or replace function app.is_driver_member(p_member uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.restaurant_members m
    where m.id = p_member and m.user_id = app.uid() and m.is_active
  );
$$;

create or replace function app.actor_profile_id()
returns uuid language sql stable security definer set search_path = '' as $$
  select app.uid();
$$;

-- Ownership policies follow the same rule.
drop policy profiles_select_self on public.profiles;
create policy profiles_select_self on public.profiles
  for select to authenticated using (id = app.uid());

drop policy profiles_update_self on public.profiles;
create policy profiles_update_self on public.profiles
  for update to authenticated using (id = app.uid()) with check (id = app.uid());

drop policy user_platform_roles_select on public.user_platform_roles;
create policy user_platform_roles_select on public.user_platform_roles
  for select to authenticated using (user_id = app.uid() or app.is_super_admin());

drop policy restaurant_members_select on public.restaurant_members;
create policy restaurant_members_select on public.restaurant_members
  for select to authenticated
  using (
    user_id = app.uid()
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin(app.restaurant_city(restaurant_id))
  );

drop policy addresses_all_self on public.addresses;
create policy addresses_all_self on public.addresses
  for all to authenticated using (user_id = app.uid()) with check (user_id = app.uid());

drop policy orders_select on public.orders;
create policy orders_select on public.orders
  for select to authenticated
  using (
    customer_id = app.uid()
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin(city_id)
  );

drop policy favorites_all_self on public.favorites;
create policy favorites_all_self on public.favorites
  for all to authenticated using (user_id = app.uid()) with check (user_id = app.uid());

drop policy device_tokens_all_self on public.device_tokens;
create policy device_tokens_all_self on public.device_tokens
  for all to authenticated using (user_id = app.uid()) with check (user_id = app.uid());

drop policy notifications_select_self on public.notifications;
create policy notifications_select_self on public.notifications
  for select to authenticated using (user_id = app.uid());

drop policy notifications_update_self on public.notifications;
create policy notifications_update_self on public.notifications
  for update to authenticated using (user_id = app.uid()) with check (user_id = app.uid());

drop policy order_location_shares_select on public.order_location_shares;
create policy order_location_shares_select on public.order_location_shares
  for select to authenticated
  using (
    customer_id = app.uid()
    or (
      revoked_at is null
      and expires_at > now()
      and app.order_is_active(order_id)
      and app.is_restaurant_staff(restaurant_id)
    )
  );

drop policy order_location_shares_insert_self on public.order_location_shares;
create policy order_location_shares_insert_self on public.order_location_shares
  for insert to authenticated with check (customer_id = app.uid());

drop policy order_location_shares_update_self on public.order_location_shares;
create policy order_location_shares_update_self on public.order_location_shares
  for update to authenticated using (customer_id = app.uid()) with check (customer_id = app.uid());

drop policy consent_log_select_self on public.consent_log;
create policy consent_log_select_self on public.consent_log
  for select to authenticated using (user_id = app.uid());

drop policy consent_log_insert_self on public.consent_log;
create policy consent_log_insert_self on public.consent_log
  for insert to authenticated with check (user_id = app.uid());

drop policy coupon_redemptions_select on public.coupon_redemptions;
create policy coupon_redemptions_select on public.coupon_redemptions
  for select to authenticated
  using (user_id = app.uid() or app.can_read_order(order_id));

drop policy driver_location_shares_select on public.driver_location_shares;
create policy driver_location_shares_select on public.driver_location_shares
  for select to authenticated
  using (
    revoked_at is null
    and expires_at > now()
    and (app.is_restaurant_staff(restaurant_id) or app.is_driver_member(driver_member_id))
  );
