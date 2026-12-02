-- Mesa Lista: esquema, permisos y RPC para pedidos del menú digital.
-- Ejecuta este archivo completo en Supabase → SQL Editor.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  description text not null default '',
  price numeric(10, 2) not null check (price >= 0),
  category text not null default 'Platos fuertes',
  image_url text,
  is_available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  code text not null unique check (char_length(code) between 1 and 100),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.restaurant_profile (
  id boolean primary key default true check (id),
  restaurant_name text not null default 'la mesa',
  location_label text not null default 'TRINIDAD · 18 DE NOVIEMBRE',
  logo_url text not null default '',
  hero_eyebrow text not null default 'BUENOS INGREDIENTES, BUENOS MOMENTOS',
  hero_title text not null default E'Una buena comida\nempieza aquí.',
  hero_description text not null default 'Sabores honestos, ingredientes frescos y un menú pensado para disfrutar sin prisa.',
  hero_cta_text text not null default 'Explorar el menú',
  hero_image_url text not null default 'https://images.unsplash.com/photo-1476224203421-9ac39bcb3327?auto=format&fit=crop&w=1400&q=90',
  hero_image_caption text not null default 'De la cocina',
  hero_image_detail text not null default 'a tu mesa',
  hero_badge_top text not null default 'Fresco',
  hero_badge_bottom text not null default 'local',
  hero_meta_title text not null default 'Hecho con cariño',
  hero_meta_detail text not null default 'y productos locales',
  hero_open_label text not null default 'Abierto hoy',
  menu_eyebrow text not null default 'HECHO AL MOMENTO',
  menu_title text not null default 'Encuentra tu favorito',
  menu_description text not null default 'Elige algo rico. Nosotros nos encargamos del resto.',
  prep_title text not null default 'Preparado al pedir',
  prep_description text not null default 'Tiempo estimado: 20–30 min',
  about_eyebrow text not null default 'NUESTRA COCINA',
  about_title text not null default 'Acerca de nuestra cocina',
  about_text text not null default 'Pronto compartiremos aquí la historia, los sabores y los momentos que hacen especial a nuestro restaurante.' check (char_length(about_text) <= 3000),
  about_caption text not null default 'Preparado para disfrutar en la mesa.',
  gallery_urls text[] not null default '{}'::text[],
  highlights jsonb not null default '[{"title":"Ingredientes frescos","detail":"Elegidos cada día"},{"title":"Cocina con cariño","detail":"Hecho al momento"},{"title":"Compra sin sorpresas","detail":"Tu cuenta siempre visible"}]'::jsonb,
  footer_text text not null default 'Un buen momento empieza en la mesa.',
  updated_at timestamptz not null default now()
);

alter table public.restaurant_profile
  add column if not exists restaurant_name text not null default 'la mesa',
  add column if not exists location_label text not null default 'TRINIDAD · 18 DE NOVIEMBRE',
  add column if not exists logo_url text not null default '',
  add column if not exists hero_eyebrow text not null default 'BUENOS INGREDIENTES, BUENOS MOMENTOS',
  add column if not exists hero_title text not null default E'Una buena comida\nempieza aquí.',
  add column if not exists hero_description text not null default 'Sabores honestos, ingredientes frescos y un menú pensado para disfrutar sin prisa.',
  add column if not exists hero_cta_text text not null default 'Explorar el menú',
  add column if not exists hero_image_url text not null default 'https://images.unsplash.com/photo-1476224203421-9ac39bcb3327?auto=format&fit=crop&w=1400&q=90',
  add column if not exists hero_image_caption text not null default 'De la cocina',
  add column if not exists hero_image_detail text not null default 'a tu mesa',
  add column if not exists hero_badge_top text not null default 'Fresco',
  add column if not exists hero_badge_bottom text not null default 'local',
  add column if not exists hero_meta_title text not null default 'Hecho con cariño',
  add column if not exists hero_meta_detail text not null default 'y productos locales',
  add column if not exists hero_open_label text not null default 'Abierto hoy',
  add column if not exists menu_eyebrow text not null default 'HECHO AL MOMENTO',
  add column if not exists menu_title text not null default 'Encuentra tu favorito',
  add column if not exists menu_description text not null default 'Elige algo rico. Nosotros nos encargamos del resto.',
  add column if not exists prep_title text not null default 'Preparado al pedir',
  add column if not exists prep_description text not null default 'Tiempo estimado: 20–30 min',
  add column if not exists about_eyebrow text not null default 'NUESTRA COCINA',
  add column if not exists about_title text not null default 'Acerca de nuestra cocina',
  add column if not exists about_caption text not null default 'Preparado para disfrutar en la mesa.',
  add column if not exists highlights jsonb not null default '[{"title":"Ingredientes frescos","detail":"Elegidos cada día"},{"title":"Cocina con cariño","detail":"Hecho al momento"},{"title":"Compra sin sorpresas","detail":"Tu cuenta siempre visible"}]'::jsonb,
  add column if not exists footer_text text not null default 'Un buen momento empieza en la mesa.';

alter table public.restaurant_profile alter column about_text set default 'Pronto compartiremos aquí la historia, los sabores y los momentos que hacen especial a nuestro restaurante.';
update public.restaurant_profile
set about_text = 'Pronto compartiremos aquí la historia, los sabores y los momentos que hacen especial a nuestro restaurante.'
where id is true and about_text = '';

insert into public.restaurant_profile (id) values (true)
on conflict (id) do nothing;

-- La cuenta se crea en Supabase Auth y se habilita aquí de forma explícita.
-- No se concede acceso directo de lectura o escritura a esta tabla.
create table if not exists public.staff_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  table_id uuid not null references public.restaurant_tables(id) on delete restrict,
  guest_token uuid not null,
  status text not null default 'pendiente'
    check (status in ('pendiente', 'preparando', 'servido', 'pagado', 'cancelado')),
  total numeric(10, 2) not null default 0 check (total >= 0),
  note text check (note is null or char_length(note) <= 240),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  unit_price numeric(10, 2) not null check (unit_price >= 0),
  quantity integer not null check (quantity between 1 and 20),
  subtotal numeric(10, 2) not null check (subtotal >= 0),
  created_at timestamptz not null default now()
);

create index if not exists orders_table_created_idx on public.orders (table_id, created_at desc);
create index if not exists orders_guest_table_idx on public.orders (guest_token, table_id, created_at desc);
create index if not exists order_items_order_idx on public.order_items (order_id);
create index if not exists products_menu_order_idx on public.products (is_available, sort_order, name);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := pg_catalog.now();
  return new;
end;
$$;

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at before update on public.products
  for each row execute function public.set_updated_at();
drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at before update on public.orders
  for each row execute function public.set_updated_at();
drop trigger if exists restaurant_profile_set_updated_at on public.restaurant_profile;
create trigger restaurant_profile_set_updated_at before update on public.restaurant_profile
  for each row execute function public.set_updated_at();

alter table public.products enable row level security;
alter table public.restaurant_tables enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.staff_members enable row level security;
alter table public.restaurant_profile enable row level security;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.staff_members as staff
    where staff.user_id = (select auth.uid())
  );
$$;
revoke all on function public.is_staff() from public;
grant execute on function public.is_staff() to authenticated;

drop policy if exists "Public can read available products" on public.products;
create policy "Public can read available products"
  on public.products for select to anon using (is_available = true);
drop policy if exists "Authenticated staff can manage products" on public.products;
create policy "Authenticated staff can manage products"
  on public.products for all to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists "Public can read active tables" on public.restaurant_tables;
create policy "Public can read active tables"
  on public.restaurant_tables for select to anon using (is_active = true);
drop policy if exists "Authenticated staff can manage tables" on public.restaurant_tables;
create policy "Authenticated staff can manage tables"
  on public.restaurant_tables for all to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists "Public can read restaurant profile" on public.restaurant_profile;
create policy "Public can read restaurant profile"
  on public.restaurant_profile for select to anon using (true);
drop policy if exists "Authenticated staff can manage restaurant profile" on public.restaurant_profile;
create policy "Authenticated staff can manage restaurant profile"
  on public.restaurant_profile for all to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists "Authenticated staff can read orders" on public.orders;
create policy "Authenticated staff can read orders"
  on public.orders for select to authenticated using (public.is_staff());
drop policy if exists "Authenticated staff can update orders" on public.orders;
create policy "Authenticated staff can update orders"
  on public.orders for update to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists "Authenticated staff can read order items" on public.order_items;
create policy "Authenticated staff can read order items"
  on public.order_items for select to authenticated using (public.is_staff());

grant select on public.products, public.restaurant_tables to anon;
grant select on public.restaurant_profile to anon;
grant select, insert, update, delete on public.products, public.restaurant_tables to authenticated;
grant select, insert, update, delete on public.restaurant_profile to authenticated;
grant select on public.orders, public.order_items to authenticated;
grant update (status, updated_at) on public.orders to authenticated;

-- Depósito público para mostrar las fotos de los platos en el menú.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'dish-images',
  'dish-images',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Lectura pública de fotos de platos" on storage.objects;
create policy "Lectura pública de fotos de platos"
  on storage.objects for select to anon, authenticated
  using (bucket_id = 'dish-images');

drop policy if exists "Administrador sube fotos de platos" on storage.objects;
create policy "Administrador sube fotos de platos"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'dish-images' and public.is_staff());

drop policy if exists "Administrador reemplaza fotos de platos" on storage.objects;
create policy "Administrador reemplaza fotos de platos"
  on storage.objects for update to authenticated
  using (bucket_id = 'dish-images' and public.is_staff())
  with check (bucket_id = 'dish-images' and public.is_staff());

drop policy if exists "Administrador elimina fotos de platos" on storage.objects;
create policy "Administrador elimina fotos de platos"
  on storage.objects for delete to authenticated
  using (bucket_id = 'dish-images' and public.is_staff());

create or replace function public.create_guest_order(
  p_table_code text,
  p_guest_token uuid,
  p_items jsonb,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_table_id uuid;
  v_order_id uuid;
  v_input jsonb;
  v_product_id uuid;
  v_product_name text;
  v_unit_price numeric(10, 2);
  v_quantity integer;
  v_total numeric(10, 2) := 0;
  v_lines jsonb := '[]'::jsonb;
  v_line jsonb;
begin
  if p_guest_token is null then
    raise exception 'A guest token is required';
  end if;
  if pg_catalog.jsonb_typeof(p_items) is distinct from 'array'
     or pg_catalog.jsonb_array_length(p_items) < 1
     or pg_catalog.jsonb_array_length(p_items) > 30 then
    raise exception 'The order must contain between 1 and 30 items';
  end if;

  select t.id into v_table_id
    from public.restaurant_tables as t
    where t.code = p_table_code and t.is_active = true;
  if v_table_id is null then
    raise exception 'This table is not available';
  end if;

  for v_input in select entry.value from pg_catalog.jsonb_array_elements(p_items) as entry(value)
  loop
    v_product_id := (v_input ->> 'product_id')::uuid;
    v_quantity := (v_input ->> 'quantity')::integer;
    if v_quantity < 1 or v_quantity > 20 then
      raise exception 'Item quantity must be between 1 and 20';
    end if;
    select p.name, p.price into v_product_name, v_unit_price
      from public.products as p
      where p.id = v_product_id and p.is_available = true;
    if v_unit_price is null then
      raise exception 'A selected product is no longer available';
    end if;
    v_total := v_total + (v_unit_price * v_quantity);
    v_lines := v_lines || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'product_id', v_product_id,
      'product_name', v_product_name,
      'unit_price', v_unit_price,
      'quantity', v_quantity
    ));
  end loop;

  insert into public.orders (table_id, guest_token, total, note)
    values (v_table_id, p_guest_token, v_total, nullif(pg_catalog.btrim(p_note), ''))
    returning id into v_order_id;

  for v_line in select entry.value from pg_catalog.jsonb_array_elements(v_lines) as entry(value)
  loop
    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity, subtotal)
      values (
        v_order_id,
        (v_line ->> 'product_id')::uuid,
        v_line ->> 'product_name',
        (v_line ->> 'unit_price')::numeric,
        (v_line ->> 'quantity')::integer,
        ((v_line ->> 'unit_price')::numeric * (v_line ->> 'quantity')::integer)
      );
  end loop;

  return pg_catalog.jsonb_build_object('id', v_order_id, 'total', v_total);
end;
$$;

create or replace function public.get_guest_account(p_table_code text, p_guest_token uuid)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select coalesce(
    pg_catalog.jsonb_agg(account.order_data order by account.created_at desc),
    '[]'::jsonb
  )
  from (
    select
      o.created_at,
      pg_catalog.jsonb_build_object(
        'id', o.id,
        'table_id', o.table_id,
        'status', o.status,
        'total', o.total,
        'note', o.note,
        'created_at', o.created_at,
        'items', (
          select coalesce(
            pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
              'id', i.id,
              'product_id', i.product_id,
              'product_name', i.product_name,
              'unit_price', i.unit_price,
              'quantity', i.quantity,
              'subtotal', i.subtotal
            ) order by i.created_at),
            '[]'::jsonb
          )
          from public.order_items as i
          where i.order_id = o.id
        )
      ) as order_data
    from public.orders as o
    join public.restaurant_tables as t on t.id = o.table_id
    where t.code = p_table_code and o.guest_token = p_guest_token
  ) as account;
$$;

revoke all on function public.create_guest_order(text, uuid, jsonb, text) from public;
revoke all on function public.get_guest_account(text, uuid) from public;
grant execute on function public.create_guest_order(text, uuid, jsonb, text) to anon, authenticated;
grant execute on function public.get_guest_account(text, uuid) to anon, authenticated;
