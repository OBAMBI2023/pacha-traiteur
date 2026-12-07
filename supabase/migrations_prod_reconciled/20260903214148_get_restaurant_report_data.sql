-- RECOVERED MIGRATION -- reconstructed 2026-09-18 via live introspection
-- (pg_get_functiondef against the linked project, read-only). Never
-- committed to this repo before.
--
-- CERTAINTY: high. Single self-contained reporting RPC; nothing else in
-- this repo's later history references get_restaurant_report_data again.

create or replace function public.get_restaurant_report_data(p_start_date date, p_end_date date, p_restaurant_id uuid default null)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_restaurant_id uuid;
  v_tz text;
  v_start timestamptz;
  v_end timestamptz;
  v_status jsonb;
  v_fulfillment jsonb;
  v_driver_perf jsonb;
  v_top_qty jsonb;
  v_least_sold jsonb;
  v_customers jsonb;
  v_promotions jsonb;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;

  if p_restaurant_id is not null then
    if not public.is_super_admin() then
      raise exception 'Forbidden: super_admin only';
    end if;
    v_restaurant_id := p_restaurant_id;
  else
    select m.restaurant_id
      into v_restaurant_id
      from public.restaurant_memberships m
      where m.user_id = auth.uid()
        and m.status = 'active'
      order by m.created_at asc
      limit 1;

    if v_restaurant_id is null then
      raise exception 'Aucun restaurant associé à cet utilisateur';
    end if;
  end if;

  if p_start_date is null or p_end_date is null or p_start_date > p_end_date then
    raise exception 'Période invalide';
  end if;

  select coalesce(r.timezone, 'Africa/Abidjan') into v_tz from public.restaurants r where r.id = v_restaurant_id;

  v_start := (p_start_date::timestamp) at time zone v_tz;
  v_end := ((p_end_date + 1)::timestamp) at time zone v_tz;

  select jsonb_build_object(
    'pending', count(*) filter (where status = 'pending'),
    'confirmed', count(*) filter (where status = 'confirmed'),
    'preparing', count(*) filter (where status = 'preparing'),
    'ready', count(*) filter (where status = 'ready'),
    'out_for_delivery', count(*) filter (where status = 'out_for_delivery'),
    'delivered', count(*) filter (where status = 'delivered'),
    'cancelled', count(*) filter (where status = 'cancelled'),
    'total', count(*),
    'taux_confirmation', case when count(*) > 0 then round(count(*) filter (where confirmed_at is not null)::numeric / count(*) * 100, 1) else null end,
    'taux_livraison', case when count(*) > 0 then round(count(*) filter (where status = 'delivered')::numeric / count(*) * 100, 1) else null end,
    'taux_finalisation', case when count(*) > 0 then round(count(*) filter (where status in ('delivered', 'cancelled'))::numeric / count(*) * 100, 1) else null end,
    'commandes_refusees', null
  )
  into v_status
  from public.orders
  where restaurant_id = v_restaurant_id
    and created_at >= v_start and created_at < v_end;

  select jsonb_build_object(
    'delivery', jsonb_build_object(
      'orders_count', count(*) filter (where fulfillment_type = 'delivery'),
      'revenue', coalesce(sum(total_amount) filter (where fulfillment_type = 'delivery' and status = 'delivered'), 0),
      'delivery_fee_total', coalesce(sum(delivery_fee_amount) filter (where fulfillment_type = 'delivery' and status = 'delivered'), 0)
    ),
    'pickup', jsonb_build_object(
      'orders_count', count(*) filter (where fulfillment_type = 'pickup'),
      'revenue', coalesce(sum(total_amount) filter (where fulfillment_type = 'pickup' and status = 'delivered'), 0)
    ),
    'avg_delivery_minutes', (
      select round(avg(extract(epoch from (delivered_at - out_for_delivery_at)) / 60)::numeric, 1)
      from public.orders
      where restaurant_id = v_restaurant_id
        and created_at >= v_start and created_at < v_end
        and fulfillment_type = 'delivery'
        and out_for_delivery_at is not null and delivered_at is not null
    )
  )
  into v_fulfillment
  from public.orders
  where restaurant_id = v_restaurant_id
    and created_at >= v_start and created_at < v_end;

  with dp as (
    select o.assigned_driver_id as driver_id,
           d.full_name as driver_name,
           count(*) filter (where o.status = 'delivered') as delivered_count,
           avg(extract(epoch from (o.delivered_at - o.out_for_delivery_at)) / 60) filter (where o.out_for_delivery_at is not null and o.delivered_at is not null) as avg_delivery_minutes,
           coalesce(sum(o.total_amount) filter (where o.status = 'delivered'), 0) as revenue_handled
    from public.orders o
    join public.driver_profiles d on d.id = o.assigned_driver_id and d.restaurant_id = v_restaurant_id
    where o.restaurant_id = v_restaurant_id
      and o.created_at >= v_start and o.created_at < v_end
      and o.assigned_driver_id is not null
    group by o.assigned_driver_id, d.full_name
  )
  select coalesce(jsonb_agg(jsonb_build_object(
      'driver_id', driver_id, 'driver_name', driver_name, 'delivered_count', delivered_count,
      'avg_delivery_minutes', round(avg_delivery_minutes::numeric, 1), 'revenue_handled', revenue_handled
    ) order by revenue_handled desc), '[]'::jsonb)
  into v_driver_perf
  from dp;

  with sold as (
    select oi.product_name_snapshot as name, sum(oi.quantity) as quantity, sum(oi.line_total) as revenue
    from public.order_items oi
    join public.orders o on o.id = oi.order_id
    where o.restaurant_id = v_restaurant_id
      and o.status = 'delivered'
      and o.created_at >= v_start and o.created_at < v_end
    group by oi.product_name_snapshot
  )
  select
    coalesce((select jsonb_agg(jsonb_build_object('name', name, 'quantity', quantity, 'revenue', revenue)) from (select * from sold order by quantity desc limit 10) t), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('name', name, 'quantity', quantity, 'revenue', revenue)) from (select * from sold order by quantity asc limit 10) t), '[]'::jsonb)
  into v_top_qty, v_least_sold;

  with base as (
    select o.customer_id, o.total_amount, o.status
    from public.orders o
    where o.restaurant_id = v_restaurant_id
      and o.created_at >= v_start and o.created_at < v_end
  ),
  distinct_customers as (
    select distinct customer_id from base where customer_id is not null and status != 'cancelled'
  ),
  new_cust as (
    select count(*) as n from public.customers c
    where c.restaurant_id = v_restaurant_id
      and c.first_order_at >= v_start and c.first_order_at < v_end
  ),
  top_cust as (
    select b.customer_id, c.full_name,
           count(*) as orders_count_in_period,
           sum(b.total_amount) filter (where b.status = 'delivered') as revenue_in_period
    from base b
    join public.customers c on c.id = b.customer_id
    where b.customer_id is not null
    group by b.customer_id, c.full_name
    order by revenue_in_period desc nulls last
    limit 10
  )
  select jsonb_build_object(
    'distinct_customers_in_period', (select count(*) from distinct_customers),
    'new_customers', (select n from new_cust),
    'returning_customers', greatest((select count(*) from distinct_customers) - (select n from new_cust), 0),
    'recurrence_rate', case when (select count(*) from distinct_customers) > 0
      then round(greatest((select count(*) from distinct_customers) - (select n from new_cust), 0)::numeric / (select count(*) from distinct_customers) * 100, 1)
      else null end,
    'avg_basket_per_customer', case when (select count(*) from distinct_customers) > 0
      then round((select coalesce(sum(total_amount) filter (where status = 'delivered'), 0) from base) / (select count(*) from distinct_customers), 2)
      else null end,
    'top_customers', coalesce((select jsonb_agg(jsonb_build_object(
        'customer_id', customer_id, 'full_name', full_name,
        'orders_count_in_period', orders_count_in_period, 'revenue_in_period', coalesce(revenue_in_period, 0)
      )) from top_cust), '[]'::jsonb),
    'guest_orders_excluded', (select count(*) from base where customer_id is null)
  )
  into v_customers;

  with promo_orders as (
    select * from public.orders
    where restaurant_id = v_restaurant_id
      and created_at >= v_start and created_at < v_end
      and promo_code_id is not null
  )
  select jsonb_build_object(
    'promo_orders_count', (select count(*) from promo_orders),
    'total_discount_amount', coalesce((select sum(discount_amount) filter (where status = 'delivered') from promo_orders), 0),
    'most_used_promo', (
      select jsonb_build_object('code', pc.code, 'name', pc.name, 'uses_count', top.cnt, 'discount_total', top.tot)
      from (
        select promo_code_id, count(*) as cnt, sum(discount_amount) as tot
        from public.promo_code_usages
        where restaurant_id = v_restaurant_id
          and used_at >= v_start and used_at < v_end
        group by promo_code_id
        order by cnt desc
        limit 1
      ) top
      join public.promo_codes pc on pc.id = top.promo_code_id
    )
  )
  into v_promotions;

  return jsonb_build_object(
    'restaurant_id', v_restaurant_id,
    'period', jsonb_build_object('start_date', p_start_date, 'end_date', p_end_date),
    'orders_status_breakdown', v_status,
    'fulfillment_breakdown', v_fulfillment,
    'driver_performance', v_driver_perf,
    'top_products_by_quantity', v_top_qty,
    'least_sold_products', v_least_sold,
    'customers_summary', v_customers,
    'promotions_summary', v_promotions
  );
end;
$function$;
