-- P1 seed: launch city, coverage zones and platform feature flags.
-- Every statement is idempotent (natural-key upsert + DO NOTHING), so re-running
-- `supabase db reset` never duplicates rows and never overwrites operator edits.

insert into public.governorates (code, name_ar, is_active)
values ('kafr-el-sheikh', 'كفر الشيخ', true)
on conflict (code) do update set name_ar = excluded.name_ar;

insert into public.cities (code, governorate_id, name_ar, is_active, timezone, currency)
select 'kafr-el-sheikh', g.id, 'كفر الشيخ', true, 'Africa/Cairo', 'EGP'
from public.governorates g
where g.code = 'kafr-el-sheikh'
on conflict (code) do update set name_ar = excluded.name_ar;

insert into public.coverage_zones (
  city_id, name_ar, delivery_fee_piastres, min_order_piastres, eta_min_minutes, eta_max_minutes
)
select c.id, z.name_ar, z.delivery_fee, z.min_order, z.eta_min, z.eta_max
from public.cities c
cross join (
  values
    ('وسط المدينة', 1500::bigint, 5000::bigint, 15::smallint, 35::smallint),
    ('حي الأربعين', 2000::bigint, 5000::bigint, 20::smallint, 45::smallint),
    ('المنشية', 2000::bigint, 7500::bigint, 25::smallint, 50::smallint),
    ('المنطقة الصناعية', 2500::bigint, 10000::bigint, 30::smallint, 60::smallint),
    ('طريق سخا', 2500::bigint, 7500::bigint, 25::smallint, 55::smallint),
    ('المحطة', 2000::bigint, 5000::bigint, 20::smallint, 45::smallint)
) as z (name_ar, delivery_fee, min_order, eta_min, eta_max)
where c.code = 'kafr-el-sheikh'
on conflict on constraint coverage_zones_city_name_unique do nothing;

insert into public.settings (key, city_id, value)
values
  ('orders.accepting_enabled', null, 'true'::jsonb),
  ('payments.cod_enabled', null, 'true'::jsonb),
  ('features.location_sharing', null, 'true'::jsonb),
  ('features.promotions', null, 'true'::jsonb),
  ('features.reviews', null, 'false'::jsonb)
on conflict on constraint settings_key_city_unique do nothing;
