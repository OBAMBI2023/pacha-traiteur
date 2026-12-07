-- Native FCM device tokens: sibling of push_subscriptions (Web Push), for
-- the Capacitor-wrapped Android app (com.saovia.food) obtaining a token via
-- the native Firebase Messaging SDK directly (MainActivity.java), not the
-- browser Push API. Kept as its own table rather than folded into
-- push_subscriptions -- an FCM token is a single opaque string sent through
-- the Firebase Admin API, nothing like the endpoint/p256dh/auth triplet
-- push_subscriptions is built around and that send-notification/send-push
-- feed straight into the web-push library.
--
-- Always user_id-scoped, no visitor_id path: unlike push_subscriptions (web,
-- reachable by anonymous customers), the native app requires an
-- authenticated session before it's ever on screen (restaurant partner /
-- driver), so there is no anonymous-registration case to design for here.
--
-- This migration only adds the storage + RPCs. send-notification is wired
-- to also read this table and send via FCM HTTP v1 in the same change, but
-- actual delivery stays inert (silently skipped, exactly like the existing
-- VAPID-not-configured gate) until a FIREBASE_SERVICE_ACCOUNT_JSON secret is
-- provisioned. Nothing here touches push_subscriptions, notification_events,
-- send-push, or any existing RLS/trigger.

create table public.fcm_device_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  token text not null,
  platform text not null default 'android' check (platform in ('android', 'ios')),
  device_name text null,
  is_active boolean not null default true,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  constraint fcm_device_tokens_token_key unique (token)
);

create index fcm_device_tokens_user_id_idx on public.fcm_device_tokens (user_id) where is_active;

alter table public.fcm_device_tokens enable row level security;

create policy fcm_device_tokens_select_own on public.fcm_device_tokens
  for select using (user_id = auth.uid());
create policy fcm_device_tokens_insert_own on public.fcm_device_tokens
  for insert with check (user_id = auth.uid());
create policy fcm_device_tokens_update_own on public.fcm_device_tokens
  for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy fcm_device_tokens_delete_own on public.fcm_device_tokens
  for delete using (user_id = auth.uid());

-- Same shape as register_push_subscription/unregister_push_subscription
-- (notification_engine.sql): the only way an authenticated user ever
-- reads/writes their own row. No anonymous path -- see rationale above.
create or replace function public.register_fcm_token(
  p_token text,
  p_platform text default 'android',
  p_device_name text default null
) returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if p_token is null or btrim(p_token) = '' then
    raise exception 'Token FCM requis';
  end if;
  if p_platform not in ('android', 'ios') then
    raise exception 'Plateforme invalide';
  end if;

  insert into public.fcm_device_tokens (user_id, token, platform, device_name, is_active, last_seen_at)
  values (auth.uid(), p_token, p_platform, p_device_name, true, now())
  on conflict (token) do update set
    user_id = excluded.user_id,
    platform = excluded.platform,
    device_name = coalesce(excluded.device_name, public.fcm_device_tokens.device_name),
    is_active = true,
    last_seen_at = now();
end;
$function$;

revoke all on function public.register_fcm_token(text, text, text) from public;
grant execute on function public.register_fcm_token(text, text, text) to authenticated;

create or replace function public.unregister_fcm_token(p_token text)
returns void
language sql
security definer
set search_path to ''
as $function$
  delete from public.fcm_device_tokens
  where token = p_token
    and user_id = auth.uid();
$function$;

revoke all on function public.unregister_fcm_token(text) from public;
grant execute on function public.unregister_fcm_token(text) to authenticated;
