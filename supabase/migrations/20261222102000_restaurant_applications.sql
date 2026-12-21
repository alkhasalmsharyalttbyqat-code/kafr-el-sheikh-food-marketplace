-- P3 · self-service restaurant applications reviewed by city administration.
-- A restaurant only exists (and only gets an owner) after approval.

create or replace function app.slugify(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    nullif(left(trim(both '-' from regexp_replace(lower(coalesce(p_value, '')), '[^a-z0-9]+', '-', 'g')), 60), ''),
    'restaurant'
  );
$$;

create or replace function app.unique_restaurant_slug(p_name text)
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_base text := app.slugify(p_name);
  v_slug text := v_base;
  v_i integer := 0;
begin
  while exists (select 1 from public.restaurants r where r.slug = v_slug) loop
    v_i := v_i + 1;
    v_slug := v_base || '-' || v_i::text;
  end loop;
  return v_slug;
end;
$$;

create table public.restaurant_applications (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.profiles (id) on delete cascade,
  city_id uuid not null references public.cities (id) on delete restrict,
  restaurant_name_ar text not null
    check (length(btrim(restaurant_name_ar)) between 2 and 120),
  description_ar text check (description_ar is null or length(description_ar) <= 1000),
  phone text not null check (phone ~ '^\+?[0-9]{8,15}$'),
  address_text text not null check (length(btrim(address_text)) between 5 and 400),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'withdrawn')),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  decision_note text check (decision_note is null or length(decision_note) <= 500),
  restaurant_id uuid references public.restaurants (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint restaurant_applications_decided_when_closed
    check (status = 'pending' or decided_at is not null),
  constraint restaurant_applications_approved_has_restaurant
    check (status <> 'approved' or restaurant_id is not null)
);

create unique index restaurant_applications_one_pending_per_user
  on public.restaurant_applications (applicant_id)
  where status = 'pending';

create index restaurant_applications_city_status_idx
  on public.restaurant_applications (city_id, status, created_at desc);

create trigger restaurant_applications_set_updated_at
  before update on public.restaurant_applications
  for each row execute function public.tg_set_updated_at();

alter table public.restaurant_applications enable row level security;

revoke all on public.restaurant_applications from anon;
grant select, insert, update on public.restaurant_applications to authenticated;

create policy restaurant_applications_select on public.restaurant_applications
  for select to authenticated
  using (applicant_id = app.uid() or app.is_city_admin(city_id));

create policy restaurant_applications_insert on public.restaurant_applications
  for insert to authenticated
  with check (applicant_id = app.uid() and status = 'pending');

create policy restaurant_applications_update on public.restaurant_applications
  for update to authenticated
  using (applicant_id = app.uid() or app.is_city_admin(city_id))
  with check (applicant_id = app.uid() or app.is_city_admin(city_id));

create or replace function public.tg_restaurant_applications_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.applicant_id <> old.applicant_id or new.city_id <> old.city_id then
    raise exception 'restaurant_applications: ownership is immutable' using errcode = '42501';
  end if;

  if old.status <> 'pending' then
    raise exception 'restaurant_applications: a decided application is immutable' using errcode = '42501';
  end if;

  if not app.is_city_admin(old.city_id) then
    if new.status <> 'withdrawn'
       or new.restaurant_id is not null
       or new.decided_by is not null
       or new.decision_note is not null then
      raise exception 'restaurant_applications: applicants may only withdraw' using errcode = '42501';
    end if;
  end if;

  return new;
end;
$$;

create trigger restaurant_applications_guard
  before update on public.restaurant_applications
  for each row execute function public.tg_restaurant_applications_guard();

create trigger restaurant_applications_audit
  after insert or update or delete on public.restaurant_applications
  for each row execute function app.audit_row();

create or replace function public.submit_restaurant_application(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app.uid();
  v_city uuid := app.try_uuid(p_payload ->> 'city_id');
  v_name text := btrim(coalesce(p_payload ->> 'restaurant_name_ar', ''));
  v_desc text := nullif(btrim(coalesce(p_payload ->> 'description_ar', '')), '');
  v_phone text := btrim(coalesce(p_payload ->> 'phone', ''));
  v_address text := btrim(coalesce(p_payload ->> 'address_text', ''));
  v_id uuid;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if v_city is null
     or not exists (select 1 from public.cities c where c.id = v_city and c.is_active) then
    raise exception 'INVALID_CITY' using errcode = '22023';
  end if;

  if length(v_name) < 2 or length(v_name) > 120 then
    raise exception 'INVALID_RESTAURANT_NAME' using errcode = '22023';
  end if;

  if v_phone !~ '^\+?[0-9]{8,15}$' then
    raise exception 'INVALID_PHONE' using errcode = '22023';
  end if;

  if length(v_address) < 5 or length(v_address) > 400 then
    raise exception 'INVALID_ADDRESS' using errcode = '22023';
  end if;

  if v_desc is not null and length(v_desc) > 1000 then
    raise exception 'INVALID_DESCRIPTION' using errcode = '22023';
  end if;

  if exists (
    select 1 from public.restaurant_applications a
    where a.applicant_id = v_uid and a.status = 'pending'
  ) then
    raise exception 'APPLICATION_ALREADY_PENDING' using errcode = '23505';
  end if;

  insert into public.restaurant_applications (
    applicant_id, city_id, restaurant_name_ar, description_ar, phone, address_text
  ) values (
    v_uid, v_city, v_name, v_desc, v_phone, v_address
  ) returning id into v_id;

  return jsonb_build_object('ok', true, 'application_id', v_id, 'status', 'pending');
end;
$$;

create or replace function public.admin_review_restaurant_application(
  p_application uuid,
  p_approve boolean,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := app.uid();
  v_app public.restaurant_applications;
  v_restaurant_id uuid;
  v_slug text;
begin
  if v_actor is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select * into v_app
  from public.restaurant_applications
  where id = p_application
  for update;

  if not found then
    raise exception 'APPLICATION_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not app.is_city_admin(v_app.city_id) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  if v_app.status <> 'pending' then
    raise exception 'APPLICATION_ALREADY_DECIDED' using errcode = '22023';
  end if;

  if p_note is not null and length(p_note) > 500 then
    raise exception 'INVALID_NOTE' using errcode = '22023';
  end if;

  if p_approve then
    v_slug := app.unique_restaurant_slug(v_app.restaurant_name_ar);

    insert into public.restaurants (
      city_id, name_ar, slug, description_ar, phone, address_text, status, is_accepting_orders
    ) values (
      v_app.city_id, v_app.restaurant_name_ar, v_slug, v_app.description_ar,
      v_app.phone, v_app.address_text, 'active', false
    ) returning id into v_restaurant_id;

    insert into public.restaurant_members (restaurant_id, user_id, role)
    values (v_restaurant_id, v_app.applicant_id, 'owner');
  end if;

  update public.restaurant_applications
     set status = case when p_approve then 'approved' else 'rejected' end,
         decided_by = v_actor,
         decided_at = now(),
         decision_note = p_note,
         restaurant_id = v_restaurant_id
   where id = p_application;

  return jsonb_build_object(
    'ok', true,
    'status', case when p_approve then 'approved' else 'rejected' end,
    'restaurant_id', v_restaurant_id
  );
end;
$$;

revoke all on function public.submit_restaurant_application(jsonb) from public, anon;
revoke all on function public.admin_review_restaurant_application(uuid, boolean, text) from public, anon;
grant execute on function public.submit_restaurant_application(jsonb) to authenticated;
grant execute on function public.admin_review_restaurant_application(uuid, boolean, text) to authenticated;
