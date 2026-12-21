-- ============================================================================
-- PideYa — Esquema de Base de Datos para Supabase (PostgreSQL)
-- Ejecuta este archivo completo en el SQL Editor de tu proyecto Supabase.
-- ============================================================================

-- Extensiones útiles
create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABLA: categories
-- ----------------------------------------------------------------------------
create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  display_order int not null default 0,
  created_at timestamptz not null default now()
);

-- ----------------------------------------------------------------------------
-- 2. TABLA: products
-- ----------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.categories(id) on delete cascade,
  name text not null,
  description text not null default '',
  price numeric(12, 0) not null check (price >= 0),
  image_url text not null default '',
  is_available boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_products_category_id on public.products(category_id);

-- ----------------------------------------------------------------------------
-- 3. TABLA: orders
-- ----------------------------------------------------------------------------
create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number integer generated always as identity (start with 101 increment by 1) unique not null,
  customer_name text not null,
  customer_phone text not null,
  delivery_type text not null check (delivery_type in ('domicilio', 'recoger', 'mesa')),
  address text,
  table_number text null,
  order_source text not null default 'web' check (order_source in ('web', 'pos_local')),
  payment_method text not null check (payment_method in ('efectivo', 'nequi', 'daviplata', 'transferencia')),
  delivery_fee numeric(12, 0) not null default 0,
  total_amount numeric(12, 0) not null check (total_amount >= 0),
  status text not null default 'pendiente' check (status in ('pendiente', 'preparando', 'entregado', 'cancelado')),
  is_paid boolean not null default false,
  paid_at timestamptz null,
  created_at timestamptz not null default now()
);

create index if not exists idx_orders_created_at on public.orders(created_at desc);
create index if not exists idx_orders_status on public.orders(status);
create index if not exists idx_orders_paid_at on public.orders(paid_at) where is_paid = true;

-- ----------------------------------------------------------------------------
-- 4. TABLA: order_items
-- ----------------------------------------------------------------------------
create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity int not null check (quantity > 0),
  unit_price numeric(12, 0) not null check (unit_price >= 0),
  notes text,
  selected_addons jsonb not null default '[]'::jsonb
);

create index if not exists idx_order_items_order_id on public.order_items(order_id);

-- ----------------------------------------------------------------------------
-- 5. TABLA: store_settings (fila única id = 1)
-- ----------------------------------------------------------------------------
create table if not exists public.store_settings (
  id int primary key default 1 check (id = 1),
  store_name text not null default 'PideYa Grill',
  store_tagline text not null default 'Sabor directo de la plancha a tu casa',
  store_address text not null default 'Calle 100 # 45-20, Barrio Centro',
  opening_hours text not null default 'Lun - Dom: 5:00 PM - 11:30 PM',
  whatsapp_number text not null default '573001234567',
  delivery_fee numeric(12, 0) not null default 4000,
  is_open boolean not null default true
);

-- ----------------------------------------------------------------------------
-- 6. ROW LEVEL SECURITY (RNF-03)
-- Cualquiera puede leer catálogo/configuración y crear pedidos;
-- SOLO administradores autenticados pueden modificar el catálogo o leer el historial.
-- ----------------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.store_settings enable row level security;

-- Categorías
drop policy if exists "Public can read categories" on public.categories;
create policy "Public can read categories"
  on public.categories for select using (true);

drop policy if exists "Admin can manage categories" on public.categories;
create policy "Admin can manage categories"
  on public.categories for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- Productos
drop policy if exists "Public can read products" on public.products;
create policy "Public can read products"
  on public.products for select using (true);

drop policy if exists "Admin can manage products" on public.products;
create policy "Admin can manage products"
  on public.products for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- Configuración del negocio
drop policy if exists "Public can read store settings" on public.store_settings;
create policy "Public can read store settings"
  on public.store_settings for select using (true);

drop policy if exists "Admin can update store settings" on public.store_settings;
create policy "Admin can update store settings"
  on public.store_settings for all
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- Pedidos (público solo inserta vía RPC o INSERT; admin lee y actualiza)
drop policy if exists "Public can insert orders" on public.orders;
create policy "Public can insert orders"
  on public.orders for insert with check (true);

drop policy if exists "Admin can read orders" on public.orders;
create policy "Admin can read orders"
  on public.orders for select using (auth.role() = 'authenticated');

drop policy if exists "Admin can update orders" on public.orders;
create policy "Admin can update orders"
  on public.orders for update
  using (auth.role() = 'authenticated')
  with check (auth.role() = 'authenticated');

-- Detalle de pedidos
drop policy if exists "Public can insert order_items" on public.order_items;
create policy "Public can insert order_items"
  on public.order_items for insert with check (true);

drop policy if exists "Admin can read order_items" on public.order_items;
create policy "Admin can read order_items"
  on public.order_items for select using (auth.role() = 'authenticated');

-- ----------------------------------------------------------------------------
-- 7. RPC SEGURA PARA CREAR PEDIDOS (devuelve order_number sin exponer SELECT)
-- ----------------------------------------------------------------------------
create or replace function public.create_order_with_items(
  p_customer_name text,
  p_customer_phone text,
  p_delivery_type text,
  p_address text,
  p_payment_method text,
  p_delivery_fee numeric,
  p_total_amount numeric,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order_id uuid;
  v_order_number int;
  v_created_at timestamptz;
  v_item jsonb;
begin
  insert into public.orders (
    customer_name,
    customer_phone,
    delivery_type,
    address,
    payment_method,
    delivery_fee,
    total_amount,
    status
  )
  values (
    p_customer_name,
    p_customer_phone,
    p_delivery_type,
    nullif(trim(coalesce(p_address, '')), ''),
    p_payment_method,
    coalesce(p_delivery_fee, 0),
    p_total_amount,
    'pendiente'
  )
  returning id, order_number, created_at
  into v_order_id, v_order_number, v_created_at;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    insert into public.order_items (
      order_id,
      product_id,
      product_name,
      quantity,
      unit_price,
      notes
    )
    values (
      v_order_id,
      nullif(v_item->>'product_id', '')::uuid,
      v_item->>'product_name',
      (v_item->>'quantity')::int,
      (v_item->>'unit_price')::numeric,
      nullif(trim(coalesce(v_item->>'notes', '')), '')
    );
  end loop;

  return jsonb_build_object(
    'id', v_order_id,
    'order_number', v_order_number,
    'created_at', v_created_at
  );
end;
$$;

grant execute on function public.create_order_with_items to anon, authenticated;

-- ----------------------------------------------------------------------------
-- 8. SUPABASE STORAGE: bucket público para fotos del menú
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images"
  on storage.objects for select
  using (bucket_id = 'product-images');

drop policy if exists "Admin can upload product images" on storage.objects;
create policy "Admin can upload product images"
  on storage.objects for insert
  with check (bucket_id = 'product-images' and auth.role() = 'authenticated');

drop policy if exists "Admin can update product images" on storage.objects;
create policy "Admin can update product images"
  on storage.objects for update
  using (bucket_id = 'product-images' and auth.role() = 'authenticated');

drop policy if exists "Admin can delete product images" on storage.objects;
create policy "Admin can delete product images"
  on storage.objects for delete
  using (bucket_id = 'product-images' and auth.role() = 'authenticated');

-- ----------------------------------------------------------------------------
-- 9. DATOS SEMILLA INICIALES (opcional para arrancar rápido)
-- ----------------------------------------------------------------------------
insert into public.store_settings (
  id, store_name, store_tagline, store_address, opening_hours, whatsapp_number, delivery_fee, is_open
)
values (
  1,
  'PideYa Grill',
  'Hamburguesas, perros y salchipapas directo de la plancha',
  'Calle 100 # 45-20, Barrio Centro',
  'Lun - Dom: 5:00 PM - 11:30 PM',
  '573001234567',
  4000,
  true
)
on conflict (id) do nothing;

do $$
declare
  c_burgers uuid;
  c_perros uuid;
  c_salchi uuid;
  c_picadas uuid;
  c_bebidas uuid;
  c_adiciones uuid;
begin
  if not exists (select 1 from public.categories) then
    insert into public.categories (name, display_order) values ('Hamburguesas', 1) returning id into c_burgers;
    insert into public.categories (name, display_order) values ('Perros Calientes', 2) returning id into c_perros;
    insert into public.categories (name, display_order) values ('Salchipapas', 3) returning id into c_salchi;
    insert into public.categories (name, display_order) values ('Picadas', 4) returning id into c_picadas;
    insert into public.categories (name, display_order) values ('Bebidas', 5) returning id into c_bebidas;
    insert into public.categories (name, display_order) values ('Adiciones', 6) returning id into c_adiciones;

    insert into public.products (category_id, name, description, price, image_url, is_available) values
      (c_burgers, 'Hamburguesa Especial', '150g de carne artesanal a la plancha, queso cheddar fundido, tocineta ahumada, cebolla caramelizada, lechuga, tomate y salsa de la casa en pan brioche.', 18000, '/images/hamburguesa-especial.jpg', true),
      (c_burgers, 'Hamburguesa Doble Plancha', 'Doble carne artesanal (300g), doble queso cheddar, tocineta crocante, pepinillos y salsa tártara artesanal.', 25000, '/images/hamburguesa-especial.jpg', true),
      (c_perros, 'Perro Caliente Especial', 'Salchicha americana a la plancha, queso mozzarella fundido, tocineta picada, papita ripio, cebolla picada y salsas de la casa.', 14000, '/images/perro-caliente.jpg', true),
      (c_salchi, 'Salchipapa Gratinada', 'Papas a la francesa crocantes, salchicha ranchera salteada, queso gratinado, trocitos de tocineta y pollo desmechado con salsas.', 22000, '/images/salchipapa-gratinada.jpg', true),
      (c_picadas, 'Picada Plancha x2', 'Res a la plancha, chorizo santarrosano, chicharrón crocante, papas a la francesa, patacones y cascos de limón.', 36000, '/images/picada-plancha.jpg', true),
      (c_bebidas, 'Gaseosa Personal 400ml', 'Bien fría (Coca-Cola, Premio, Sprite o Colombiana). Indica el sabor en las notas.', 4000, '/images/bebida-fria.jpg', true),
      (c_bebidas, 'Limonada Natural con Hierbabuena', 'Preparada al instante con hielo frappé y limones frescos.', 6500, '/images/bebida-fria.jpg', true),
      (c_adiciones, 'Papas con Cheddar y Tocineta', 'Porción generosa de papas crocantes bañadas en salsa cheddar caliente y tocineta crocante.', 11000, '/images/papas-tocineta.jpg', true);
  end if;
end $$;
