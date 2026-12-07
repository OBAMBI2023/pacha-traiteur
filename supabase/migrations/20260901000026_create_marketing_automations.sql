-- RECOVERED MIGRATION -- reconstructed 2026-09-18 via live introspection
-- (information_schema.columns, pg_constraint, pg_indexes, pg_policies,
-- pg_trigger against the linked project, read-only). Never committed to
-- this repo before.
--
-- CERTAINTY: high. Self-contained new table; nothing else in this repo's
-- later history references marketing_automations again. Note the RLS is
-- super-admin-only (no owner/manager policy exists) -- tenant-facing access,
-- if any, must go through an RPC or edge function not covered by this
-- migration and not found elsewhere in this schema either.

create table public.marketing_automations (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  created_by uuid references auth.users(id) on delete set null,
  name text not null,
  trigger_type text not null,
  trigger_config jsonb not null default '{}',
  steps jsonb not null default '[]',
  status text not null default 'draft' check (status in ('draft', 'active', 'paused')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index marketing_automations_restaurant_id_idx on public.marketing_automations (restaurant_id);

alter table public.marketing_automations enable row level security;

create policy marketing_automations_super_admin_all on public.marketing_automations
  for all
  using (public.is_super_admin())
  with check (public.is_super_admin());

create trigger marketing_automations_set_updated_at
  before update on public.marketing_automations
  for each row execute function public.set_updated_at();
