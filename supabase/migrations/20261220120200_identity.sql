-- P1 · profiles and platform roles. Roles live in the database, not in the JWT (ADR 0015).

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or length(btrim(full_name)) between 2 and 120),
  phone text check (phone is null or phone ~ '^\+?[0-9]{8,15}$'),
  email text check (email is null or email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  preferred_city_id uuid references public.cities (id) on delete set null,
  is_blocked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on column public.profiles.phone is 'Unverified in v1: email is the only verified identity channel (section 9.1).';

create table public.user_platform_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('customer', 'admin', 'super_admin')),
  city_id uuid references public.cities (id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint user_platform_roles_global_super_admin
    check (role <> 'super_admin' or city_id is null),
  constraint user_platform_roles_unique
    unique nulls not distinct (user_id, role, city_id)
);
