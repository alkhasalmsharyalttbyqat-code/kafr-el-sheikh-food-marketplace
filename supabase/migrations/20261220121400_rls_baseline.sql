-- P1 · deny-by-default RLS baseline.
-- P2 adds the per-table policies and GRANT/REVOKE matrix. Until then every
-- table is closed to anon/authenticated, so an accidental deploy cannot leak data.

alter table public.cities enable row level security;
alter table public.coverage_zones enable row level security;
alter table public.profiles enable row level security;
alter table public.user_platform_roles enable row level security;
alter table public.restaurants enable row level security;
alter table public.restaurant_hours enable row level security;
alter table public.restaurant_delivery_zones enable row level security;
alter table public.restaurant_members enable row level security;
alter table public.restaurant_invites enable row level security;
alter table public.addresses enable row level security;
alter table public.menu_categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.option_groups enable row level security;
alter table public.option_choices enable row level security;
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;
alter table public.promotions enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_item_options enable row level security;
alter table public.order_status_history enable row level security;
alter table public.favorites enable row level security;
alter table public.device_tokens enable row level security;
alter table public.notifications enable row level security;
alter table public.outbox_events enable row level security;
alter table public.audit_log enable row level security;
alter table public.settings enable row level security;
alter table public.order_location_shares enable row level security;
alter table public.driver_location_shares enable row level security;
alter table public.consent_log enable row level security;
alter table public.usage_snapshots enable row level security;
