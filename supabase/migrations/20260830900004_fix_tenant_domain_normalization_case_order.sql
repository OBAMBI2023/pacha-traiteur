-- RECOVERED MIGRATION -- reconstructed 2026-09-18 via live introspection
-- (pg_get_functiondef against the linked project, read-only). Never
-- committed to this repo before.
--
-- CERTAINTY: high. The only later migration touching this function
-- (20260910214002_harden_normalize_tenant_domain_search_path.sql) says
-- explicitly in its own header that it "does not touch its business logic"
-- -- only adding an explicit search_path. So the body below (proven live
-- today) is exactly this migration's business-logic fix, undisturbed since.

create or replace function public.normalize_tenant_domain()
returns trigger
language plpgsql
as $function$
begin
  new.domain := regexp_replace(regexp_replace(lower(trim(new.domain)), '^https?://', ''), '/+$', '');
  return new;
end;
$function$;
