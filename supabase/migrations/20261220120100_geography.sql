-- P1 · cities and coverage zones. City scoping starts on day one (ADR 0007).

create table public.cities (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9-]{2,32}$'),
  name_ar text not null check (length(btrim(name_ar)) between 2 and 120),
  is_active boolean not null default true,
  timezone text not null default 'Africa/Cairo',
  currency text not null default 'EGP' check (currency ~ '^[A-Z]{3}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.cities is 'Launch city registry. Kafr El-Sheikh is the only active city at launch.';

create table public.coverage_zones (
  id uuid primary key default gen_random_uuid(),
  city_id uuid not null references public.cities (id) on delete restrict,
  name_ar text not null check (length(btrim(name_ar)) between 2 and 120),
  is_active boolean not null default true,
  delivery_fee_piastres bigint not null default 0 check (delivery_fee_piastres >= 0),
  min_order_piastres bigint not null default 0 check (min_order_piastres >= 0),
  eta_min_minutes smallint not null default 15 check (eta_min_minutes >= 0),
  eta_max_minutes smallint not null default 60 check (eta_max_minutes >= 0),
  boundary extensions.geography (polygon, 4326),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coverage_zones_eta_order check (eta_max_minutes >= eta_min_minutes),
  constraint coverage_zones_city_name_unique unique (city_id, name_ar)
);
