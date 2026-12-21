-- P1 · integrity triggers: timestamps, city consistency, immutability, status trail.

create or replace function public.tg_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.tg_block_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'append-only table %.% rejects %', tg_table_schema, tg_table_name, lower(tg_op)
    using errcode = '42501';
end;
$$;

create or replace function public.tg_address_zone_city()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_zone_city uuid;
begin
  select z.city_id into v_zone_city from public.coverage_zones z where z.id = new.zone_id;
  if v_zone_city is null then
    raise exception 'address zone % does not exist', new.zone_id using errcode = '23503';
  end if;
  if v_zone_city <> new.city_id then
    raise exception 'address zone belongs to city %, not %', v_zone_city, new.city_id
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.tg_restaurant_zone_city()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_restaurant_city uuid;
  v_zone_city uuid;
begin
  select r.city_id into v_restaurant_city from public.restaurants r where r.id = new.restaurant_id;
  select z.city_id into v_zone_city from public.coverage_zones z where z.id = new.zone_id;
  if v_restaurant_city is null or v_zone_city is null then
    raise exception 'restaurant or zone does not exist' using errcode = '23503';
  end if;
  if v_restaurant_city <> v_zone_city then
    raise exception 'restaurant city % cannot serve zone in city %', v_restaurant_city, v_zone_city
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.tg_coupon_city()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_restaurant_city uuid;
begin
  if new.restaurant_id is null then
    return new;
  end if;
  select r.city_id into v_restaurant_city from public.restaurants r where r.id = new.restaurant_id;
  if v_restaurant_city is null then
    raise exception 'coupon restaurant % does not exist', new.restaurant_id using errcode = '23503';
  end if;
  if v_restaurant_city <> new.city_id then
    raise exception 'coupon city % does not match restaurant city %', new.city_id, v_restaurant_city
      using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.tg_orders_city_consistency()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_restaurant_city uuid;
  v_zone_city uuid;
begin
  select r.city_id into v_restaurant_city from public.restaurants r where r.id = new.restaurant_id;
  select z.city_id into v_zone_city from public.coverage_zones z where z.id = new.zone_id;
  if v_restaurant_city is null or v_zone_city is null then
    raise exception 'order references an unknown restaurant or zone' using errcode = '23503';
  end if;
  if v_restaurant_city <> new.city_id or v_zone_city <> new.city_id then
    raise exception 'order city % conflicts with restaurant city % / zone city %',
      new.city_id, v_restaurant_city, v_zone_city using errcode = '23514';
  end if;
  return new;
end;
$$;

create or replace function public.tg_orders_immutable_money()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.subtotal_piastres <> old.subtotal_piastres
     or new.delivery_fee_piastres <> old.delivery_fee_piastres
     or new.discount_piastres <> old.discount_piastres
     or new.total_piastres <> old.total_piastres
     or new.customer_id <> old.customer_id
     or new.restaurant_id <> old.restaurant_id
     or new.city_id <> old.city_id
     or new.zone_id <> old.zone_id
     or new.coupon_id is distinct from old.coupon_id then
    raise exception 'orders: financial and ownership columns are immutable after insert'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create or replace function public.tg_actor_profile_id()
returns uuid
language sql
stable
set search_path = ''
as $$
  select p.id from public.profiles p where p.id = auth.uid();
$$;

create or replace function public.tg_orders_record_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.order_status_history (order_id, from_status, to_status, changed_by)
  values (new.id, old.status, new.status, public.tg_actor_profile_id());
  return null;
end;
$$;

create or replace function public.tg_orders_record_initial_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  insert into public.order_status_history (order_id, from_status, to_status, changed_by)
  values (new.id, null, new.status, public.tg_actor_profile_id());
  return null;
end;
$$;

-- updated_at
create trigger cities_set_updated_at before update on public.cities
  for each row execute function public.tg_set_updated_at();
create trigger coverage_zones_set_updated_at before update on public.coverage_zones
  for each row execute function public.tg_set_updated_at();
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.tg_set_updated_at();
create trigger restaurants_set_updated_at before update on public.restaurants
  for each row execute function public.tg_set_updated_at();
create trigger restaurant_hours_set_updated_at before update on public.restaurant_hours
  for each row execute function public.tg_set_updated_at();
create trigger restaurant_delivery_zones_set_updated_at before update on public.restaurant_delivery_zones
  for each row execute function public.tg_set_updated_at();
create trigger restaurant_members_set_updated_at before update on public.restaurant_members
  for each row execute function public.tg_set_updated_at();
create trigger addresses_set_updated_at before update on public.addresses
  for each row execute function public.tg_set_updated_at();
create trigger menu_categories_set_updated_at before update on public.menu_categories
  for each row execute function public.tg_set_updated_at();
create trigger menu_items_set_updated_at before update on public.menu_items
  for each row execute function public.tg_set_updated_at();
create trigger option_groups_set_updated_at before update on public.option_groups
  for each row execute function public.tg_set_updated_at();
create trigger option_choices_set_updated_at before update on public.option_choices
  for each row execute function public.tg_set_updated_at();
create trigger coupons_set_updated_at before update on public.coupons
  for each row execute function public.tg_set_updated_at();
create trigger promotions_set_updated_at before update on public.promotions
  for each row execute function public.tg_set_updated_at();
create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.tg_set_updated_at();
create trigger settings_set_updated_at before update on public.settings
  for each row execute function public.tg_set_updated_at();

-- city consistency
create trigger addresses_zone_city before insert or update of city_id, zone_id on public.addresses
  for each row execute function public.tg_address_zone_city();
create trigger restaurant_delivery_zones_city
  before insert or update of restaurant_id, zone_id on public.restaurant_delivery_zones
  for each row execute function public.tg_restaurant_zone_city();
create trigger coupons_city before insert or update of city_id, restaurant_id on public.coupons
  for each row execute function public.tg_coupon_city();
create trigger orders_city_consistency before insert or update of city_id, restaurant_id, zone_id on public.orders
  for each row execute function public.tg_orders_city_consistency();

-- financial immutability + status trail
create trigger orders_immutable_money before update on public.orders
  for each row execute function public.tg_orders_immutable_money();
create trigger orders_record_initial_status after insert on public.orders
  for each row execute function public.tg_orders_record_initial_status();
create trigger orders_record_status after update of status on public.orders
  for each row execute function public.tg_orders_record_status();

-- append-only tables
create trigger order_status_history_append_only before update or delete on public.order_status_history
  for each row execute function public.tg_block_mutation();
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function public.tg_block_mutation();
create trigger consent_log_append_only before update or delete on public.consent_log
  for each row execute function public.tg_block_mutation();
