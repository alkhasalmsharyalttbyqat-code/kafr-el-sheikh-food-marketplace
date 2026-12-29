begin;
select plan(32);

select has_table('public', t, format('table public.%s exists', t))
from unnest(array[
  'governorates', 'cities', 'coverage_zones', 'profiles', 'user_platform_roles', 'restaurants',
  'restaurant_hours', 'restaurant_delivery_zones', 'restaurant_members',
  'restaurant_invites', 'addresses', 'menu_categories', 'menu_items',
  'option_groups', 'option_choices', 'coupons', 'promotions', 'orders',
  'order_items', 'order_item_options', 'order_status_history',
  'coupon_redemptions', 'favorites', 'device_tokens', 'notifications',
  'outbox_events', 'audit_log', 'settings', 'order_location_shares',
  'driver_location_shares', 'consent_log', 'usage_snapshots'
]) as t;

select * from finish();
rollback;
