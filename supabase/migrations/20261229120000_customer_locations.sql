-- P8.1A · the customer's location: governorate → city → coverage zone.
--
-- Until now a city was the top of the geography and the app resolved one city
-- from its build-time code. Launch needs the governorate level above it, and
-- expansion must stay data entry (ADR-0007): a new governorate is one row, a
-- new city is one row plus its zones.
--
-- Read path: public.list_public_locations(), a single SECURITY DEFINER call
-- that returns only active governorates, active cities and active zones. The
-- phone never queries these tables and never decides on its own which zone is
-- served; list_city_restaurants still re-checks the zone (active + same city)
-- before returning a single restaurant.

-- ── 1. Governorates ─────────────────────────────────────────────────────────
create table public.governorates (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z0-9-]{2,32}$'),
  name_ar text not null check (length(btrim(name_ar)) between 2 and 120),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.governorates is
  'Top of the customer geography. Kafr El-Sheikh is the only governorate at launch; adding another is a data migration, not a redesign.';

create trigger governorates_set_updated_at before update on public.governorates
  for each row execute function public.tg_set_updated_at();

create trigger governorates_audit after insert or update or delete on public.governorates
  for each row execute function app.audit_row();

alter table public.governorates enable row level security;

-- Admins read every governorate; nobody else reads the table directly. The
-- customer app goes through list_public_locations (ADR-0013: RLS authorizes,
-- the RPC shapes).
create policy governorates_select ON public.governorates
  for select to authenticated
  using (is_active or app.is_super_admin());

revoke all on public.governorates from public, anon, authenticated;
grant select on public.governorates to authenticated;

-- ── 2. Cities join a governorate ────────────────────────────────────────────
-- Nullable on purpose: existing rows and test fixtures stay valid, and a city
-- without a governorate is simply not offered to customers until an operator
-- assigns one. Public listing never guesses a parent.
alter table public.cities
  add column governorate_id uuid references public.governorates (id) on delete restrict;

create index cities_governorate_idx on public.cities (governorate_id) where is_active;

comment on column public.cities.governorate_id is
  'Customer-facing governorate. NULL means the city is not published to the app yet.';

-- Launch reference data, not test data: the one governorate the business opens
-- in, linked to the one city the seed installs (ADR-0007). Cities outside this
-- code keep governorate_id = NULL and must be assigned explicitly.
insert into public.governorates (code, name_ar)
values ('kafr-el-sheikh', 'كفر الشيخ')
on conflict (code) do nothing;

update public.cities
set governorate_id = (
  select g.id from public.governorates g where g.code = 'kafr-el-sheikh'
)
where governorate_id is null
  and code = 'kafr-el-sheikh';

-- ── 3. The public location directory ────────────────────────────────────────
-- One row per active zone; the phone groups the rows into
-- governorate → city → zones. A city with no active zone returns no rows: it
-- cannot serve anyone yet, so it must not appear as a choice.
create or replace function public.list_public_locations()
returns table (
  governorate_id uuid,
  governorate_code text,
  governorate_name_ar text,
  city_id uuid,
  city_code text,
  city_name_ar text,
  city_timezone text,
  city_currency text,
  zone_id uuid,
  zone_name_ar text,
  delivery_fee_piastres bigint,
  min_order_piastres bigint,
  eta_min_minutes smallint,
  eta_max_minutes smallint
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    g.id,
    g.code,
    g.name_ar,
    c.id,
    c.code,
    c.name_ar,
    c.timezone,
    c.currency,
    z.id,
    z.name_ar,
    z.delivery_fee_piastres,
    z.min_order_piastres,
    z.eta_min_minutes,
    z.eta_max_minutes
  from public.coverage_zones z
  join public.cities c on c.id = z.city_id
  join public.governorates g on g.id = c.governorate_id
  where z.is_active
    and c.is_active
    and g.is_active
  order by g.name_ar, c.name_ar, z.name_ar, z.id;
$$;

comment on function public.list_public_locations() is
  'P8.1A location picker: active governorates, their active cities and the active coverage zones of each city. Read-only and public.';

revoke all on function public.list_public_locations() from public;
grant execute on function public.list_public_locations() to anon, authenticated;
