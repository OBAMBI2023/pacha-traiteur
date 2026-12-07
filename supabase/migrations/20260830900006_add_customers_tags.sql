-- RECOVERED MIGRATION -- reconstructed 2026-09-18 via live introspection
-- (information_schema.columns against the linked project, read-only).
-- Never committed to this repo before.
--
-- CERTAINTY: high. Single additive column, array-typed with an empty-array
-- default -- no later migration references customers.tags again.

alter table public.customers
  add column if not exists tags text[] not null default '{}';
