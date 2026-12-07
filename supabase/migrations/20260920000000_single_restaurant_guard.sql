-- Single-restaurant installation (Pacha traiteur): no multi-tenant, no commission.
create or replace function public.guard_single_restaurant()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (select 1 from public.restaurants) then
    raise exception 'This installation serves a single restaurant';
  end if;
  return new;
end;
$$;

create trigger restaurants_single_restaurant_guard
  before insert on public.restaurants
  for each row execute function public.guard_single_restaurant();

update public.restaurant_settings set commission_rate = 0 where commission_rate <> 0;
alter table public.restaurant_settings
  add constraint restaurant_settings_no_commission check (commission_rate = 0);
