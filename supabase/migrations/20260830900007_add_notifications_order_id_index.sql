-- RECOVERED MIGRATION -- reconstructed 2026-09-18 via live introspection
-- (pg_indexes against the linked project, read-only). Never committed to
-- this repo before.
--
-- CERTAINTY: high. Single, self-descriptive index whose name matches this
-- migration's name exactly.

create index if not exists notifications_order_id_idx on public.notifications (order_id);
