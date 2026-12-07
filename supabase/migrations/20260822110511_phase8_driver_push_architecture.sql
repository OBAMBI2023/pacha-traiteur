-- RECOVERED MIGRATION -- not the original file (that was never committed to
-- this repo), but a reconstruction of what it must have created, rebuilt on
-- 2026-09-18 by introspecting the live database (`supabase db query --linked`
-- against information_schema.columns, pg_constraint, pg_indexes and
-- pg_policies -- all read-only) and then subtracting every change we can
-- prove came later from 20260912120000_notification_engine.sql (which
-- explicitly documents itself as extending this table: dropping the
-- driver_id NOT NULL, adding user_id/visitor_id/platform/browser/
-- device_name/is_active/last_seen_at, and adding the *_own_user policies).
-- What's left below is exactly what remains once those additions are
-- removed -- as close to the real original as can be reconstructed without
-- the actual file.
--
-- This version (20260822110511) is already recorded as applied in
-- supabase_migrations.schema_migrations on the live project (confirmed by
-- querying that table directly), so pushing this file changes nothing on
-- any environment that already has it -- it exists purely to close the
-- traceability gap: RLS on this table could not previously be code-reviewed
-- from this repo at all. Several later migrations (delivery_proposals_notify
-- _push_trigger.sql, notification_engine.sql) already refer to this table
-- and this exact version/name as pre-existing and untouched by them.
--
-- Confirmed still live and unchanged today for every object below:
--   - RLS is enabled on the table (relrowsecurity = true), not forced.
--   - All 4 policies below are still present, unmodified, and still the
--     only policies scoped to the `authenticated` role (later policies added
--     for `user_id` target `public`, not `driver_id`, and are additive --
--     see notification_engine.sql).
--   - `anon` and `authenticated` also hold ordinary table-level grants
--     (SELECT/INSERT/UPDATE/DELETE) -- this is this project's standard
--     schema-wide default privilege grant (`public` schema on this
--     database), not something this migration issued per-table.
--     It confers no actual access on its own: with RLS on and no policy
--     naming `anon`, Postgres denies anon every row by default -- the only
--     way an anonymous visitor's row is ever read or written is through the
--     SECURITY DEFINER RPCs added later (register_push_subscription /
--     unregister_push_subscription), never direct table access. Verified
--     against the live pg_policies output before writing this file.

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references public.driver_profiles(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create index push_subscriptions_driver_id_idx on public.push_subscriptions (driver_id);

alter table public.push_subscriptions enable row level security;

create policy push_subscriptions_select_own on public.push_subscriptions
  for select to authenticated
  using (driver_id = auth.uid());

create policy push_subscriptions_insert_own on public.push_subscriptions
  for insert to authenticated
  with check (driver_id = auth.uid());

create policy push_subscriptions_update_own on public.push_subscriptions
  for update to authenticated
  using (driver_id = auth.uid())
  with check (driver_id = auth.uid());

create policy push_subscriptions_delete_own on public.push_subscriptions
  for delete to authenticated
  using (driver_id = auth.uid());
