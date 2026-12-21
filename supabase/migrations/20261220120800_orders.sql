-- P1 · orders and their immutable financial snapshot.

create sequence if not exists public.order_number_seq as bigint start 1000;

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique
    default ('KFS-' || lpad(nextval('public.order_number_seq')::text, 6, '0')),
  city_id uuid not null references public.cities (id) on delete restrict,
  restaurant_id uuid not null references public.restaurants (id) on delete restrict,
  customer_id uuid not null references public.profiles (id) on delete restrict,
  zone_id uuid not null references public.coverage_zones (id) on delete restrict,
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'preparing', 'out_for_delivery',
                      'delivered', 'cancelled', 'rejected')),
  fulfillment_type text not null default 'delivery'
    check (fulfillment_type in ('delivery', 'pickup')),
  payment_method text not null default 'cash' check (payment_method in ('cash')),
  subtotal_piastres bigint not null check (subtotal_piastres >= 0),
  delivery_fee_piastres bigint not null default 0 check (delivery_fee_piastres >= 0),
  discount_piastres bigint not null default 0 check (discount_piastres >= 0),
  total_piastres bigint not null check (total_piastres >= 0),
  coupon_id uuid references public.coupons (id) on delete restrict,
  address_snapshot jsonb not null,
  customer_note text check (customer_note is null or length(customer_note) <= 500),
  idempotency_key text check (idempotency_key is null or length(idempotency_key) between 8 and 128),
  placed_at timestamptz not null default now(),
  confirmed_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  cancellation_reason text check (cancellation_reason is null or length(cancellation_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint orders_total_matches_parts
    check (total_piastres = subtotal_piastres + delivery_fee_piastres - discount_piastres),
  constraint orders_discount_within_subtotal
    check (discount_piastres <= subtotal_piastres),
  constraint orders_pickup_has_no_delivery_fee
    check (fulfillment_type <> 'pickup' or delivery_fee_piastres = 0),
  constraint orders_coupon_requires_discount
    check (coupon_id is null or discount_piastres > 0)
);

comment on table public.orders is 'Money columns are immutable after insert; corrections go through cancel + re-place (section 8.6).';

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  menu_item_id uuid references public.menu_items (id) on delete set null,
  name_snapshot text not null check (length(btrim(name_snapshot)) between 1 and 160),
  unit_price_piastres bigint not null check (unit_price_piastres >= 0),
  quantity smallint not null check (quantity between 1 and 99),
  options_delta_piastres bigint not null default 0 check (options_delta_piastres >= 0),
  line_total_piastres bigint not null check (line_total_piastres >= 0),
  created_at timestamptz not null default now(),
  constraint order_items_line_total_matches
    check (line_total_piastres = unit_price_piastres * quantity + options_delta_piastres)
);

create table public.order_item_options (
  id uuid primary key default gen_random_uuid(),
  order_item_id uuid not null references public.order_items (id) on delete restrict,
  option_choice_id uuid references public.option_choices (id) on delete set null,
  name_snapshot text not null check (length(btrim(name_snapshot)) between 1 and 160),
  price_delta_piastres bigint not null default 0 check (price_delta_piastres >= 0),
  created_at timestamptz not null default now()
);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  from_status text
    check (from_status is null or from_status in ('pending', 'confirmed', 'preparing',
           'out_for_delivery', 'delivered', 'cancelled', 'rejected')),
  to_status text not null
    check (to_status in ('pending', 'confirmed', 'preparing',
           'out_for_delivery', 'delivered', 'cancelled', 'rejected')),
  changed_by uuid references public.profiles (id) on delete set null,
  note text check (note is null or length(note) <= 300),
  created_at timestamptz not null default now(),
  constraint order_status_history_actually_changed check (from_status is distinct from to_status)
);

comment on table public.order_status_history is 'Append-only audit of every status transition.';
