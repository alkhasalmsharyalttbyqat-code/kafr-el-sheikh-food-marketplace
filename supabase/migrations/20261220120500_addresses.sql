-- P1 · customer addresses. Deliberately stores no coordinates (section 8.7).

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  city_id uuid not null references public.cities (id) on delete restrict,
  zone_id uuid not null references public.coverage_zones (id) on delete restrict,
  label text not null check (length(btrim(label)) between 1 and 40),
  address_text text not null check (length(btrim(address_text)) between 5 and 400),
  details text check (details is null or length(details) <= 400),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.addresses is 'Text-only addresses. Exact coordinates live only in order_location_shares with an expiry.';
