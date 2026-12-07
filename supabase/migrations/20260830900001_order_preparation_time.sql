-- RECOVERED MIGRATION -- reconstructed 2026-09-18 via live introspection
-- (information_schema.columns + pg_constraint against the linked project,
-- read-only). Never committed to this repo before.
--
-- CERTAINTY: high for the column + constraint below (self-contained,
-- nothing else references orders.preparation_minutes again). NOT
-- reconstructed: whatever function/trigger actually SETS this column (most
-- likely inside update_order_status or an equivalent order-status RPC) --
-- that function has been redefined many times since by unrelated
-- migrations, so its current body can't be attributed to this specific
-- migration with any confidence. This distinguishes it from
-- estimated_preparation_minutes, which is a separate, already-recovered
-- column (see product_preparation_time.sql -- a snapshot captured at order
-- creation, not this one, which is the actual elapsed prep duration set
-- later in the order lifecycle).

alter table public.orders
  add column if not exists preparation_minutes integer
    check (preparation_minutes is null or preparation_minutes > 0);
