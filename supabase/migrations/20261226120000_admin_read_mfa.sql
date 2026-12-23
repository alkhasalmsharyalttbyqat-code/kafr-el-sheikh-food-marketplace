-- P7 hardening · administrative reads need the second factor as well.
--
-- ADR-0017 gated every admin *write* behind aal2, but the read policies still
-- answered to the role alone: a city administrator holding an aal1 token could
-- list the city audit trail, every order in the city, the customer profiles those
-- orders point at, the applications waiting for a decision and the merchants'
-- private documents in Storage. The role check was right; the assurance check was
-- missing.
--
-- The two helpers below keep that rule in one place. They are the read-side twins
-- of `app.require_admin`/`app.require_super_admin`: same role test, plus
-- `app.admin_mfa_ok()`. Merchant and customer branches of the same policies are
-- untouched, so a member of staff never needs a second factor to see their own
-- restaurant, and a customer never needs one to see their own order.

create or replace function app.is_city_admin_mfa(p_city uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_city_admin(p_city) and app.admin_mfa_ok();
$$;

create or replace function app.is_super_admin_mfa()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app.is_super_admin() and app.admin_mfa_ok();
$$;

comment on function app.is_city_admin_mfa(uuid) is
  'City administrator scope that also requires an aal2 token. Use in read policies for administrative rows.';
comment on function app.is_super_admin_mfa() is
  'Platform administrator scope that also requires an aal2 token. Use in read policies for administrative rows.';

revoke all on function app.is_city_admin_mfa(uuid) from public, anon;
revoke all on function app.is_super_admin_mfa() from public, anon;
-- `anon` evaluates the same policies (public catalog rows) and Postgres checks
-- EXECUTE per role, so the helper has to be callable there too; it answers false.
grant execute on function app.is_city_admin_mfa(uuid) to anon, authenticated;
grant execute on function app.is_super_admin_mfa() to anon, authenticated;

-- ── Audit trail ─────────────────────────────────────────────────────────────

drop policy audit_log_select_admin on public.audit_log;
create policy audit_log_select_admin on public.audit_log
  for select to authenticated
  using (app.is_city_admin_mfa(city_id) or app.is_super_admin_mfa());

-- ── Orders: the city scope is administrative, the customer and staff are not ─

drop policy orders_select on public.orders;
create policy orders_select on public.orders
  for select to authenticated
  using (
    customer_id = app.uid()
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin_mfa(city_id)
  );

-- ── Profiles: an administrator reads a customer only after the challenge ─────

drop policy profiles_select_admin on public.profiles;
create policy profiles_select_admin on public.profiles
  for select to authenticated
  using (
    app.is_super_admin_mfa()
    or (app.admin_can_see_profile(id) and app.admin_mfa_ok())
  );

-- ── Applications waiting for a decision carry phone and address ─────────────

drop policy restaurant_applications_select on public.restaurant_applications;
create policy restaurant_applications_select on public.restaurant_applications
  for select to authenticated
  using (applicant_id = app.uid() or app.is_city_admin_mfa(city_id));

-- ── Governance tables ───────────────────────────────────────────────────────

drop policy cities_select on public.cities;
create policy cities_select on public.cities
  for select to anon, authenticated
  using (is_active or app.is_city_admin_mfa(id));

drop policy coverage_zones_select on public.coverage_zones;
create policy coverage_zones_select on public.coverage_zones
  for select to anon, authenticated
  using (is_active or app.is_city_admin_mfa(city_id));

drop policy settings_select on public.settings;
create policy settings_select on public.settings
  for select to authenticated
  using (city_id is null or app.is_city_admin_mfa(city_id));

drop policy user_platform_roles_select on public.user_platform_roles;
create policy user_platform_roles_select on public.user_platform_roles
  for select to authenticated
  using (user_id = app.uid() or app.is_super_admin_mfa());

-- ── Merchant data: the city administrator branch is administrative ──────────

drop policy restaurants_select on public.restaurants;
create policy restaurants_select on public.restaurants
  for select to anon, authenticated
  using (
    (deleted_at is null and status = 'active')
    or app.is_restaurant_staff(id)
    or app.is_city_admin_mfa(city_id)
  );

drop policy coupons_select on public.coupons;
create policy coupons_select on public.coupons
  for select to authenticated
  using (app.is_city_admin_mfa(city_id) or app.is_restaurant_manager(restaurant_id));

drop policy restaurant_members_select on public.restaurant_members;
create policy restaurant_members_select on public.restaurant_members
  for select to authenticated
  using (
    user_id = app.uid()
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin_mfa(app.restaurant_city(restaurant_id))
  );

drop policy menu_categories_select on public.menu_categories;
create policy menu_categories_select on public.menu_categories
  for select to anon, authenticated
  using (
    (is_active and app.restaurant_is_public(restaurant_id))
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin_mfa(app.restaurant_city(restaurant_id))
  );

drop policy menu_items_select on public.menu_items;
create policy menu_items_select on public.menu_items
  for select to anon, authenticated
  using (
    (is_active and app.restaurant_is_public(restaurant_id))
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin_mfa(app.restaurant_city(restaurant_id))
  );

drop policy option_groups_select on public.option_groups;
create policy option_groups_select on public.option_groups
  for select to anon, authenticated
  using (
    app.option_group_is_public(id)
    or app.is_restaurant_staff(app.option_group_restaurant(id))
    or app.is_city_admin_mfa(app.restaurant_city(app.option_group_restaurant(id)))
  );

drop policy option_choices_select on public.option_choices;
create policy option_choices_select on public.option_choices
  for select to anon, authenticated
  using (
    app.option_choice_is_public(id)
    or app.is_restaurant_staff(app.option_choice_restaurant(id))
    or app.is_city_admin_mfa(app.restaurant_city(app.option_choice_restaurant(id)))
  );

drop policy promotions_select on public.promotions;
create policy promotions_select on public.promotions
  for select to anon, authenticated
  using (
    (is_active and app.restaurant_is_public(restaurant_id))
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin_mfa(app.restaurant_city(restaurant_id))
  );

drop policy restaurant_hours_select on public.restaurant_hours;
create policy restaurant_hours_select on public.restaurant_hours
  for select to anon, authenticated
  using (
    app.restaurant_is_public(restaurant_id)
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin_mfa(app.restaurant_city(restaurant_id))
  );

drop policy restaurant_delivery_zones_select on public.restaurant_delivery_zones;
create policy restaurant_delivery_zones_select on public.restaurant_delivery_zones
  for select to anon, authenticated
  using (
    app.restaurant_is_public(restaurant_id)
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin_mfa(app.restaurant_city(restaurant_id))
  );

-- ── Storage: private documents are merchant-confidential ────────────────────

drop policy private_docs_read on storage.objects;
create policy private_docs_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'private-docs'
    and (
      app.is_super_admin_mfa()
      or app.is_city_admin_mfa(app.restaurant_city(app.try_uuid((storage.foldername(name))[2])))
    )
  );

-- ── `for all` policies are also SELECT policies ─────────────────────────────
--
-- Postgres applies an ALL policy to every command, so these six write policies
-- doubled as the administrative read path and bypassed the gate above: a super
-- admin on aal1 could list every city, role row and restaurant invite, and a
-- city admin every coupon, promotion and inactive zone. Splitting them into
-- INSERT/UPDATE/DELETE keeps the write behaviour byte-for-byte identical while
-- leaving SELECT to the policies rewritten above. Gating the write branches
-- themselves is a separate decision — see ADR-0017 "Still open".

drop policy cities_write_super on public.cities;
create policy cities_insert_super on public.cities
  for insert to authenticated with check (app.is_super_admin());
create policy cities_update_super on public.cities
  for update to authenticated using (app.is_super_admin()) with check (app.is_super_admin());
create policy cities_delete_super on public.cities
  for delete to authenticated using (app.is_super_admin());

drop policy coverage_zones_write_admin on public.coverage_zones;
create policy coverage_zones_insert_admin on public.coverage_zones
  for insert to authenticated with check (app.is_city_admin(city_id));
create policy coverage_zones_update_admin on public.coverage_zones
  for update to authenticated using (app.is_city_admin(city_id)) with check (app.is_city_admin(city_id));
create policy coverage_zones_delete_admin on public.coverage_zones
  for delete to authenticated using (app.is_city_admin(city_id));

drop policy coupons_write on public.coupons;
create policy coupons_insert on public.coupons
  for insert to authenticated
  with check (app.is_city_admin(city_id) or app.is_restaurant_manager(restaurant_id));
create policy coupons_update on public.coupons
  for update to authenticated
  using (app.is_city_admin(city_id) or app.is_restaurant_manager(restaurant_id))
  with check (app.is_city_admin(city_id) or app.is_restaurant_manager(restaurant_id));
create policy coupons_delete on public.coupons
  for delete to authenticated
  using (app.is_city_admin(city_id) or app.is_restaurant_manager(restaurant_id));

drop policy promotions_write on public.promotions;
create policy promotions_insert on public.promotions
  for insert to authenticated
  with check (
    app.is_restaurant_manager(restaurant_id)
    or app.is_city_admin(app.restaurant_city(restaurant_id))
  );
create policy promotions_update on public.promotions
  for update to authenticated
  using (
    app.is_restaurant_manager(restaurant_id)
    or app.is_city_admin(app.restaurant_city(restaurant_id))
  )
  with check (
    app.is_restaurant_manager(restaurant_id)
    or app.is_city_admin(app.restaurant_city(restaurant_id))
  );
create policy promotions_delete on public.promotions
  for delete to authenticated
  using (
    app.is_restaurant_manager(restaurant_id)
    or app.is_city_admin(app.restaurant_city(restaurant_id))
  );

drop policy restaurant_invites_all on public.restaurant_invites;
create policy restaurant_invites_insert on public.restaurant_invites
  for insert to authenticated
  with check (app.is_restaurant_manager(restaurant_id) or app.is_super_admin());
create policy restaurant_invites_update on public.restaurant_invites
  for update to authenticated
  using (app.is_restaurant_manager(restaurant_id) or app.is_super_admin())
  with check (app.is_restaurant_manager(restaurant_id) or app.is_super_admin());
create policy restaurant_invites_delete on public.restaurant_invites
  for delete to authenticated
  using (app.is_restaurant_manager(restaurant_id) or app.is_super_admin());
create policy restaurant_invites_select on public.restaurant_invites
  for select to authenticated
  using (app.is_restaurant_manager(restaurant_id) or app.is_super_admin_mfa());

drop policy user_platform_roles_write_super on public.user_platform_roles;
create policy user_platform_roles_insert_super on public.user_platform_roles
  for insert to authenticated with check (app.is_super_admin());
create policy user_platform_roles_update_super on public.user_platform_roles
  for update to authenticated using (app.is_super_admin()) with check (app.is_super_admin());
create policy user_platform_roles_delete_super on public.user_platform_roles
  for delete to authenticated using (app.is_super_admin());
