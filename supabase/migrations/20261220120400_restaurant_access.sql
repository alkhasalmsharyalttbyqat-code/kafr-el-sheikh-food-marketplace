-- P1 · who may operate a restaurant (members) and how they are invited.

create table public.restaurant_members (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'manager', 'staff')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint restaurant_members_unique_user unique (restaurant_id, user_id)
);

create table public.restaurant_invites (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants (id) on delete cascade,
  email text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role text not null check (role in ('manager', 'staff')),
  token_hash text not null unique check (length(token_hash) between 32 and 128),
  expires_at timestamptz not null,
  accepted_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint restaurant_invites_expiry_after_creation check (expires_at > created_at)
);

comment on column public.restaurant_invites.token_hash is 'SHA-256 of the invite token. The raw token is never stored.';
