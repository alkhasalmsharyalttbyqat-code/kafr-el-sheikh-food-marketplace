-- P8 follow-up: make the home feed say whether another page exists instead of
-- letting the client guess from "was the page full?".
--
-- The client used to send limit=12 and treat a 12-row answer as "there is more",
-- which costs one extra round trip that returns nothing on the last page. The
-- RPC now fetches one row past the limit, returns only `p_limit` rows, and puts
-- a cursor on the last row only when that extra row exists. NULL means "stop".
--
-- The signature, the validations, the payload and the grants are unchanged.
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
    limit v_limit + 1
  ),
  trimmed as (
    select
      p.*,
      row_number() over (order by p.name_ar, p.id) as position,
      count(*) over () as fetched
    from page p
  )
  select
    t.id,
    t.slug,
    t.name_ar,
    t.description_ar,
    t.logo_url,
    t.cover_url,
    t.min_order_piastres,
    t.avg_prep_minutes,
    t.rating_avg,
    t.rating_count,
    t.is_accepting_orders,
    t.is_open_now,
    t.has_schedule,
    t.delivery_fee_piastres,
    t.zone_min_order_piastres,
    t.eta_minutes,
    case
      when t.position = v_limit and t.fetched > v_limit
        then encode(convert_to(t.name_ar || chr(31) || t.id::text, 'UTF8'), 'hex')
      else null
    end as next_cursor
  from trimmed t
  where t.position <= v_limit
  order by t.name_ar, t.id;
end;
$$;

comment on function public.list_city_restaurants(uuid, uuid, integer, text) is
  'P8 home feed: approved restaurants of a city, optionally limited to the ones that deliver to a zone, keyset-paged by (name_ar, id). next_cursor is set on the last row only when another page exists.';

revoke all on function public.list_city_restaurants(uuid, uuid, integer, text) from public, anon;
grant execute on function public.list_city_restaurants(uuid, uuid, integer, text) to anon, authenticated;
