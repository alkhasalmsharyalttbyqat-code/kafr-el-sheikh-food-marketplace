-- P1 · restaurants and their opening hours / delivery coverage.

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities (id) on delete restrict,
  name_ar text not null check (length(btrim(name_ar)) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  description_ar text check (description_ar is null or length(description_ar) <= 1000),
  logo_url text check (logo_url is null or logo_url ~ '^https://'),
  cover_url text check (cover_url is null or cover_url ~ '^https://'),
  phone text check (phone is null or phone ~ '^\+?[0-9]{8,15}$'),
  status text not null default 'draft'
    check (status in ('draft', 'pending', 'active', 'suspended', 'archived')),
  is_accepting_orders boolean not null default false,
  min_order_piastres bigint not null default 0 check (min_order_piastres >= 0),
  avg_prep_minutes smallint not null default 20 check (avg_prep_minutes between 0 and 240),
  address_text text check (address_text is null or length(btrim(address_text)) between 5 and 400),
  location extensions.geography (point, 4326),
  rating_avg numeric(3, 2) not null default 0 check (rating_avg between 0 and 5),
  rating_count integer not null default 0 check (rating_count >= 0),
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint restaurants_accepting_requires_active
    check (not is_accepting_orders or status = 'active')
);

comment on column public.restaurants.is_accepting_orders is 'Restaurant-controlled pause switch; the admin panel can force it off.';

create table public.restaurant_hours (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  day_of_week smallint not null check (day_of_week between 0 and 6),
  open_time time,
  close_time time,
  is_closed boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint restaurant_hours_unique_day unique (restaurant_id, day_of_week),
  constraint restaurant_hours_times_required
    check (is_closed or (open_time is not null and close_time is not null)),
  constraint restaurant_hours_times_distinct
    check (is_closed or open_time <> close_time)
);

comment on column public.restaurant_hours.day_of_week is '0 = Sunday … 6 = Saturday (Postgres extract(dow)).';

create table public.restaurant_delivery_zones (
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  zone_id uuid not null references public.coverage_zones (id) on delete restrict,
  delivery_fee_piastres bigint not null default 0 check (delivery_fee_piastres >= 0),
  min_order_piastres bigint not null default 0 check (min_order_piastres >= 0),
  eta_minutes smallint not null default 45 check (eta_minutes between 1 and 240),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (restaurant_id, zone_id)
);
