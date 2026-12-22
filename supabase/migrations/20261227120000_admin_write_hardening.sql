-- P7.2 · Administrative direct-write hardening (ADR-0020).
--
-- ADR-0019 gated the administrative *reads*. The write side still answered to the
-- role alone, and a probe on the live schema proved what that meant for an aal1
-- administrator (password only, no challenge):
--
--   * INSERT into public.user_platform_roles ... 'super_admin'   -> 1 row
--   * INSERT into public.settings  (global feature flag)          -> 1 row
--   * INSERT into public.coverage_zones                           -> 1 row
--   * UPDATE public.coverage_zones SET name_ar = ...              -> 1 row
--
-- UPDATE/DELETE additionally require the row to be visible under the SELECT
-- policy, so ADR-0019 narrowed them by accident, but it never closed them: an
-- aal1 admin could still rewrite any row their read policy exposed (active zones,
-- every coupon and promotion, every restaurant in the city).
--
-- The rule this migration installs: a direct table write is a self or merchant
-- operation. Every administrative write goes through an RPC that checks the role,
-- the assurance level and the city, and that leaves an audit row.

-- ── 1 · Revoke the administrative write surface ─────────────────────────────

-- Tables whose only client writer was an administrator. Their RPCs are
-- SECURITY DEFINER and keep working: admin_save_zone, admin_set_zone_active,
-- admin_set_setting, admin_grant_role (+ admin_revoke_role below),
-- admin_set_city_active.
revoke insert, update, delete on public.coverage_zones from authenticated;
revoke insert, update, delete on public.user_platform_roles from authenticated;
revoke insert, update on public.settings from authenticated;

-- Restaurants are created by approving an application (admin_review_restaurant_application)
-- and their status moves through admin_approve_restaurant. Merchants keep the
-- profile columns; `status` is no longer theirs to write.
revoke insert on public.restaurants from authenticated;
revoke update (status) on public.restaurants from authenticated;

-- restaurant_applications was created after the least-privilege matrix ran, so it
-- inherited Supabase's default privileges. TRUNCATE ignores RLS entirely; nothing
-- in the product deletes an application.
revoke truncate, references, trigger on public.restaurant_applications from authenticated;
revoke delete on public.restaurant_applications from authenticated;

-- ── 2 · Drop policies that guarded a grant nobody should hold ───────────────

drop policy cities_insert_super on public.cities;
drop policy cities_update_super on public.cities;
drop policy cities_delete_super on public.cities;

drop policy coverage_zones_insert_admin on public.coverage_zones;
drop policy coverage_zones_update_admin on public.coverage_zones;
drop policy coverage_zones_delete_admin on public.coverage_zones;

drop policy settings_insert on public.settings;
drop policy settings_update on public.settings;

drop policy user_platform_roles_insert_super on public.user_platform_roles;
drop policy user_platform_roles_update_super on public.user_platform_roles;
drop policy user_platform_roles_delete_super on public.user_platform_roles;

drop policy restaurants_insert_admin on public.restaurants;

-- ── 3 · Narrow the shared policies to their merchant/applicant branch ───────
--
-- These tables still accept direct writes, because a merchant or an applicant
-- owns the row. The administrative branch is what disappears: the city admin
-- reaches the same data through the RPC, which validates and audits.

drop policy restaurants_update_staff on public.restaurants;
create policy restaurants_update_staff on public.restaurants
  for update to authenticated
  using (app.is_restaurant_manager(id))
  with check (app.is_restaurant_manager(id));

drop policy restaurant_applications_update on public.restaurant_applications;
create policy restaurant_applications_update on public.restaurant_applications
  for update to authenticated
  using (applicant_id = app.uid())
  with check (applicant_id = app.uid());

drop policy coupons_insert on public.coupons;
create policy coupons_insert on public.coupons
  for insert to authenticated
  with check (app.is_restaurant_manager(restaurant_id));

drop policy coupons_update on public.coupons;
create policy coupons_update on public.coupons
  for update to authenticated
  using (app.is_restaurant_manager(restaurant_id))
  with check (app.is_restaurant_manager(restaurant_id));

drop policy coupons_delete on public.coupons;
create policy coupons_delete on public.coupons
  for delete to authenticated
  using (app.is_restaurant_manager(restaurant_id));

drop policy promotions_insert on public.promotions;
create policy promotions_insert on public.promotions
  for insert to authenticated
  with check (app.is_restaurant_manager(restaurant_id));

drop policy promotions_update on public.promotions;
create policy promotions_update on public.promotions
  for update to authenticated
  using (app.is_restaurant_manager(restaurant_id))
  with check (app.is_restaurant_manager(restaurant_id));

drop policy promotions_delete on public.promotions;
create policy promotions_delete on public.promotions
  for delete to authenticated
  using (app.is_restaurant_manager(restaurant_id));

drop policy restaurant_members_insert on public.restaurant_members;
create policy restaurant_members_insert on public.restaurant_members
  for insert to authenticated
  with check (
    app.is_restaurant_manager(restaurant_id)
    and (role <> 'owner' or app.is_restaurant_owner(restaurant_id))
  );

drop policy restaurant_members_update on public.restaurant_members;
create policy restaurant_members_update on public.restaurant_members
  for update to authenticated
  using (app.is_restaurant_manager(restaurant_id))
  with check (
    app.is_restaurant_manager(restaurant_id)
    and (role <> 'owner' or app.is_restaurant_owner(restaurant_id))
  );

drop policy restaurant_members_delete on public.restaurant_members;
create policy restaurant_members_delete on public.restaurant_members
  for delete to authenticated
  using (
    app.is_restaurant_manager(restaurant_id)
    and (role <> 'owner' or app.is_restaurant_owner(restaurant_id))
  );

drop policy restaurant_invites_insert on public.restaurant_invites;
create policy restaurant_invites_insert on public.restaurant_invites
  for insert to authenticated
  with check (app.is_restaurant_manager(restaurant_id));

drop policy restaurant_invites_update on public.restaurant_invites;
create policy restaurant_invites_update on public.restaurant_invites
  for update to authenticated
  using (app.is_restaurant_manager(restaurant_id))
  with check (app.is_restaurant_manager(restaurant_id));

drop policy restaurant_invites_delete on public.restaurant_invites;
create policy restaurant_invites_delete on public.restaurant_invites
  for delete to authenticated
  using (app.is_restaurant_manager(restaurant_id));

-- ── 4 · The one capability that had no RPC ─────────────────────────────────
--
-- Removing the direct grant on user_platform_roles would have left a granted role
-- impossible to take back. admin_grant_role's pair closes that.

create or replace function public.admin_revoke_role(p_user uuid, p_role text, p_city uuid default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app.uid();
  v_deleted integer;
begin
  perform app.require_super_admin();

  if p_role is null or p_role not in ('admin', 'super_admin') then
    raise exception 'INVALID_ROLE' using errcode = '22023';
  end if;

  if p_role = 'admin' and p_city is null then
    raise exception 'CITY_REQUIRED' using errcode = '22023';
  end if;

  if p_role <> 'admin' and p_city is not null then
    raise exception 'CITY_NOT_ALLOWED' using errcode = '22023';
  end if;

  if p_user = v_actor and p_role = 'super_admin' then
    raise exception 'CANNOT_REVOKE_SELF' using errcode = '22023';
  end if;

  if p_role = 'super_admin'
     and (select count(*) from public.user_platform_roles r where r.role = 'super_admin') <= 1 then
    raise exception 'LAST_SUPER_ADMIN' using errcode = '23514';
  end if;

  delete from public.user_platform_roles
   where user_id = p_user
     and role = p_role
     and city_id is not distinct from p_city;

  get diagnostics v_deleted = row_count;

  if v_deleted = 0 then
    raise exception 'ROLE_NOT_FOUND' using errcode = 'P0002';
  end if;

  return jsonb_build_object('ok', true, 'role', p_role, 'city_id', p_city);
end;
$$;

revoke all on function public.admin_revoke_role(uuid, text, uuid) from public, anon;
grant execute on function public.admin_revoke_role(uuid, text, uuid) to authenticated;
