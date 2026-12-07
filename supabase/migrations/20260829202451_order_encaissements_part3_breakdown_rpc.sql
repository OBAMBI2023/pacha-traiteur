-- RECOVERED MIGRATION -- reconstructed 2026-09-18 via live introspection
-- (pg_get_functiondef against the linked project, read-only). Never
-- committed to this repo before.
--
-- CERTAINTY: high. get_order_financial_breakdown's body shows no sign of
-- being touched by anything else in this repo's later history (unlike its
-- sibling driver_confirm_cash_payment from the same day's cash-payment
-- work, which visibly carries logic from a later migration -- see
-- 20260830135803_restaurant_only_cash_collection.sql).

create or replace function public.get_order_financial_breakdown(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_order record;
  v_commission_rate numeric;
  v_restaurant_total numeric;
  v_saovia_commission numeric;
  v_payments jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  select o.id, o.restaurant_id, o.currency, o.subtotal_amount, o.discount_amount, o.delivery_fee_amount,
         o.total_amount, o.payment_status, o.payment_method, o.fulfillment_type
    into v_order
    from public.orders o
    where o.id = p_order_id;

  if v_order.id is null then
    raise exception 'Commande introuvable';
  end if;
  if not public.has_restaurant_access(v_order.restaurant_id) then
    raise exception 'Forbidden';
  end if;

  select coalesce(s.commission_rate, 0) into v_commission_rate
    from public.restaurant_settings s
    where s.restaurant_id = v_order.restaurant_id;

  v_restaurant_total := v_order.subtotal_amount - v_order.discount_amount;
  v_saovia_commission := round(v_restaurant_total * coalesce(v_commission_rate, 0));

  select coalesce(jsonb_agg(jsonb_build_object(
      'id', p.id, 'amount', p.amount, 'method', p.method, 'status', p.status,
      'collected_by_driver', p.collected_by_driver_id is not null,
      'created_at', p.created_at, 'paid_at', p.paid_at
    ) order by p.created_at desc), '[]'::jsonb)
    into v_payments
    from public.payments p
    where p.order_id = p_order_id;

  return jsonb_build_object(
    'order_id', v_order.id,
    'currency', v_order.currency,
    'subtotal_amount', v_order.subtotal_amount,
    'discount_amount', v_order.discount_amount,
    'restaurant_total', v_restaurant_total,
    'delivery_fee_amount', v_order.delivery_fee_amount,
    'customer_total', v_order.total_amount,
    'commission_rate', v_commission_rate,
    'saovia_commission', v_saovia_commission,
    'restaurant_net', v_restaurant_total - v_saovia_commission,
    'payment_status', v_order.payment_status,
    'payment_method', v_order.payment_method,
    'fulfillment_type', v_order.fulfillment_type,
    'payments', v_payments
  );
end;
$function$;
