-- 0001: tables. Safe to run once on a fresh Supabase project.
create extension if not exists pgcrypto;

create type public.staff_role as enum ('admin', 'kitchen', 'counter');
create type public.order_status as enum ('new','accepted','preparing','ready','served','completed','cancelled');

create table public.restaurants (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null check (char_length(name) between 1 and 120),
  logo_url text,
  primary_color   text not null default '#1E3D2F' check (primary_color   ~ '^#[0-9a-fA-F]{6}$'),
  secondary_color text not null default '#2F5D46' check (secondary_color ~ '^#[0-9a-fA-F]{6}$'),
  accent_color    text not null default '#C79A3B' check (accent_color    ~ '^#[0-9a-fA-F]{6}$'),
  background_color text not null default '#F3F6F2' check (background_color ~ '^#[0-9a-fA-F]{6}$'),
  text_color      text not null default '#14201A' check (text_color      ~ '^#[0-9a-fA-F]{6}$'),
  welcome_message text not null default '' check (char_length(welcome_message) <= 300),
  contact_phone text check (char_length(contact_phone) <= 40),
  contact_address text check (char_length(contact_address) <= 300),
  opening_hours text check (char_length(opening_hours) <= 300),
  currency text not null default 'INR' check (char_length(currency) = 3),
  tax_percent numeric(5,2) not null default 5 check (tax_percent between 0 and 100),
  service_charge_percent numeric(5,2) not null default 0 check (service_charge_percent between 0 and 100),
  is_open boolean not null default true,
  announcement text check (char_length(announcement) <= 300),
  created_at timestamptz not null default now()
);

create table public.restaurant_tables (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  label text not null check (char_length(label) between 1 and 20 and label ~ '^[A-Za-z0-9_-]+$'),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (restaurant_id, label),
  unique (id, restaurant_id)
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (id, restaurant_id)
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  category_id uuid,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '' check (char_length(description) <= 400),
  price numeric(10,2) not null check (price >= 0 and price <= 100000),
  image_url text,
  is_veg boolean not null default true,
  is_available boolean not null default true,
  is_featured boolean not null default false,
  sort_order int not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  unique (id, restaurant_id),
  -- a dish can only point to a category of the SAME restaurant
  foreign key (category_id, restaurant_id) references public.categories(id, restaurant_id) on delete set null (category_id)
);
create index menu_items_rest_idx on public.menu_items (restaurant_id, category_id);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  table_id uuid,
  table_label text not null,
  order_number int not null,
  request_id uuid not null,              -- protects against duplicate submissions
  status public.order_status not null default 'new',
  subtotal numeric(12,2) not null default 0,
  tax_amount numeric(12,2) not null default 0,
  service_charge numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (restaurant_id, request_id),
  foreign key (table_id, restaurant_id) references public.restaurant_tables(id, restaurant_id) on delete set null (table_id)
);
create index orders_rest_created_idx on public.orders (restaurant_id, created_at desc);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  menu_item_id uuid references public.menu_items(id) on delete set null,
  name_snapshot text not null,           -- price + name frozen at order time
  unit_price numeric(10,2) not null,
  quantity int not null check (quantity between 1 and 50),
  instructions text check (char_length(instructions) <= 200),
  line_total numeric(12,2) not null
);
create index order_items_order_idx on public.order_items (order_id);

create table public.order_status_history (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  from_status public.order_status,
  to_status public.order_status not null,
  changed_by uuid,
  changed_at timestamptz not null default now()
);

create table public.staff_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  restaurant_id uuid not null references public.restaurants(id) on delete cascade,
  role public.staff_role not null,
  display_name text,
  created_at timestamptz not null default now()
);
create index staff_rest_idx on public.staff_profiles (restaurant_id);
