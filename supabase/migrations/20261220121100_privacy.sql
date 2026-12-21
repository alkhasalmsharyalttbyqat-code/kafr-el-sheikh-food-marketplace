-- P1 · privacy-by-design tables (section 8.7): expiring location sharing + consent proof.

create table public.order_location_shares (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  customer_id uuid not null references public.profiles (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  consented_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  shared_lat numeric(9, 6) check (shared_lat is null or shared_lat between -90 and 90),
  shared_lng numeric(9, 6) check (shared_lng is null or shared_lng between -180 and 180),
  created_at timestamptz not null default now(),
  constraint order_location_shares_expiry_after_consent check (expires_at > consented_at)
);

create table public.driver_location_shares (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  driver_member_id uuid not null references public.restaurant_members (id) on delete cascade,
  consented_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint driver_location_shares_expiry_after_consent check (expires_at > consented_at)
);

create table public.consent_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  scope text not null check (scope in ('order_location', 'driver_location', 'marketing')),
  order_id uuid references public.orders (id) on delete set null,
  granted_at timestamptz not null default now(),
  revoked_at timestamptz,
  ip_hash text check (ip_hash is null or length(ip_hash) = 64),
  created_at timestamptz not null default now(),
  constraint consent_log_revocation_after_grant check (revoked_at is null or revoked_at >= granted_at)
);

comment on table public.consent_log is 'Append-only proof of consent and revocation. IP is stored only as a SHA-256 hash.';

create table public.usage_snapshots (
  id uuid primary key default gen_random_uuid(),
  captured_on date not null default current_date,
  metric text not null check (length(metric) between 3 and 60),
  value numeric not null check (value >= 0),
  threshold_pct smallint check (threshold_pct is null or threshold_pct between 0 and 100),
  created_at timestamptz not null default now(),
  constraint usage_snapshots_unique_metric_per_day unique (captured_on, metric)
);
