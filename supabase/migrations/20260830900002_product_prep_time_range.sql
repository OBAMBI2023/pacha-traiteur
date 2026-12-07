-- RECOVERED MIGRATION -- reconstructed 2026-09-18 via live introspection
-- (information_schema.columns + pg_constraint against the linked project,
-- read-only). Never committed to this repo before.
--
-- CERTAINTY: high. Adds the "max" half of the range alongside the existing
-- prep_time_minutes (added earlier by product_preparation_time.sql) --
-- nothing else touches these columns again.

alter table public.restaurant_products
  add column if not exists prep_time_minutes_max integer
    check (prep_time_minutes_max is null or (prep_time_minutes_max >= 1 and prep_time_minutes_max <= 240));

alter table public.restaurant_products
  add constraint restaurant_products_prep_time_range_check
  check (prep_time_minutes_max is null or prep_time_minutes is null or prep_time_minutes_max >= prep_time_minutes);
