-- P2 · complete RLS policy set (section 10.2 matrix, section 10.3 pattern).
-- Permissive policies are OR-ed; any table without a policy stays closed.

-- ── Geography ───────────────────────────────────────────────────────────────
create policy cities_select on public.cities
  for select to anon, authenticated
  using (is_active or app.is_city_admin(id));

create policy cities_write_super on public.cities
  for all to authenticated
  using (app.is_super_admin())
  with check (app.is_super_admin());

create policy coverage_zones_select on public.coverage_zones
  for select to anon, authenticated
  using (is_active or app.is_city_admin(city_id));

create policy coverage_zones_write_admin on public.coverage_zones
  for all to authenticated
  using (app.is_city_admin(city_id))
  with check (app.is_city_admin(city_id));

-- ── Identity ────────────────────────────────────────────────────────────────
create policy profiles_select_self on public.profiles
  for select to authenticated
  using (id = auth.uid());

create policy profiles_select_admin on public.profiles
  for select to authenticated
  using (app.is_super_admin() or app.admin_can_see_profile(id));

create policy profiles_update_self on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy user_platform_roles_select on public.user_platform_roles
  for select to authenticated
  using (user_id = auth.uid() or app.is_super_admin());

create policy user_platform_roles_write_super on public.user_platform_roles
  for all to authenticated
  using (app.is_super_admin())
  with check (app.is_super_admin());

-- ── Restaurants ─────────────────────────────────────────────────────────────
create policy restaurants_select on public.restaurants
  for select to anon, authenticated
  using (
    (deleted_at is null and status = 'active')
    or app.is_restaurant_staff(id)
    or app.is_city_admin(city_id)
  );

create policy restaurants_insert_admin on public.restaurants
  for insert to authenticated
  with check (app.is_city_admin(city_id));

create policy restaurants_update_staff on public.restaurants
  for update to authenticated
  using (app.is_restaurant_manager(id) or app.is_city_admin(city_id))
  with check (app.is_restaurant_manager(id) or app.is_city_admin(city_id));

create policy restaurant_hours_select on public.restaurant_hours
  for select to anon, authenticated
  using (
    app.restaurant_is_public(restaurant_id)
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin(app.restaurant_city(restaurant_id))
  );

create policy restaurant_hours_write on public.restaurant_hours
  for all to authenticated
  using (app.is_restaurant_manager(restaurant_id))
  with check (app.is_restaurant_manager(restaurant_id));

create policy restaurant_delivery_zones_select on public.restaurant_delivery_zones
  for select to anon, authenticated
  using (
    app.restaurant_is_public(restaurant_id)
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin(app.restaurant_city(restaurant_id))
  );

create policy restaurant_delivery_zones_write on public.restaurant_delivery_zones
  for all to authenticated
  using (app.is_restaurant_manager(restaurant_id))
  with check (app.is_restaurant_manager(restaurant_id));

-- ── Team ────────────────────────────────────────────────────────────────────
create policy restaurant_members_select on public.restaurant_members
  for select to authenticated
  using (
    user_id = auth.uid()
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin(app.restaurant_city(restaurant_id))
  );

create policy restaurant_members_insert on public.restaurant_members
  for insert to authenticated
  with check (
    (app.is_restaurant_manager(restaurant_id) or app.is_super_admin())
    and (role <> 'owner' or app.is_restaurant_owner(restaurant_id) or app.is_super_admin())
  );

create policy restaurant_members_update on public.restaurant_members
  for update to authenticated
  using (app.is_restaurant_manager(restaurant_id) or app.is_super_admin())
  with check (
    (app.is_restaurant_manager(restaurant_id) or app.is_super_admin())
    and (role <> 'owner' or app.is_restaurant_owner(restaurant_id) or app.is_super_admin())
  );

create policy restaurant_members_delete on public.restaurant_members
  for delete to authenticated
  using (
    (app.is_restaurant_manager(restaurant_id) or app.is_super_admin())
    and (role <> 'owner' or app.is_restaurant_owner(restaurant_id) or app.is_super_admin())
  );

create policy restaurant_invites_all on public.restaurant_invites
  for all to authenticated
  using (app.is_restaurant_manager(restaurant_id) or app.is_super_admin())
  with check (app.is_restaurant_manager(restaurant_id) or app.is_super_admin());

-- ── Addresses ───────────────────────────────────────────────────────────────
create policy addresses_all_self on public.addresses
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ── Menu ────────────────────────────────────────────────────────────────────
create policy menu_categories_select on public.menu_categories
  for select to anon, authenticated
  using (
    (is_active and app.restaurant_is_public(restaurant_id))
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin(app.restaurant_city(restaurant_id))
  );

create policy menu_categories_write on public.menu_categories
  for all to authenticated
  using (app.is_restaurant_manager(restaurant_id))
  with check (app.is_restaurant_manager(restaurant_id));

create policy menu_items_select on public.menu_items
  for select to anon, authenticated
  using (
    (is_active and app.restaurant_is_public(restaurant_id))
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin(app.restaurant_city(restaurant_id))
  );

create policy menu_items_write on public.menu_items
  for all to authenticated
  using (app.is_restaurant_manager(restaurant_id))
  with check (app.is_restaurant_manager(restaurant_id));

create policy option_groups_select on public.option_groups
  for select to anon, authenticated
  using (
    app.option_group_is_public(id)
    or app.is_restaurant_staff(app.option_group_restaurant(id))
    or app.is_city_admin(app.restaurant_city(app.option_group_restaurant(id)))
  );

create policy option_groups_write on public.option_groups
  for all to authenticated
  using (app.is_restaurant_manager(app.option_group_restaurant(id)))
  with check (app.is_restaurant_manager(app.option_group_restaurant(id)));

create policy option_choices_select on public.option_choices
  for select to anon, authenticated
  using (
    app.option_choice_is_public(id)
    or app.is_restaurant_staff(app.option_choice_restaurant(id))
    or app.is_city_admin(app.restaurant_city(app.option_choice_restaurant(id)))
  );

create policy option_choices_write on public.option_choices
  for all to authenticated
  using (app.is_restaurant_manager(app.option_choice_restaurant(id)))
  with check (app.is_restaurant_manager(app.option_choice_restaurant(id)));

-- ── Promotions ──────────────────────────────────────────────────────────────
create policy coupons_select on public.coupons
  for select to authenticated
  using (app.is_city_admin(city_id) or app.is_restaurant_manager(restaurant_id));

create policy coupons_write on public.coupons
  for all to authenticated
  using (app.is_city_admin(city_id) or app.is_restaurant_manager(restaurant_id))
  with check (app.is_city_admin(city_id) or app.is_restaurant_manager(restaurant_id));

create policy promotions_select on public.promotions
  for select to anon, authenticated
  using (
    (is_active and app.restaurant_is_public(restaurant_id))
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin(app.restaurant_city(restaurant_id))
  );

create policy promotions_write on public.promotions
  for all to authenticated
  using (app.is_restaurant_manager(restaurant_id) or app.is_city_admin(app.restaurant_city(restaurant_id)))
  with check (app.is_restaurant_manager(restaurant_id) or app.is_city_admin(app.restaurant_city(restaurant_id)));

-- ── Orders (read-only for clients; writes happen through RPC in P5) ─────────
create policy orders_select on public.orders
  for select to authenticated
  using (
    customer_id = auth.uid()
    or app.is_restaurant_staff(restaurant_id)
    or app.is_city_admin(city_id)
  );

create policy order_items_select on public.order_items
  for select to authenticated
  using (app.can_read_order(order_id));

create policy order_item_options_select on public.order_item_options
  for select to authenticated
  using (app.can_read_order_item(order_item_id));

create policy order_status_history_select on public.order_status_history
  for select to authenticated
  using (app.can_read_order(order_id));

create policy coupon_redemptions_select on public.coupon_redemptions
  for select to authenticated
  using (user_id = auth.uid() or app.can_read_order(order_id));

-- ── Engagement ──────────────────────────────────────────────────────────────
create policy favorites_all_self on public.favorites
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy device_tokens_all_self on public.device_tokens
  for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy notifications_select_self on public.notifications
  for select to authenticated
  using (user_id = auth.uid());

create policy notifications_update_self on public.notifications
  for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- ── Platform ────────────────────────────────────────────────────────────────
create policy audit_log_select_admin on public.audit_log
  for select to authenticated
  using (app.is_city_admin(city_id) or app.is_super_admin());

create policy settings_select on public.settings
  for select to authenticated
  using (city_id is null or app.is_city_admin(city_id));

create policy settings_insert on public.settings
  for insert to authenticated
  with check (app.is_super_admin() or (city_id is not null and app.is_city_admin(city_id)));

create policy settings_update on public.settings
  for update to authenticated
  using (app.is_super_admin() or (city_id is not null and app.is_city_admin(city_id)))
  with check (app.is_super_admin() or (city_id is not null and app.is_city_admin(city_id)));

-- ── Privacy (D-08) ──────────────────────────────────────────────────────────
create policy order_location_shares_select on public.order_location_shares
  for select to authenticated
  using (
    customer_id = auth.uid()
    or (
      revoked_at is null
      and expires_at > now()
      and app.order_is_active(order_id)
      and app.is_restaurant_staff(restaurant_id)
    )
  );

create policy order_location_shares_insert_self on public.order_location_shares
  for insert to authenticated
  with check (customer_id = auth.uid());

create policy order_location_shares_update_self on public.order_location_shares
  for update to authenticated
  using (customer_id = auth.uid())
  with check (customer_id = auth.uid());

create policy driver_location_shares_select on public.driver_location_shares
  for select to authenticated
  using (
    revoked_at is null
    and expires_at > now()
    and (app.is_restaurant_staff(restaurant_id) or app.is_driver_member(driver_member_id))
  );

create policy driver_location_shares_insert on public.driver_location_shares
  for insert to authenticated
  with check (app.is_restaurant_manager(restaurant_id));

create policy driver_location_shares_update on public.driver_location_shares
  for update to authenticated
  using (app.is_restaurant_manager(restaurant_id))
  with check (app.is_restaurant_manager(restaurant_id));

create policy consent_log_select_self on public.consent_log
  for select to authenticated
  using (user_id = auth.uid());

create policy consent_log_insert_self on public.consent_log
  for insert to authenticated
  with check (user_id = auth.uid());
