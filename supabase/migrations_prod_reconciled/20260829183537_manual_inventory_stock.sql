-- RECOVERED MIGRATION -- reconstructed 2026-09-18 via live introspection
-- (information_schema.columns, pg_constraint, pg_indexes, pg_policies,
-- pg_trigger, pg_get_functiondef against the linked project, read-only).
-- Never committed to this repo before.
--
-- CERTAINTY: high for the tables/constraints/indexes/RLS/trigger wiring and
-- all 6 function bodies below (nothing else in this repo's history touches
-- inventory/inventory_movements again, and these read as a single coherent
-- feature). Deliberately EXCLUDES any explicit GRANT/REVOKE statement: two
-- follow-up migrations applied minutes later the same day
-- (inventory_function_grants_fix, inventory_trigger_fn_revoke_public) exist
-- in schema_migrations specifically to lock down the default PUBLIC execute
-- grant Postgres implicitly gives every new function -- exactly the same
-- pattern already seen elsewhere in this repo (lockdown_promo_code_trigger_
-- functions, lockdown_organizations_trigger_fn, lockdown_remaining_trigger_
-- functions). Those two follow-ups are NOT reconstructed as separate files:
-- the current live grants prove what the *combined* end state is, but not
-- which exact statement belonged to which of the two -- see this session's
-- final report.

create table public.inventory (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  product_id uuid not null references public.restaurant_products(id) on delete cascade,
  quantity integer not null default 0 check (quantity >= 0),
  alert_threshold integer not null default 0 check (alert_threshold >= 0),
  tracking_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inventory_restaurant_product_unique unique (restaurant_id, product_id)
);

create trigger inventory_set_updated_at
  before update on public.inventory
  for each row execute function public.set_updated_at();

alter table public.inventory enable row level security;

create policy inventory_select_members on public.inventory
  for select
  using (public.has_restaurant_access(restaurant_id));

create policy inventory_manage_owner_manager on public.inventory
  for all
  using (public.has_restaurant_role(restaurant_id, array['owner'::public.restaurant_role, 'manager'::public.restaurant_role]))
  with check (public.has_restaurant_role(restaurant_id, array['owner'::public.restaurant_role, 'manager'::public.restaurant_role]));

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  product_id uuid not null references public.restaurant_products(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  quantity integer not null,
  movement_type text not null check (movement_type in ('IN', 'OUT', 'ADJUSTMENT')),
  reason text,
  note text,
  created_by uuid references public.profiles(id),
  created_by_name text,
  created_at timestamptz not null default now(),
  constraint inventory_movements_quantity_sign_check check (
    (movement_type in ('IN', 'OUT') and quantity > 0) or (movement_type = 'ADJUSTMENT')
  )
);

alter table public.inventory_movements enable row level security;

create policy inventory_movements_select_members on public.inventory_movements
  for select
  using (public.has_restaurant_access(restaurant_id));

create policy inventory_movements_insert_owner_manager on public.inventory_movements
  for insert
  with check (public.has_restaurant_role(restaurant_id, array['owner'::public.restaurant_role, 'manager'::public.restaurant_role]));

create or replace function public.sync_product_availability_from_inventory()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.tracking_enabled then
    update public.restaurant_products
      set is_available = (new.quantity > 0)
      where id = new.product_id;
  end if;
  return new;
end;
$function$;

create trigger inventory_sync_product_availability
  after insert or update of quantity, tracking_enabled on public.inventory
  for each row execute function public.sync_product_availability_from_inventory();

create or replace function public.set_inventory_tracking(
  p_restaurant_id uuid, p_product_id uuid, p_enabled boolean,
  p_initial_quantity integer default 0, p_alert_threshold integer default 0
) returns public.inventory
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_existing public.inventory;
  v_row public.inventory;
  v_actor_name text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if not public.has_restaurant_role(p_restaurant_id, array['owner', 'manager']::restaurant_role[]) then
    raise exception 'Forbidden';
  end if;
  if not exists (
    select 1 from public.restaurant_products
    where id = p_product_id and restaurant_id = p_restaurant_id
  ) then
    raise exception 'Produit introuvable pour ce restaurant';
  end if;
  if p_initial_quantity < 0 then
    raise exception 'La quantité initiale ne peut pas être négative';
  end if;
  if p_alert_threshold < 0 then
    raise exception 'Le seuil d''alerte ne peut pas être négatif';
  end if;

  select * into v_existing
    from public.inventory
    where restaurant_id = p_restaurant_id and product_id = p_product_id;

  select full_name into v_actor_name from public.profiles where id = auth.uid();

  if v_existing.id is null then
    insert into public.inventory (restaurant_id, product_id, quantity, alert_threshold, tracking_enabled)
    values (p_restaurant_id, p_product_id, p_initial_quantity, p_alert_threshold, p_enabled)
    returning * into v_row;

    if p_enabled and v_row.quantity > 0 then
      insert into public.inventory_movements (
        restaurant_id, product_id, quantity, movement_type, reason, note, created_by, created_by_name
      ) values (
        p_restaurant_id, p_product_id, v_row.quantity, 'ADJUSTMENT', 'initial_stock',
        'Activation du suivi du stock', auth.uid(), v_actor_name
      );
    end if;
  else
    update public.inventory
      set tracking_enabled = p_enabled
      where id = v_existing.id
      returning * into v_row;
  end if;

  return v_row;
end;
$function$;

create or replace function public.set_inventory_alert_threshold(
  p_restaurant_id uuid, p_product_id uuid, p_alert_threshold integer
) returns public.inventory
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_row public.inventory;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if not public.has_restaurant_role(p_restaurant_id, array['owner', 'manager']::restaurant_role[]) then
    raise exception 'Forbidden';
  end if;
  if p_alert_threshold < 0 then
    raise exception 'Le seuil d''alerte ne peut pas être négatif';
  end if;

  update public.inventory
    set alert_threshold = p_alert_threshold
    where restaurant_id = p_restaurant_id and product_id = p_product_id
    returning * into v_row;

  if v_row.id is null then
    raise exception 'Activez d''abord le suivi du stock pour ce produit';
  end if;

  return v_row;
end;
$function$;

create or replace function public.record_inventory_movement(
  p_restaurant_id uuid, p_product_id uuid, p_movement_type text,
  p_value integer, p_reason text, p_note text default null
) returns public.inventory
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_current public.inventory;
  v_new_quantity integer;
  v_movement_quantity integer;
  v_actor_name text;
begin
  if auth.uid() is null then
    raise exception 'Authentication required';
  end if;
  if not public.has_restaurant_role(p_restaurant_id, array['owner', 'manager']::restaurant_role[]) then
    raise exception 'Forbidden';
  end if;
  if p_movement_type not in ('IN', 'OUT', 'ADJUSTMENT') then
    raise exception 'Type de mouvement invalide: %', p_movement_type;
  end if;
  if p_reason is null or btrim(p_reason) = '' then
    raise exception 'Le motif est requis';
  end if;

  select * into v_current
    from public.inventory
    where restaurant_id = p_restaurant_id and product_id = p_product_id
    for update;

  if v_current.id is null then
    raise exception 'Activez d''abord le suivi du stock pour ce produit';
  end if;

  if p_movement_type = 'IN' then
    if p_value <= 0 then
      raise exception 'La quantité doit être supérieure à zéro';
    end if;
    v_new_quantity := v_current.quantity + p_value;
  elsif p_movement_type = 'OUT' then
    if p_value <= 0 then
      raise exception 'La quantité doit être supérieure à zéro';
    end if;
    if v_current.quantity - p_value < 0 then
      raise exception 'Stock insuffisant (disponible: %, demandé: %)', v_current.quantity, p_value;
    end if;
    v_new_quantity := v_current.quantity - p_value;
  else
    if p_value < 0 then
      raise exception 'Le stock ne peut pas être négatif';
    end if;
    v_new_quantity := p_value;
  end if;

  v_movement_quantity := case
    when p_movement_type = 'ADJUSTMENT' then v_new_quantity - v_current.quantity
    else p_value
  end;

  update public.inventory set quantity = v_new_quantity where id = v_current.id;

  if p_movement_type <> 'ADJUSTMENT' or v_movement_quantity <> 0 then
    select full_name into v_actor_name from public.profiles where id = auth.uid();
    insert into public.inventory_movements (
      restaurant_id, product_id, quantity, movement_type, reason, note, created_by, created_by_name
    ) values (
      p_restaurant_id, p_product_id, v_movement_quantity, p_movement_type,
      btrim(p_reason), nullif(btrim(coalesce(p_note, '')), ''), auth.uid(), v_actor_name
    );
  end if;

  select * into v_current from public.inventory where id = v_current.id;
  return v_current;
end;
$function$;

create or replace function public.consume_inventory_for_order(p_order_id uuid, p_restaurant_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_item record;
  v_current public.inventory;
  v_actor_name text;
begin
  select full_name into v_actor_name from public.profiles where id = auth.uid();

  for v_item in
    select oi.product_id, oi.quantity, oi.product_name_snapshot
    from public.order_items oi
    where oi.order_id = p_order_id
  loop
    select * into v_current
      from public.inventory
      where restaurant_id = p_restaurant_id and product_id = v_item.product_id
      for update;

    if v_current.id is not null and v_current.tracking_enabled then
      if v_current.quantity - v_item.quantity < 0 then
        raise exception 'Stock insuffisant pour %: disponible %, requis %',
          v_item.product_name_snapshot, v_current.quantity, v_item.quantity;
      end if;

      update public.inventory set quantity = quantity - v_item.quantity where id = v_current.id;

      insert into public.inventory_movements (
        restaurant_id, product_id, order_id, quantity, movement_type, reason, created_by, created_by_name
      ) values (
        p_restaurant_id, v_item.product_id, p_order_id, v_item.quantity, 'OUT', 'order_confirmed',
        auth.uid(), v_actor_name
      );
    end if;
  end loop;
end;
$function$;

create or replace function public.restore_inventory_for_order(p_order_id uuid, p_restaurant_id uuid)
returns void
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  v_row record;
  v_actor_name text;
begin
  select full_name into v_actor_name from public.profiles where id = auth.uid();

  for v_row in
    select product_id, sum(quantity) as total_qty
    from public.inventory_movements
    where order_id = p_order_id and movement_type = 'OUT' and reason = 'order_confirmed'
    group by product_id
  loop
    update public.inventory
      set quantity = quantity + v_row.total_qty
      where restaurant_id = p_restaurant_id and product_id = v_row.product_id;

    insert into public.inventory_movements (
      restaurant_id, product_id, order_id, quantity, movement_type, reason, created_by, created_by_name
    ) values (
      p_restaurant_id, v_row.product_id, p_order_id, v_row.total_qty, 'IN', 'order_cancelled',
      auth.uid(), v_actor_name
    );
  end loop;
end;
$function$;
