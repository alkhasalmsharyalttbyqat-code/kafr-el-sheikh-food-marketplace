-- P2 · least-privilege GRANT/REVOKE matrix (section 8.4 + section 10.2).
-- Supabase grants ALL on public tables by default; this migration removes that
-- and re-grants only what the matrix allows. RLS then filters rows.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from anon;

-- Anonymous visitors may read the public catalog only.
grant select on
  public.cities,
  public.coverage_zones,
  public.restaurants,
  public.restaurant_hours,
  public.restaurant_delivery_zones,
  public.menu_categories,
  public.menu_items,
  public.option_groups,
  public.option_choices,
  public.promotions
to anon;

-- Signed-in users keep read access to the catalog and gain their own scope.
grant select on
  public.cities,
  public.coverage_zones,
  public.restaurants,
  public.restaurant_hours,
  public.restaurant_delivery_zones,
  public.menu_categories,
  public.menu_items,
  public.option_groups,
  public.option_choices,
  public.promotions,
  public.profiles,
  public.user_platform_roles,
  public.restaurant_members,
  public.restaurant_invites,
  public.addresses,
  public.orders,
  public.order_items,
  public.order_item_options,
  public.order_status_history,
  public.coupons,
  public.coupon_redemptions,
  public.favorites,
  public.device_tokens,
  public.notifications,
  public.audit_log,
  public.settings,
  public.order_location_shares,
  public.driver_location_shares,
  public.consent_log
to authenticated;

-- Customer-owned writes.
grant insert, update, delete on public.addresses to authenticated;
grant insert, delete on public.favorites to authenticated;
grant insert, update, delete on public.device_tokens to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant insert on public.consent_log to authenticated;
grant insert on public.order_location_shares to authenticated;
grant update (revoked_at, shared_lat, shared_lng) on public.order_location_shares to authenticated;
grant update (full_name, phone, preferred_city_id) on public.profiles to authenticated;

-- Restaurant operations (row scope enforced by RLS + guard triggers).
grant insert, update, delete on
  public.menu_categories,
  public.menu_items,
  public.option_groups,
  public.option_choices,
  public.restaurant_hours,
  public.restaurant_delivery_zones,
  public.restaurant_members,
  public.restaurant_invites
to authenticated;

grant insert on public.restaurants to authenticated;
grant update (
  name_ar, description_ar, logo_url, cover_url, phone, is_accepting_orders,
  min_order_piastres, avg_prep_minutes, address_text, location, status
) on public.restaurants to authenticated;

grant insert, update, delete on public.coupons, public.promotions to authenticated;
grant insert on public.driver_location_shares to authenticated;
grant update (revoked_at) on public.driver_location_shares to authenticated;

-- Administrative scope (city admins and super admins only, enforced by RLS).
grant insert, update, delete on public.coverage_zones to authenticated;
grant insert, update, delete on public.user_platform_roles to authenticated;
grant insert, update on public.settings to authenticated;

-- Financial and audit tables are read-only for every client role (S2).
revoke insert, update, delete on
  public.orders,
  public.order_items,
  public.order_item_options,
  public.order_status_history,
  public.coupon_redemptions,
  public.audit_log
from anon, authenticated;

grant select on public.orders, public.order_items to authenticated;

-- Operational tables stay server-only.
revoke all on public.outbox_events, public.usage_snapshots from anon, authenticated;
