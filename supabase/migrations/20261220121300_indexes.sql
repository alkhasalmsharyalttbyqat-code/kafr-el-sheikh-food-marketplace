-- P1 · indexes required by the browse, order and admin read paths (section 8.3).

create index coverage_zones_city_active_idx on public.coverage_zones (city_id) where is_active;
create index addresses_user_idx on public.addresses (user_id);
create unique index addresses_one_default_per_user_idx on public.addresses (user_id) where is_default;
create index restaurants_city_status_idx on public.restaurants (city_id, status);
create index restaurants_city_accepting_idx on public.restaurants (city_id, is_accepting_orders)
  where deleted_at is null;
create index restaurants_location_gist_idx on public.restaurants using gist (location);
create index restaurant_members_user_active_idx on public.restaurant_members (user_id) where is_active;
create unique index restaurant_members_single_owner_idx on public.restaurant_members (restaurant_id)
  where role = 'owner';
create index restaurant_invites_restaurant_idx on public.restaurant_invites (restaurant_id);
create index restaurant_delivery_zones_zone_idx on public.restaurant_delivery_zones (zone_id);
create index menu_categories_restaurant_idx on public.menu_categories (restaurant_id, sort_order);
create index menu_items_browse_idx on public.menu_items (restaurant_id, is_available, sort_order);
create index menu_items_name_trgm_idx on public.menu_items using gin (name_ar extensions.gin_trgm_ops);
create index option_groups_item_idx on public.option_groups (menu_item_id, sort_order);
create index option_choices_group_idx on public.option_choices (group_id, sort_order);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_restaurant_status_idx on public.orders (restaurant_id, status, created_at desc);
create index orders_city_created_idx on public.orders (city_id, created_at desc);
create unique index orders_idempotency_idx on public.orders (customer_id, idempotency_key)
  where idempotency_key is not null;
create index order_items_order_idx on public.order_items (order_id);
create index order_item_options_item_idx on public.order_item_options (order_item_id);
create index order_status_history_order_idx on public.order_status_history (order_id, created_at desc);
create index coupon_redemptions_coupon_user_idx on public.coupon_redemptions (coupon_id, user_id);
create index coupons_city_active_idx on public.coupons (city_id, is_active);
create index favorites_restaurant_idx on public.favorites (restaurant_id);
create index device_tokens_user_idx on public.device_tokens (user_id);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
create index outbox_events_pending_idx on public.outbox_events (status, available_at)
  where status = 'pending';
create index audit_log_entity_idx on public.audit_log (entity_type, entity_id, created_at desc);
create index order_location_shares_expiry_idx on public.order_location_shares (expires_at)
  where revoked_at is null;
create index consent_log_user_idx on public.consent_log (user_id, granted_at desc);
