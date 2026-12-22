-- P4: the public restaurant page payload and its QR entry point.
begin;
\ir fixtures_rls.psql
select plan(13);

insert into public.restaurant_hours (restaurant_id, day_of_week, open_time, close_time)
values ('f1000000-0000-0000-0000-000000000001', 0, '09:00', '23:00');

insert into public.restaurant_hours (restaurant_id, day_of_week, is_closed)
values ('f1000000-0000-0000-0000-000000000001', 1, true);

insert into public.option_groups (id, menu_item_id, name_ar, min_select, max_select, is_required)
values ('ae000000-0000-0000-0000-000000000001',
        'ab000000-0000-0000-0000-000000000001', 'الحجم', 1, 1, true);

insert into public.option_choices (group_id, name_ar, price_delta_piastres)
values ('ae000000-0000-0000-0000-000000000001', 'كبير', 500);

insert into public.menu_categories (id, restaurant_id, name_ar, is_active)
values ('ae000000-0000-0000-0000-000000000002',
        'f1000000-0000-0000-0000-000000000001', 'فئة مخفية', false);

insert into public.menu_items (restaurant_id, category_id, name_ar, price_piastres)
values ('f1000000-0000-0000-0000-000000000001',
        'ae000000-0000-0000-0000-000000000002', 'صنف داخل فئة مخفية', 900);

set local role authenticated;
set local request.jwt.claims = '{"sub":"a2000000-0000-0000-0000-000000000002","role":"authenticated","aal":"aal2"}';

select public.admin_approve_restaurant('f2000000-0000-0000-0000-000000000002', false, 'إيقاف للاختبار');

set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select is(
  public.get_public_restaurant('rls-restaurant-a') -> 'restaurant' ->> 'name_ar',
  'مطعم أ', 'the public payload exposes the restaurant name');

select is(
  public.get_public_restaurant('rls-restaurant-a') -> 'restaurant' -> 'city' ->> 'name_ar',
  'مدينة أ', 'the city is included for SEO and delivery context');

select is(
  jsonb_array_length(public.get_public_restaurant('rls-restaurant-a') -> 'hours'),
  2, 'opening hours are part of the payload');

select is(
  public.get_public_restaurant('rls-restaurant-a') -> 'hours' -> 1 ->> 'is_closed',
  'true', 'closed days are marked');

select is(
  jsonb_array_length(public.get_public_restaurant('rls-restaurant-a') -> 'menu'),
  1, 'inactive categories are hidden from the public menu');

select is(
  jsonb_array_length(public.get_public_restaurant('rls-restaurant-a') -> 'menu' -> 0 -> 'items'),
  1, 'the active category lists its items');

select is(
  jsonb_array_length(
    public.get_public_restaurant('rls-restaurant-a') -> 'menu' -> 0 -> 'items' -> 0 -> 'options'),
  1, 'option groups are published with the item');

select is(
  jsonb_array_length(
    public.get_public_restaurant('rls-restaurant-a') -> 'menu' -> 0 -> 'items' -> 0 -> 'options'
      -> 0 -> 'choices'),
  1, 'option choices are published with the group');

select is(
  jsonb_array_length(public.get_public_restaurant('rls-restaurant-a') -> 'delivery_zones'),
  0, 'a restaurant without zones reports an empty list');

select is(
  public.get_public_restaurant('does-not-exist'),
  null::jsonb, 'an unknown slug returns nothing');

select is(
  public.get_public_restaurant('rls-restaurant-draft'),
  null::jsonb, 'a draft restaurant has no public page');

select is(
  public.get_public_restaurant('rls-restaurant-b'),
  null::jsonb, 'a suspended restaurant has no public page');

select ok(
  not (public.get_public_restaurant('rls-restaurant-a') -> 'restaurant' ? 'deleted_at'),
  'private columns are not exposed');

select * from finish();
rollback;
