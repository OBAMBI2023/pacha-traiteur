-- RECOVERED MIGRATION -- reconstructed 2026-09-18 via live introspection
-- (information_schema.columns, pg_constraint, pg_indexes, pg_policies,
-- pg_trigger, pg_get_functiondef against the linked project, read-only).
-- Never committed to this repo before.
--
-- CERTAINTY: high. No later migration in this repo (local or remote-only)
-- references tenant_business_hours or tenant_business_exceptions by name,
-- so nothing is known to have altered these two tables/functions since
-- this migration created them -- what's live today should be exactly what
-- this migration produced.

create table public.tenant_business_hours (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  day_of_week smallint not null check (day_of_week >= 0 and day_of_week <= 6),
  is_open boolean not null default true,
  opening_time time,
  closing_time time,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenant_business_hours_times_check check (
    (is_open and opening_time is not null and closing_time is not null)
    or (not is_open and opening_time is null and closing_time is null)
  )
);

create index tenant_business_hours_restaurant_day_idx on public.tenant_business_hours (restaurant_id, day_of_week);

alter table public.tenant_business_hours enable row level security;

create policy business_hours_select_members on public.tenant_business_hours
  for select to authenticated
  using (public.has_restaurant_access(restaurant_id));

create policy business_hours_manage_owner_manager on public.tenant_business_hours
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner'::public.restaurant_role, 'manager'::public.restaurant_role]))
  with check (public.has_restaurant_role(restaurant_id, array['owner'::public.restaurant_role, 'manager'::public.restaurant_role]));

create or replace function public.validate_business_hours_slot()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_start int;
  v_end int;
  v_conflict record;
  v_c_start int;
  v_c_end int;
begin
  if new.is_open then
    v_start := extract(hour from new.opening_time)::int * 60 + extract(minute from new.opening_time)::int;
    v_end := extract(hour from new.closing_time)::int * 60 + extract(minute from new.closing_time)::int;
    if v_end <= v_start then
      v_end := v_end + 1440;
    end if;

    for v_conflict in
      select opening_time, closing_time
      from public.tenant_business_hours
      where restaurant_id = new.restaurant_id
        and day_of_week = new.day_of_week
        and is_open = true
        and id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
    loop
      v_c_start := extract(hour from v_conflict.opening_time)::int * 60 + extract(minute from v_conflict.opening_time)::int;
      v_c_end := extract(hour from v_conflict.closing_time)::int * 60 + extract(minute from v_conflict.closing_time)::int;
      if v_c_end <= v_c_start then
        v_c_end := v_c_end + 1440;
      end if;
      if v_start < v_c_end and v_c_start < v_end then
        raise exception 'Ce créneau chevauche un créneau existant pour ce jour';
      end if;
    end loop;
  end if;

  new.updated_at := now();
  return new;
end;
$function$;

create trigger tenant_business_hours_validate
  before insert or update on public.tenant_business_hours
  for each row execute function public.validate_business_hours_slot();

create table public.tenant_business_exceptions (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  date date not null,
  end_date date,
  is_open boolean not null,
  opening_time time,
  closing_time time,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint tenant_business_exceptions_times_check check (
    (is_open and opening_time is not null and closing_time is not null)
    or (not is_open and opening_time is null and closing_time is null)
  ),
  constraint tenant_business_exceptions_end_date_check check (end_date is null or end_date >= date)
);

create index tenant_business_exceptions_restaurant_date_idx on public.tenant_business_exceptions (restaurant_id, date);

alter table public.tenant_business_exceptions enable row level security;

create policy business_exceptions_select_members on public.tenant_business_exceptions
  for select to authenticated
  using (public.has_restaurant_access(restaurant_id));

create policy business_exceptions_manage_owner_manager on public.tenant_business_exceptions
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner'::public.restaurant_role, 'manager'::public.restaurant_role]))
  with check (public.has_restaurant_role(restaurant_id, array['owner'::public.restaurant_role, 'manager'::public.restaurant_role]));

create or replace function public.touch_business_exception_updated_at()
returns trigger
language plpgsql
security definer
set search_path to ''
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

create trigger tenant_business_exceptions_touch
  before update on public.tenant_business_exceptions
  for each row execute function public.touch_business_exception_updated_at();
