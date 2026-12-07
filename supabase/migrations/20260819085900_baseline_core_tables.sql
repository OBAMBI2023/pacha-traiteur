-- Reconstructed baseline for the single-restaurant "Pacha traiteur" project.
-- The original SAOVIA schema for these tables was never versioned (it lived
-- only in the old Supabase project), so this file recreates the tables,
-- types and helper functions that later migrations depend on.
-- Columns added by later migrations (next_order_number, lat/lng, favicon_url,
-- theme, SEO, cash collection, etc.) are intentionally NOT created here.

create type public.restaurant_role as enum ('owner', 'manager', 'staff');
create type public.restaurant_status as enum ('trial', 'active', 'suspended', 'archived');
create domain public.membership_status as text
  check (value in ('active', 'invited', 'suspended'));

-- profiles ---------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone text,
  avatar_url text,
  is_super_admin boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_super_admin()
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select coalesce((select p.is_super_admin from public.profiles p where p.id = auth.uid()), false);
$$;

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created_profile
  after insert on auth.users
  for each row execute function public.handle_new_user_profile();

insert into public.profiles (id)
select u.id from auth.users u
on conflict (id) do nothing;

-- restaurants ------------------------------------------------------------
create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  legal_name text,
  slug text not null unique,
  status public.restaurant_status not null default 'active',
  is_public boolean not null default true,
  email text,
  phone text,
  whatsapp_phone text,
  address text,
  commune text,
  city text,
  country_code text not null default 'CI',
  currency text not null default 'XOF',
  timezone text not null default 'Africa/Abidjan',
  logo_url text,
  cover_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- restaurant_memberships ---------------------------------------------------
create table public.restaurant_memberships (
  id uuid not null default gen_random_uuid() unique,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.restaurant_role not null default 'staff',
  status text not null default 'active' check (status in ('active', 'invited', 'suspended')),
  created_at timestamptz not null default now(),
  primary key (restaurant_id, user_id)
);
create index restaurant_memberships_user_id_idx on public.restaurant_memberships (user_id);

-- authorization helpers ------------------------------------------------------
create or replace function public.has_restaurant_access(_restaurant_id uuid)
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select public.is_super_admin() or exists (
    select 1
    from public.restaurant_memberships m
    where m.restaurant_id = _restaurant_id
      and m.user_id = auth.uid()
      and m.status = 'active'
  );
$$;

create or replace function public.has_restaurant_role(_restaurant_id uuid, _roles public.restaurant_role[])
returns boolean
language sql
stable
security definer
set search_path to 'public'
as $$
  select public.is_super_admin() or exists (
    select 1
    from public.restaurant_memberships m
    where m.restaurant_id = _restaurant_id
      and m.user_id = auth.uid()
      and m.status = 'active'
      and m.role = any(_roles)
  );
$$;

-- restaurant_settings --------------------------------------------------------
create table public.restaurant_settings (
  restaurant_id uuid primary key references public.restaurants(id) on delete cascade,
  description text,
  primary_color text,
  opening_hours jsonb not null default '{}'::jsonb,
  social_links jsonb not null default '{}'::jsonb,
  delivery_enabled boolean not null default true,
  pickup_enabled boolean not null default true,
  dine_in_enabled boolean not null default false,
  reservation_enabled boolean not null default false,
  delivery_fee numeric(12,2) not null default 0,
  minimum_order numeric(12,2) not null default 0,
  default_prep_time_minutes integer not null default 20,
  whatsapp_message_template text,
  updated_at timestamptz not null default now()
);

-- restaurant_categories / restaurant_products ----------------------------------
create table public.restaurant_categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  slug text not null,
  name text not null,
  description text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, slug)
);

create table public.restaurant_products (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  category_id uuid references public.restaurant_categories(id) on delete set null,
  sku text,
  slug text not null,
  name text not null,
  subtitle text,
  description text,
  price numeric(12,2) not null default 0 check (price >= 0),
  image_path text,
  is_active boolean not null default true,
  is_available boolean not null default true,
  is_featured boolean not null default false,
  is_daily_menu boolean not null default false,
  prep_time_minutes integer,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, slug)
);
create index restaurant_products_restaurant_idx on public.restaurant_products (restaurant_id, sort_order);
create index restaurant_products_category_idx on public.restaurant_products (category_id);

-- updated_at triggers ----------------------------------------------------------
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger restaurants_set_updated_at before update on public.restaurants
  for each row execute function public.set_updated_at();
create trigger restaurant_settings_set_updated_at before update on public.restaurant_settings
  for each row execute function public.set_updated_at();
create trigger restaurant_categories_set_updated_at before update on public.restaurant_categories
  for each row execute function public.set_updated_at();
create trigger restaurant_products_set_updated_at before update on public.restaurant_products
  for each row execute function public.set_updated_at();

-- grants + RLS ----------------------------------------------------------------
grant select, update (full_name, phone, avatar_url) on public.profiles to authenticated;
grant all on public.profiles to service_role;
grant select on public.restaurants, public.restaurant_settings,
  public.restaurant_categories, public.restaurant_products to anon, authenticated;
grant insert, update, delete on public.restaurants, public.restaurant_settings,
  public.restaurant_categories, public.restaurant_products to authenticated;
grant select on public.restaurant_memberships to authenticated;
grant insert, update, delete on public.restaurant_memberships to authenticated;
grant all on public.restaurants, public.restaurant_settings, public.restaurant_categories,
  public.restaurant_products, public.restaurant_memberships to service_role;

alter table public.profiles enable row level security;
alter table public.restaurants enable row level security;
alter table public.restaurant_memberships enable row level security;
alter table public.restaurant_settings enable row level security;
alter table public.restaurant_categories enable row level security;
alter table public.restaurant_products enable row level security;

create policy profiles_select_own_or_admin on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_super_admin());
create policy profiles_update_own on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

create policy restaurants_select_public on public.restaurants
  for select to anon, authenticated using (is_public and status in ('trial', 'active'));
create policy restaurants_select_members on public.restaurants
  for select to authenticated using (public.has_restaurant_access(id));
create policy restaurants_insert_super_admin on public.restaurants
  for insert to authenticated with check (public.is_super_admin());
create policy restaurants_update_super_admin on public.restaurants
  for update to authenticated using (public.is_super_admin()) with check (public.is_super_admin());
create policy restaurants_delete_super_admin on public.restaurants
  for delete to authenticated using (public.is_super_admin());

create policy memberships_select_own_or_manager on public.restaurant_memberships
  for select to authenticated
  using (user_id = auth.uid() or public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));
create policy memberships_write_owner on public.restaurant_memberships
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner']::public.restaurant_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner']::public.restaurant_role[]));

create policy settings_select_public on public.restaurant_settings
  for select to anon, authenticated using (
    exists (select 1 from public.restaurants r where r.id = restaurant_id and r.is_public and r.status in ('trial', 'active'))
    or public.has_restaurant_access(restaurant_id));
create policy settings_write_owner_manager on public.restaurant_settings
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));

create policy categories_select_public on public.restaurant_categories
  for select to anon, authenticated using (
    (is_active and exists (select 1 from public.restaurants r where r.id = restaurant_id and r.is_public and r.status in ('trial', 'active')))
    or public.has_restaurant_access(restaurant_id));
create policy categories_write_owner_manager on public.restaurant_categories
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));

create policy products_select_public on public.restaurant_products
  for select to anon, authenticated using (
    (is_active and exists (select 1 from public.restaurants r where r.id = restaurant_id and r.is_public and r.status in ('trial', 'active')))
    or public.has_restaurant_access(restaurant_id));
create policy products_write_owner_manager on public.restaurant_products
  for all to authenticated
  using (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]))
  with check (public.has_restaurant_role(restaurant_id, array['owner', 'manager']::public.restaurant_role[]));
