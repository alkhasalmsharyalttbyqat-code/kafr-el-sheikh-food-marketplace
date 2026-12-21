-- P1 · outbox, audit trail and per-city settings (feature flags).

create table public.outbox_events (
  id uuid primary key default gen_random_uuid(),
  type text not null check (length(type) between 3 and 80),
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'done', 'failed')),
  attempts smallint not null default 0 check (attempts >= 0),
  available_at timestamptz not null default now(),
  processed_at timestamptz,
  last_error text check (last_error is null or length(last_error) <= 1000),
  created_at timestamptz not null default now()
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null check (length(action) between 3 and 80),
  entity_type text not null check (length(entity_type) between 2 and 60),
  entity_id uuid,
  city_id uuid references public.cities (id) on delete set null,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);

create table public.settings (
  id uuid primary key default gen_random_uuid(),
  key text not null check (key ~ '^[a-z0-9_.]{3,80}$'),
  city_id uuid references public.cities (id) on delete cascade,
  value jsonb not null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- A null city_id means "platform default"; NULLS NOT DISTINCT keeps it unique.
  constraint settings_key_city_unique unique nulls not distinct (key, city_id)
);

comment on table public.settings is 'Feature flags and operational limits, overridable per city.';
