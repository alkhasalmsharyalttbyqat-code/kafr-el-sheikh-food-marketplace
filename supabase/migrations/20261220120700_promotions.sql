-- P1 · coupons (real discounts) and promotions (display only, never pricing).

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities (id) on delete restrict,
  restaurant_id uuid references public.restaurants (id) on delete cascade,
  code text not null check (code ~ '^[A-Z0-9_-]{3,24}$'),
  type text not null check (type in ('percent', 'fixed')),
  value bigint not null check (value > 0),
  min_order_piastres bigint not null default 0 check (min_order_piastres >= 0),
  max_discount_piastres bigint check (max_discount_piastres is null or max_discount_piastres > 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  usage_limit_total integer check (usage_limit_total is null or usage_limit_total > 0),
  usage_limit_per_user integer check (usage_limit_per_user is null or usage_limit_per_user > 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coupons_code_unique_per_city unique (city_id, code),
  constraint coupons_window_order check (ends_at is null or ends_at > starts_at),
  constraint coupons_percent_range check (type <> 'percent' or value between 1 and 100)
);

comment on table public.coupons is 'The only path to a real discount. Applied by server-side pricing only (ADR 0014).';

create table public.promotions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  title_ar text not null check (length(btrim(title_ar)) between 2 and 120),
  description_ar text check (description_ar is null or length(description_ar) <= 600),
  discount_type text not null check (discount_type in ('percent', 'fixed')),
  value bigint not null check (value > 0),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_active boolean not null default true,
  banner_url text check (banner_url is null or banner_url ~ '^https://'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint promotions_window_order check (ends_at is null or ends_at > starts_at),
  constraint promotions_percent_range check (discount_type <> 'percent' or value between 1 and 100)
);

comment on table public.promotions is 'Marketing display only: never changes a price automatically (section 8.2).';
