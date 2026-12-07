-- Aligne public.customers sur la forme attendue par create_order et l'admin
-- (full_name, phone normalise, compteurs de commandes).
alter table public.customers rename column name to full_name;
alter table public.customers alter column phone_normalized drop not null;
alter table public.customers add column if not exists orders_count integer not null default 0;
alter table public.customers add column if not exists total_spent numeric not null default 0;
alter table public.customers add column if not exists first_order_at timestamptz;
alter table public.customers add column if not exists last_order_at timestamptz;
create unique index if not exists customers_restaurant_phone_key on public.customers (restaurant_id, phone);
