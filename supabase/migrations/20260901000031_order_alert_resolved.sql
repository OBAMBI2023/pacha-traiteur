-- SAOVIA Food: reliable native order-alert stop signal. The existing
-- fire-and-forget JS->Capacitor->native call (stopNativeOrderAlert(),
-- src/lib/orders-db.ts) can be stranded when HiOS freezes the app process
-- right after a status change (confirmed via a real-device test on
-- 2026-09-19: Hiber/appStateMachine "enter FrozenState" in logcat, right
-- after accepting an order while backgrounded). This makes the server the
-- source of truth instead: the same trigger pattern notify_restaurant_new_
-- order() already uses, but firing on the order LEAVING 'pending', flowing
-- through the exact same enqueue_notification / send-notification / fcm.ts
-- data-only pipeline NEW_ORDER already proved out, received natively by
-- OrderAlertMessagingService.
--
-- Sent to every active member's every active device (fcm_device_tokens is
-- resolved by user_id in send-notification/index.ts, not a single token) --
-- this also closes the multi-device gap, and deliberately does NOT exclude
-- the acting user: it's precisely their own device that may be the frozen
-- one that never got the JS-driven stop call.
--
-- Nothing here touches notify_customer_order_status_push (customer-facing,
-- untouched), notify_restaurant_new_order (untouched), enqueue_notification
-- (untouched, called as-is), or send-notification/index.ts (untouched --
-- already resolves fcm_device_tokens generically and forwards order_id).

alter table public.notification_events drop constraint notification_events_type_check;
alter table public.notification_events add constraint notification_events_type_check
  check (type in (
    'ORDER_ACCEPTED', 'ORDER_READY', 'DRIVER_ASSIGNED', 'DRIVER_NEARBY',
    'ORDER_DELIVERED', 'ORDER_CANCELLED', 'RESTAURANT_MESSAGE', 'SYSTEM_NOTIFICATION',
    'NEW_ORDER', 'ORDER_ALERT_RESOLVED'
  ));

create or replace function public.notify_restaurant_order_alert_resolved()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_member record;
  v_enabled boolean;
begin
  if old.status is distinct from 'pending' or new.status = 'pending' then
    return new;
  end if;

  select rs.order_notifications_enabled into v_enabled
  from public.restaurant_settings rs
  where rs.restaurant_id = new.restaurant_id;

  -- Same "missing settings row never actually happens, default enabled"
  -- reasoning as notify_restaurant_new_order().
  if coalesce(v_enabled, true) is false then
    return new;
  end if;

  for v_member in
    select m.user_id
    from public.restaurant_memberships m
    where m.restaurant_id = new.restaurant_id
      and m.status = 'active'
      -- Unlike notify_restaurant_new_order(), the acting user is NOT
      -- excluded: it is precisely their own device that may have missed the
      -- JS-driven stop call, so they must receive this signal too.
  loop
    perform public.enqueue_notification(
      v_member.user_id, null, new.restaurant_id, new.id, 'ORDER_ALERT_RESOLVED',
      'Alerte résolue',
      format('Commande #%s', new.order_number),
      '/admin'
    );
  end loop;

  return new;
end;
$function$;

create trigger orders_notify_restaurant_order_alert_resolved
  after update of status on public.orders
  for each row execute function public.notify_restaurant_order_alert_resolved();
