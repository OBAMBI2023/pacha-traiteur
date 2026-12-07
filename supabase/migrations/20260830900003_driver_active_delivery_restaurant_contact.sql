-- RECOVERED MIGRATION -- reconstructed 2026-09-18 via live introspection
-- (pg_get_functiondef against the linked project, read-only). Never
-- committed to this repo before.
--
-- CERTAINTY: medium. get_driver_active_delivery has been redefined by at
-- least 5 other migrations already in this repo (phase7b/7c/7d_driver_
-- dispatch*, order_recipient_and_delivery_snapshot, order_encaissements),
-- so this body could in principle carry changes from something later than
-- this migration too -- but nothing else in the missing-migrations list
-- names this function, and the presence of restaurant_name/restaurant_phone
-- in the return payload matches this migration's own name
-- ("...restaurant_contact") closely enough to attribute the current body to
-- it with reasonable confidence.

create or replace function public.get_driver_active_delivery()
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_order record;
  v_items jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select o.id, o.order_number, o.customer_name, o.customer_phone, o.delivery_address, o.delivery_commune,
         o.fulfillment_type, o.total_amount, o.delivery_fee_amount, o.currency, o.status, o.restaurant_id,
         o.driver_delivery_status, o.payment_status, o.payment_method,
         o.is_for_someone_else, o.recipient_name, o.recipient_phone,
         o.delivery_landmark, o.delivery_neighborhood, o.delivery_instructions, o.driver_note,
         o.allergy_information, o.delivery_distance_km, o.restaurant_lat_snapshot, o.restaurant_lng_snapshot
    into v_order
    from public.orders o
    where o.assigned_driver_id = auth.uid()
      and o.status not in ('delivered', 'cancelled')
    order by o.confirmed_at desc nulls last
    limit 1;

  if v_order.id is null then
    return null;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('product_name', oi.product_name_snapshot, 'quantity', oi.quantity)), '[]'::jsonb)
    into v_items
    from public.order_items oi
    where oi.order_id = v_order.id;

  return jsonb_build_object(
    'order_id', v_order.id,
    'order_number', v_order.order_number,
    'customer_name', v_order.customer_name,
    'customer_phone', v_order.customer_phone,
    'delivery_address', v_order.delivery_address,
    'delivery_commune', v_order.delivery_commune,
    'fulfillment_type', v_order.fulfillment_type,
    'total_amount', v_order.total_amount,
    'delivery_fee_amount', v_order.delivery_fee_amount,
    'currency', v_order.currency,
    'status', v_order.status,
    'restaurant_name', (select name from public.restaurants where id = v_order.restaurant_id),
    'restaurant_phone', (select phone from public.restaurants where id = v_order.restaurant_id),
    'restaurant_lat', v_order.restaurant_lat_snapshot,
    'restaurant_lng', v_order.restaurant_lng_snapshot,
    'items', v_items,
    'driver_delivery_status', v_order.driver_delivery_status,
    'payment_status', v_order.payment_status,
    'payment_method', v_order.payment_method,
    'is_for_someone_else', v_order.is_for_someone_else,
    'recipient_name', v_order.recipient_name,
    'recipient_phone', v_order.recipient_phone,
    'delivery_landmark', v_order.delivery_landmark,
    'delivery_neighborhood', v_order.delivery_neighborhood,
    'delivery_instructions', v_order.delivery_instructions,
    'driver_note', v_order.driver_note,
    'allergy_information', v_order.allergy_information,
    'delivery_distance_km', v_order.delivery_distance_km
  );
end;
$function$;
