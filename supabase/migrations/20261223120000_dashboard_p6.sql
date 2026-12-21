-- P6 · Restaurant dashboard: the one read the board needs beyond RLS.
--
-- The board reads orders, lines, options and history directly: the P2 policies
-- already scope them to restaurant staff. The customer's phone and name are the
-- exception — `profiles` is readable only by its owner and by administrators, so
-- a merchant would otherwise have no way to call the customer about a delivery.
--
-- `order_contact` returns exactly those two fields, only for the staff of the
-- restaurant that owns the order (or an administrator of its city), and only
-- when asked for a specific order. It is the smallest possible opening: no
-- listing, no search, no customer id, no email.

create or replace function public.order_contact(p_order uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := app.uid();
  v_order public.orders;
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'AUTH_REQUIRED' using errcode = '42501';
  end if;

  select * into v_order from public.orders o where o.id = p_order;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if not (
    app.is_restaurant_staff(v_order.restaurant_id)
    or app.is_city_admin(v_order.city_id)
    or app.is_super_admin()
  ) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;

  select * into v_profile from public.profiles p where p.id = v_order.customer_id;

  return jsonb_build_object(
    'order_id', v_order.id,
    'full_name', v_profile.full_name,
    'phone', v_profile.phone
  );
end;
$$;

comment on function public.order_contact(uuid) is
  'Customer name and phone for one order, limited to the restaurant staff and the city administrators.';

revoke execute on function public.order_contact(uuid) from public, anon;
grant execute on function public.order_contact(uuid) to authenticated;
