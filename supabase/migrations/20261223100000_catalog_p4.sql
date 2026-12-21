-- P4 · Catalog: search, public read model, approval, and upload guards.
-- Tables and CRUD policies already exist from P1/P2; this migration adds the
-- read paths, the two catalog RPCs of section 12.1, and the integrity guards
-- that the write paths were missing.

-- ── 1. Search indexes (section 8.3) ─────────────────────────────────────────
create index if not exists restaurants_name_trgm_idx
  on public.restaurants using gin (name_ar extensions.gin_trgm_ops);

create index if not exists restaurants_name_fts_idx
  on public.restaurants using gin (to_tsvector('simple', name_ar));

create index if not exists menu_items_name_fts_idx
  on public.menu_items using gin (to_tsvector('simple', name_ar));

-- ── 1b. Option writes need the parent row, not the new row ─────────────────
-- The P2 policies resolved the restaurant through the row being inserted,
-- which does not exist yet inside WITH CHECK, so every option write failed.
drop policy if exists option_groups_write on public.option_groups;
create policy option_groups_write on public.option_groups
  for all to authenticated
  using (app.is_restaurant_manager(app.option_group_restaurant(id)))
  with check (app.is_restaurant_manager(app.menu_item_restaurant(menu_item_id)));

drop policy if exists option_choices_write on public.option_choices;
create policy option_choices_write on public.option_choices
  for all to authenticated
  using (app.is_restaurant_manager(app.option_choice_restaurant(id)))
  with check (app.is_restaurant_manager(app.option_group_restaurant(group_id)));

-- ── 2. A restaurant may only deliver into zones of its own city ─────────────
create or replace function public.tg_restaurant_zone_city_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_zone_city uuid;
  v_restaurant_city uuid;
begin
  select z.city_id into v_zone_city
  from public.coverage_zones z where z.id = new.zone_id;

  select r.city_id into v_restaurant_city
  from public.restaurants r where r.id = new.restaurant_id;

  if v_zone_city is null or v_restaurant_city is null
     or v_zone_city <> v_restaurant_city then
    raise exception 'ZONE_CITY_MISMATCH' using errcode = '23514';
  end if;

  return new;
end;
$$;

-- AFTER, not BEFORE: RLS must decide authorization first, so an unauthorised
-- caller always receives 42501 instead of a validation error.
create trigger restaurant_delivery_zones_city_guard
  after insert or update on public.restaurant_delivery_zones
  for each row execute function public.tg_restaurant_zone_city_guard();

-- ── 3. Storage metadata guard for public assets (section 13.1) ──────────────
-- The bucket enforces the declared MIME type; this trigger enforces that the
-- declaration matches the file extension and the path contract, so a client
-- cannot park an executable payload under an image name.
create or replace function public.tg_public_asset_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_parts text[];
  v_ext text;
  v_mime text := coalesce(new.metadata ->> 'mimetype', '');
  v_size bigint := coalesce((new.metadata ->> 'size')::bigint, 0);
begin
  if new.bucket_id <> 'public-assets' then
    return new;
  end if;

  v_parts := string_to_array(new.name, '/');

  if array_length(v_parts, 1) < 4
     or v_parts[1] <> 'restaurants'
     or app.try_uuid(v_parts[2]) is null then
    raise exception 'ASSET_PATH_INVALID' using errcode = '22023';
  end if;

  v_ext := lower(regexp_replace(new.name, '^.*\.', ''));

  if not (
    (v_mime = 'image/jpeg' and v_ext in ('jpg', 'jpeg'))
    or (v_mime = 'image/png' and v_ext = 'png')
    or (v_mime = 'image/webp' and v_ext = 'webp')
  ) then
    raise exception 'ASSET_TYPE_INVALID' using errcode = '22023';
  end if;

  if v_size <= 0 or v_size > 5242880 then
    raise exception 'ASSET_SIZE_INVALID' using errcode = '22023';
  end if;

  return new;
end;
$$;

create trigger public_assets_guard
  after insert or update on storage.objects
  for each row execute function public.tg_public_asset_guard();

-- ── 4. Catalog search: restaurants and dishes in one keyset page ────────────
create or replace function public.search_catalog(
  p_query text,
  p_city_id uuid default null,
  p_limit integer default 20,
  p_cursor text default null
)
returns table (
  kind text,
  id uuid,
  restaurant_id uuid,
  restaurant_slug text,
  name_ar text,
  subtitle_ar text,
  image_url text,
  price_piastres bigint,
  score numeric,
  next_cursor text
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_term text := btrim(coalesce(p_query, ''));
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_score numeric;
  v_id uuid;
begin
  if length(v_term) < 2 then
    return;
  end if;

  if coalesce(p_cursor, '') <> '' then
    begin
      v_score := split_part(p_cursor, ',', 1)::numeric;
      v_id := split_part(p_cursor, ',', 2)::uuid;
    exception when others then
      raise exception 'CURSOR_INVALID' using errcode = '22023';
    end;
  end if;

  return query
  with results as (
    select 'restaurant'::text as kind,
           r.id,
           r.id as restaurant_id,
           r.slug as restaurant_slug,
           r.name_ar,
           nullif(btrim(coalesce(r.description_ar, '')), '') as subtitle_ar,
           r.cover_url as image_url,
           null::bigint as price_piastres,
           round((extensions.similarity(r.name_ar, v_term) * 2
            + ts_rank(to_tsvector('simple', r.name_ar),
                      websearch_to_tsquery('simple', v_term)))::numeric, 4) as score
    from public.restaurants r
    where r.status = 'active'
      and r.deleted_at is null
      and (p_city_id is null or r.city_id = p_city_id)
      and (
        r.name_ar ilike '%' || v_term || '%'
        or to_tsvector('simple', r.name_ar) @@ websearch_to_tsquery('simple', v_term)
        or extensions.similarity(r.name_ar, v_term) >= 0.2
      )
    union all
    select 'item'::text,
           i.id,
           i.restaurant_id,
           r.slug,
           i.name_ar,
           nullif(btrim(coalesce(i.description_ar, '')), ''),
           i.image_url,
           i.price_piastres,
           round((extensions.similarity(i.name_ar, v_term) * 2
            + ts_rank(to_tsvector('simple', i.name_ar),
                      websearch_to_tsquery('simple', v_term)))::numeric, 4)
    from public.menu_items i
    join public.restaurants r on r.id = i.restaurant_id
    where i.is_active
      and i.is_available
      and r.status = 'active'
      and r.deleted_at is null
      and (p_city_id is null or r.city_id = p_city_id)
      and (
        i.name_ar ilike '%' || v_term || '%'
        or to_tsvector('simple', i.name_ar) @@ websearch_to_tsquery('simple', v_term)
        or extensions.similarity(i.name_ar, v_term) >= 0.2
      )
  ),
  page as (
    select res.*
    from results res
    where coalesce(p_cursor, '') = ''
       or res.score < v_score
       or (res.score = v_score and res.id > v_id)
    order by res.score desc, res.id
    limit v_limit
  )
  select p.kind,
         p.id,
         p.restaurant_id,
         p.restaurant_slug,
         p.name_ar,
         p.subtitle_ar,
         p.image_url,
         p.price_piastres,
         p.score,
         (p.score::text || ',' || p.id::text) as next_cursor
  from page p;
end;
$$;

-- ── 5. Public restaurant page payload (section 5, C7) ───────────────────────
create or replace function public.get_public_restaurant(p_slug text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'restaurant', jsonb_build_object(
      'id', r.id,
      'slug', r.slug,
      'name_ar', r.name_ar,
      'description_ar', r.description_ar,
      'logo_url', r.logo_url,
      'cover_url', r.cover_url,
      'phone', r.phone,
      'address_text', r.address_text,
      'min_order_piastres', r.min_order_piastres,
      'avg_prep_minutes', r.avg_prep_minutes,
      'rating_avg', r.rating_avg,
      'rating_count', r.rating_count,
      'is_accepting_orders', r.is_accepting_orders,
      'city', jsonb_build_object('id', c.id, 'name_ar', c.name_ar)
    ),
    'hours', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'day_of_week', h.day_of_week,
          'open_time', h.open_time,
          'close_time', h.close_time,
          'is_closed', h.is_closed
        ) order by h.day_of_week
      )
      from public.restaurant_hours h
      where h.restaurant_id = r.id
    ), '[]'::jsonb),
    'delivery_zones', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'zone_id', dz.zone_id,
          'name_ar', z.name_ar,
          'delivery_fee_piastres', dz.delivery_fee_piastres,
          'min_order_piastres', dz.min_order_piastres,
          'eta_minutes', dz.eta_minutes
        ) order by z.name_ar
      )
      from public.restaurant_delivery_zones dz
      join public.coverage_zones z on z.id = dz.zone_id
      where dz.restaurant_id = r.id
    ), '[]'::jsonb),
    'menu', coalesce((
      select jsonb_agg(cat order by (cat ->> 'sort_order')::int, cat ->> 'id')
      from (
        select jsonb_build_object(
          'id', mc.id,
          'name_ar', mc.name_ar,
          'sort_order', mc.sort_order,
          'items', coalesce((
            select jsonb_agg(item order by (item ->> 'sort_order')::int, item ->> 'id')
            from (
              select jsonb_build_object(
                'id', mi.id,
                'name_ar', mi.name_ar,
                'description_ar', mi.description_ar,
                'price_piastres', mi.price_piastres,
                'image_url', mi.image_url,
                'is_available', mi.is_available,
                'sort_order', mi.sort_order,
                'options', coalesce((
                  select jsonb_agg(og_payload order by (og_payload ->> 'sort_order')::int, og_payload ->> 'id')
                  from (
                    select jsonb_build_object(
                      'id', og.id,
                      'name_ar', og.name_ar,
                      'min_select', og.min_select,
                      'max_select', og.max_select,
                      'is_required', og.is_required,
                      'sort_order', og.sort_order,
                      'choices', coalesce((
                        select jsonb_agg(
                          jsonb_build_object(
                            'id', oc.id,
                            'name_ar', oc.name_ar,
                            'price_delta_piastres', oc.price_delta_piastres,
                            'is_available', oc.is_available
                          ) order by oc.sort_order, oc.id
                        )
                        from public.option_choices oc
                        where oc.group_id = og.id
                      ), '[]'::jsonb)
                    ) as og_payload
                    from public.option_groups og
                    where og.menu_item_id = mi.id
                  ) groups
                ), '[]'::jsonb)
              ) as item
              from public.menu_items mi
              where mi.category_id = mc.id
                and mi.is_active
            ) items
          ), '[]'::jsonb)
        ) as cat
        from public.menu_categories mc
        where mc.restaurant_id = r.id
          and mc.is_active
      ) cats
    ), '[]'::jsonb)
  )
  from public.restaurants r
  join public.cities c on c.id = r.city_id
  where r.slug = lower(btrim(coalesce(p_slug, '')))
    and r.status = 'active'
    and r.deleted_at is null;
$$;

-- ── 6. Merchant toggle: open or close the shop for orders ───────────────────
create or replace function public.set_restaurant_accepting(
  p_restaurant uuid,
  p_accepting boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
begin
  if app.uid() is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if not app.is_restaurant_manager(p_restaurant) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select r.status into v_status
  from public.restaurants r
  where r.id = p_restaurant and r.deleted_at is null;

  if v_status is null then
    raise exception 'RESTAURANT_NOT_FOUND' using errcode = 'P0002';
  end if;

  if p_accepting and v_status <> 'active' then
    raise exception 'RESTAURANT_NOT_APPROVED' using errcode = '42501';
  end if;

  update public.restaurants
  set is_accepting_orders = p_accepting,
      updated_at = now()
  where id = p_restaurant;

  return jsonb_build_object(
    'restaurant_id', p_restaurant,
    'is_accepting_orders', p_accepting
  );
end;
$$;

-- ── 7. Administration: approve or suspend a restaurant ──────────────────────
create or replace function public.admin_approve_restaurant(
  p_restaurant uuid,
  p_approve boolean,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_city uuid;
  v_before public.restaurants;
  v_status text;
begin
  if app.uid() is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  if p_note is not null and length(btrim(p_note)) > 500 then
    raise exception 'NOTE_TOO_LONG' using errcode = '22001';
  end if;

  select * into v_before
  from public.restaurants
  where id = p_restaurant and deleted_at is null
  for update;

  if not found then
    raise exception 'RESTAURANT_NOT_FOUND' using errcode = 'P0002';
  end if;

  v_city := v_before.city_id;

  if not (app.is_city_admin(v_city) or app.is_super_admin()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  v_status := case when p_approve then 'active' else 'suspended' end;

  if v_before.status = v_status then
    return jsonb_build_object(
      'restaurant_id', p_restaurant,
      'status', v_status,
      'changed', false
    );
  end if;

  update public.restaurants
  set status = v_status,
      is_accepting_orders = case when p_approve then is_accepting_orders else false end,
      updated_at = now()
  where id = p_restaurant;

  insert into public.audit_log (actor_id, action, entity_type, entity_id, city_id, before, after)
  values (
    app.uid(),
    case when p_approve then 'restaurant.approve' else 'restaurant.suspend' end,
    'restaurant',
    p_restaurant,
    v_city,
    jsonb_build_object('status', v_before.status, 'is_accepting_orders', v_before.is_accepting_orders),
    jsonb_build_object('status', v_status, 'note', nullif(btrim(coalesce(p_note, '')), ''))
  );

  return jsonb_build_object(
    'restaurant_id', p_restaurant,
    'status', v_status,
    'changed', true
  );
end;
$$;

grant execute on function public.search_catalog(text, uuid, integer, text) to anon, authenticated;
grant execute on function public.get_public_restaurant(text) to anon, authenticated;
grant execute on function public.set_restaurant_accepting(uuid, boolean) to authenticated;
grant execute on function public.admin_approve_restaurant(uuid, boolean, text) to authenticated;
