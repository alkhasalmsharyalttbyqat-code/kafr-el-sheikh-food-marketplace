-- PR-S1 · Child order reads follow the administrative MFA gate.
--
-- `orders_select` was gated by `app.is_city_admin_mfa`, but the child policies
-- (order_items, order_item_options, order_status_history, coupon_redemptions)
-- reached the administrative branch through `app.can_read_order`, which tested
-- `app.is_city_admin` alone. An aal1 city administrator who knew an order id
-- could therefore read its lines, status trail and coupon redemption even though
-- the parent order was hidden.
--
-- The customer, staff and merchant branches stay unchanged. Only the
-- administrative branch moves to the read-side MFA helper. `can_read_order_item`
-- delegates to this function, so it inherits the gate without a second copy.

create or replace function app.can_read_order(p_order uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order
      and (o.customer_id = app.uid()
           or app.is_restaurant_staff(o.restaurant_id)
           or app.is_city_admin_mfa(o.city_id))
  );
$$;

comment on function app.can_read_order(uuid) is
  'Customer, restaurant staff, or an aal2 city administrator may read this order.';
