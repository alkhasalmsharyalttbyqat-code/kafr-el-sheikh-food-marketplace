-- P8 · the customer home feed: a keyset-paged city restaurant list plus the
-- "open now" computation that section 5.1 (C2) needs. Everything here is read
-- only; ordering still goes through place_order.

-- ── 1. Open now, from the schedule and the city's own clock ──────────────────
-- The caller passes the instant so tests (and future features such as scheduled
-- orders) never depend on the wall clock of the machine running the query.
-- Returns NULL when the restaurant has no schedule at all: the caller decides
-- what "unknown" means, the database does not invent an answer.
--
-- A window whose close_time is not after open_time crosses midnight, e.g.
-- 18:00 → 02:00. The window therefore belongs to its opening day, which is why
-- after midnight we look at *yesterday's* row.
create or replace function app.restaurant_open_at(p_restaurant uuid, p_at timestamptz)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_timezone text;
  v_local timestamp;
  v_day smallint;
  v_time time;
  v_today public.restaurant_hours;
  v_yesterday public.restaurant_hours;
begin
  -- Draft, suspended and deleted restaurants have no public schedule.
  if not app.restaurant_is_public(p_restaurant) then
    return null;
  end if;

  select c.timezone
  into v_timezone
  from public.restaurants r
  join public.cities c on c.id = r.city_id
  where r.id = p_restaurant;

  if v_timezone is null then
    return null;
  end if;

  if not exists (
    select 1 from public.restaurant_hours h where h.restaurant_id = p_restaurant
  ) then
    return null;
  end if;

  v_local := p_at at time zone v_timezone;
  v_day := extract(dow from v_local)::smallint;
  v_time := v_local::time;

  select * into v_today
  from public.restaurant_hours h
  where h.restaurant_id = p_restaurant and h.day_of_week = v_day;

  if found and not v_today.is_closed
     and v_today.open_time is not null and v_today.close_time is not null then
    if v_today.open_time < v_today.close_time then
      if v_time >= v_today.open_time and v_time < v_today.close_time then
        return true;
      end if;
    elsif v_time >= v_today.open_time then
      -- Today's window runs past midnight; we are on its opening side.
      return true;
    end if;
  end if;

  select * into v_yesterday
  from public.restaurant_hours h
  where h.restaurant_id = p_restaurant and h.day_of_week = ((v_day + 6) % 7)::smallint;

  if found and not v_yesterday.is_closed
     and v_yesterday.open_time is not null and v_yesterday.close_time is not null
     and v_yesterday.open_time >= v_yesterday.close_time
     and v_time < v_yesterday.close_time then
    return true;
  end if;

  return false;
end;
$$;

-- Internal helper: the RPC below runs as the owner, so anonymous visitors never
-- call it directly. Signed-in clients may, which is what the cart preview and
-- the tests use.
revoke all on function app.restaurant_open_at(uuid, timestamptz) from public, anon;
grant execute on function app.restaurant_open_at(uuid, timestamptz) to authenticated;

-- The home list sorts by name and pages with a keyset cursor on (name_ar, id).
create index if not exists restaurants_city_name_idx
  on public.restaurants (city_id, name_ar, id);

-- ── 2. The list itself ───────────────────────────────────────────────────────
-- Public fields only: no phone, no address, no status, no owner, no timestamps.
-- When p_zone is given, only restaurants that deliver to that zone are returned
-- and their fee/minimum/ETA for that zone come back with the row.
--
-- is_open_now is a display hint: a restaurant with no schedule counts as open
-- and reports has_schedule = false, while place_order still requires
-- is_accepting_orders.
create or replace function public.list_city_restaurants(
  p_city uuid,
  p_zone uuid default null,
  p_limit integer default 20,
  p_cursor text default null
)
returns table (
  id uuid,
  slug text,
  name_ar text,
  description_ar text,
  logo_url text,
  cover_url text,
  min_order_piastres bigint,
  avg_prep_minutes smallint,
  rating_avg numeric,
  rating_count integer,
  is_accepting_orders boolean,
  is_open_now boolean,
  has_schedule boolean,
  delivery_fee_piastres bigint,
  zone_min_order_piastres bigint,
  eta_minutes smallint,
  next_cursor text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_cursor_name text;
  v_cursor_id uuid;
begin
  if p_city is null then
    raise exception 'CITY_REQUIRED' using errcode = '22023';
  end if;

  -- An unknown or deactivated city simply has nothing to show.
  if not exists (
    select 1 from public.cities c where c.id = p_city and c.is_active
  ) then
    return;
  end if;

  if p_zone is not null and not exists (
    select 1
    from public.coverage_zones z
    where z.id = p_zone and z.city_id = p_city and z.is_active
  ) then
    raise exception 'ZONE_INVALID' using errcode = '22023';
  end if;

  if coalesce(p_cursor, '') <> '' then
    if length(p_cursor) > 400 then
      raise exception 'CURSOR_INVALID' using errcode = '22023';
    end if;

    begin
      v_cursor_name := convert_from(decode(p_cursor, 'hex'), 'UTF8');
      v_cursor_id := split_part(v_cursor_name, chr(31), 2)::uuid;
      v_cursor_name := split_part(v_cursor_name, chr(31), 1);
    exception when others then
      raise exception 'CURSOR_INVALID' using errcode = '22023';
    end;

    if v_cursor_id is null or coalesce(v_cursor_name, '') = '' then
      raise exception 'CURSOR_INVALID' using errcode = '22023';
    end if;
  end if;

  return query
  with page as (
    select
      r.id,
      r.slug,
      r.name_ar,
      r.description_ar,
      r.logo_url,
      r.cover_url,
      r.min_order_piastres,
      r.avg_prep_minutes,
      r.rating_avg,
      r.rating_count,
      r.is_accepting_orders,
      coalesce(app.restaurant_open_at(r.id, now()), true) as is_open_now,
      exists (
        select 1 from public.restaurant_hours h where h.restaurant_id = r.id
      ) as has_schedule,
      dz.delivery_fee_piastres,
      dz.min_order_piastres as zone_min_order_piastres,
      dz.eta_minutes
    from public.restaurants r
    left join public.restaurant_delivery_zones dz
      on dz.restaurant_id = r.id and dz.zone_id = p_zone
    where r.city_id = p_city
      and r.status = 'active'
      and r.deleted_at is null
      and (p_zone is null or dz.zone_id is not null)
      and (
        v_cursor_id is null
        or (r.name_ar, r.id) > (v_cursor_name, v_cursor_id)
      )
    order by r.name_ar, r.id
    limit v_limit
  )
  select
    p.id,
    p.slug,
    p.name_ar,
    p.description_ar,
    p.logo_url,
    p.cover_url,
    p.min_order_piastres,
    p.avg_prep_minutes,
    p.rating_avg,
    p.rating_count,
    p.is_accepting_orders,
    p.is_open_now,
    p.has_schedule,
    p.delivery_fee_piastres,
    p.zone_min_order_piastres,
    p.eta_minutes,
    encode(convert_to(p.name_ar || chr(31) || p.id::text, 'UTF8'), 'hex') as next_cursor
  from page p
  order by p.name_ar, p.id;
end;
$$;

comment on function public.list_city_restaurants(uuid, uuid, integer, text) is
  'P8 home feed: approved restaurants of a city, optionally limited to the ones that deliver to a zone, keyset-paged by (name_ar, id).';

revoke all on function public.list_city_restaurants(uuid, uuid, integer, text) from public, anon;
grant execute on function public.list_city_restaurants(uuid, uuid, integer, text) to anon, authenticated;
