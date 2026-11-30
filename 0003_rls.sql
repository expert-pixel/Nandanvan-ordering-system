-- 0003: Row Level Security on EVERY table in the public schema.

alter table public.restaurants          enable row level security;
alter table public.restaurant_tables    enable row level security;
alter table public.categories           enable row level security;
alter table public.menu_items           enable row level security;
alter table public.orders               enable row level security;
alter table public.order_items          enable row level security;
alter table public.order_status_history enable row level security;
alter table public.staff_profiles       enable row level security;

-- Table privileges (RLS then decides which rows).
revoke all on all tables in schema public from anon, authenticated;
grant select on public.restaurants, public.restaurant_tables, public.categories, public.menu_items to anon, authenticated;
grant update on public.restaurants to authenticated;
grant insert, update, delete on public.restaurant_tables, public.categories, public.menu_items to authenticated;
grant select on public.orders, public.order_items, public.order_status_history, public.staff_profiles to authenticated;

-- restaurants: public branding is readable; only that restaurant's admin may edit it.
create policy restaurants_read on public.restaurants for select to anon, authenticated using (true);
create policy restaurants_admin_update on public.restaurants for update to authenticated
  using (public.is_admin(id)) with check (public.is_admin(id));

-- restaurant_tables
create policy tables_public_read on public.restaurant_tables for select to anon, authenticated using (is_active);
create policy tables_staff_read on public.restaurant_tables for select to authenticated using (public.is_staff_of(restaurant_id));
create policy tables_admin_insert on public.restaurant_tables for insert to authenticated with check (public.is_admin(restaurant_id));
create policy tables_admin_update on public.restaurant_tables for update to authenticated
  using (public.is_admin(restaurant_id)) with check (public.is_admin(restaurant_id));
create policy tables_admin_delete on public.restaurant_tables for delete to authenticated using (public.is_admin(restaurant_id));

-- categories
create policy categories_read on public.categories for select to anon, authenticated using (true);
create policy categories_admin_insert on public.categories for insert to authenticated with check (public.is_admin(restaurant_id));
create policy categories_admin_update on public.categories for update to authenticated
  using (public.is_admin(restaurant_id)) with check (public.is_admin(restaurant_id));
create policy categories_admin_delete on public.categories for delete to authenticated using (public.is_admin(restaurant_id));

-- menu_items (archived dishes are hidden from everyone; history lives in order_items snapshots)
create policy items_read on public.menu_items for select to anon, authenticated using (archived_at is null);
create policy items_admin_insert on public.menu_items for insert to authenticated with check (public.is_admin(restaurant_id));
create policy items_admin_update on public.menu_items for update to authenticated
  using (public.is_admin(restaurant_id)) with check (public.is_admin(restaurant_id));
create policy items_admin_delete on public.menu_items for delete to authenticated using (public.is_admin(restaurant_id));

-- orders & friends: staff of the same restaurant can READ. Nobody can write directly;
-- writes go through place_order() and set_order_status() only.
create policy orders_staff_read on public.orders for select to authenticated using (public.is_staff_of(restaurant_id));
create policy order_items_staff_read on public.order_items for select to authenticated using (public.is_staff_of(restaurant_id));
create policy history_staff_read on public.order_status_history for select to authenticated using (public.is_staff_of(restaurant_id));

-- staff_profiles: you can read your own row; admins read their restaurant's rows. Writes via add_staff/remove_staff.
create policy staff_read on public.staff_profiles for select to authenticated
  using (user_id = auth.uid() or public.is_admin(restaurant_id));

-- Realtime: broadcast changes (RLS still applies to who receives them)
do $$
declare t text;
begin
  foreach t in array array['orders','order_items','menu_items','categories'] loop
    if not exists (select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename=t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
