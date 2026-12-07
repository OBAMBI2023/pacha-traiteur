-- RECOVERED MIGRATION -- reconstructed 2026-09-18 via live introspection
-- (pg_constraint against the linked project, read-only). Never committed
-- to this repo before.
--
-- CERTAINTY: medium-high. The live constraint's full value list is
-- provable exactly; the "old" list before this migration is inferred by
-- removing 'reminder' (the one value this migration's name says it added),
-- matching the identical drop-then-add-with-one-more-value shape already
-- used elsewhere in this repo for enum-like CHECK constraints (see
-- notify_restaurant_new_order's NEW_ORDER addition to notification_events).
-- Nothing later touches marketing_campaigns.objective again.

alter table public.marketing_campaigns drop constraint marketing_campaigns_objective_check;
alter table public.marketing_campaigns add constraint marketing_campaigns_objective_check
  check (objective = any (array['reactivation', 'vip', 'new_customer', 'promotion', 'menu', 'loyalty', 'reminder']));
