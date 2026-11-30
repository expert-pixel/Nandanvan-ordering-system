-- 0002: helper + business functions. All run with a fixed search_path.

create or replace function public.current_restaurant_id() returns uuid
language sql stable security definer set search_path = public as $$
  select restaurant_id from public.staff_profiles where user_id = auth.uid()
$$;

create or replace function public.is_admin(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff_profiles
                 where user_id = auth.uid() and restaurant_id = rid and role = 'admin')
$$;

create or replace function public.is_staff_of(rid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff_profiles
                 where user_id = auth.uid() and restaurant_id = rid)
$$;

-- ---------- Customer: place an order (prices ALWAYS come from the database) ----------
create or replace function public.place_order(p_slug text, p_table text, p_request_id uuid, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  r public.restaurants; t public.restaurant_tables; ex public.orders;
  it jsonb; mi record; qty int; note text;
  v_sub numeric(12,2) := 0; v_service numeric(12,2); v_tax numeric(12,2); v_total numeric(12,2);
  v_id uuid := gen_random_uuid(); v_number int; today date;
begin
  if p_request_id is null then raise exception 'INVALID_CART'; end if;
  select * into r from public.restaurants where slug = lower(coalesce(p_slug,''));
  if not found then raise exception 'INVALID_RESTAURANT'; end if;
  select * into t from public.restaurant_tables
    where restaurant_id = r.id and label = p_table and is_active;
  if not found then raise exception 'INVALID_TABLE'; end if;

  perform pg_advisory_xact_lock(hashtext(r.id::text));   -- one order at a time per restaurant

  select * into ex from public.orders where restaurant_id = r.id and request_id = p_request_id;
  if found then
    return jsonb_build_object('order_id', ex.id, 'order_number', ex.order_number,
                              'table_label', ex.table_label, 'total', ex.total, 'duplicate', true);
  end if;

  if not r.is_open then raise exception 'CLOSED'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) not between 1 and 50 then
    raise exception 'INVALID_CART';
  end if;
  if (select count(*) from public.orders where table_id = t.id and created_at > now() - interval '2 minutes') >= 5 then
    raise exception 'RATE_LIMIT';
  end if;

  today := (now() at time zone 'Asia/Kolkata')::date;
  select coalesce(max(order_number), 0) + 1 into v_number from public.orders
    where restaurant_id = r.id and (created_at at time zone 'Asia/Kolkata')::date = today;

  insert into public.orders (id, restaurant_id, table_id, table_label, order_number, request_id)
  values (v_id, r.id, t.id, t.label, v_number, p_request_id);

  for it in select * from jsonb_array_elements(p_items) loop
    qty  := (it->>'quantity')::int;
    note := nullif(btrim(coalesce(it->>'instructions', '')), '');
    if qty is null or qty < 1 or qty > 50 or (note is not null and char_length(note) > 200) then
      raise exception 'INVALID_CART';
    end if;
    select m.id, m.name, m.price, m.is_available, m.archived_at, c.is_active as cat_active
      into mi
      from public.menu_items m left join public.categories c on c.id = m.category_id
      where m.id = (it->>'menu_item_id')::uuid and m.restaurant_id = r.id;
    if not found or mi.archived_at is not null then
      raise exception 'UNAVAILABLE:%', coalesce(mi.name, 'An item');
    end if;
    if not mi.is_available or coalesce(mi.cat_active, false) = false then
      raise exception 'UNAVAILABLE:%', mi.name;
    end if;
    insert into public.order_items (order_id, restaurant_id, menu_item_id, name_snapshot, unit_price, quantity, instructions, line_total)
    values (v_id, r.id, mi.id, mi.name, mi.price, qty, note, mi.price * qty);
    v_sub := v_sub + mi.price * qty;
  end loop;

  v_service := round(v_sub * r.service_charge_percent / 100, 2);
  v_tax     := round((v_sub + v_service) * r.tax_percent / 100, 2);
  v_total   := v_sub + v_service + v_tax;
  update public.orders set subtotal = v_sub, service_charge = v_service, tax_amount = v_tax, total = v_total
    where id = v_id;
  insert into public.order_status_history (order_id, restaurant_id, from_status, to_status)
    values (v_id, r.id, null, 'new');

  return jsonb_build_object('order_id', v_id, 'order_number', v_number,
                            'table_label', t.label, 'total', v_total, 'duplicate', false);
end $$;

-- Customer: read the status of ONE order they know the secret id of
create or replace function public.get_order_status(p_order_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('order_number', order_number, 'status', status, 'table_label', table_label)
  from public.orders where id = p_order_id
$$;

-- Staff: change an order status (role rules enforced here)
create or replace function public.set_order_status(p_order_id uuid, p_status public.order_status)
returns void language plpgsql security definer set search_path = public as $$
declare o public.orders; rl public.staff_role;
begin
  select * into o from public.orders where id = p_order_id;
  if not found or not public.is_staff_of(o.restaurant_id) then raise exception 'NOT_FOUND'; end if;
  select role into rl from public.staff_profiles where user_id = auth.uid();
  if o.status in ('completed', 'cancelled') then raise exception 'FINAL'; end if;
  if rl = 'kitchen' and p_status not in ('accepted', 'preparing', 'ready') then raise exception 'FORBIDDEN'; end if;
  if rl = 'counter' and p_status not in ('served', 'completed', 'cancelled') then raise exception 'FORBIDDEN'; end if;
  update public.orders set status = p_status, updated_at = now() where id = o.id;
  insert into public.order_status_history (order_id, restaurant_id, from_status, to_status, changed_by)
    values (o.id, o.restaurant_id, o.status, p_status, auth.uid());
end $$;

-- Admin: staff management (accounts are created in the Supabase dashboard, then linked here)
create or replace function public.list_staff()
returns table (user_id uuid, email text, role public.staff_role, display_name text)
language sql stable security definer set search_path = public, auth as $$
  select s.user_id, u.email::text, s.role, s.display_name
  from public.staff_profiles s join auth.users u on u.id = s.user_id
  where s.restaurant_id = public.current_restaurant_id() and public.is_admin(s.restaurant_id)
  order by s.created_at
$$;

create or replace function public.add_staff(p_email text, p_role public.staff_role, p_name text)
returns void language plpgsql security definer set search_path = public, auth as $$
declare rid uuid := public.current_restaurant_id(); uid uuid;
begin
  if rid is null or not public.is_admin(rid) then raise exception 'FORBIDDEN'; end if;
  select id into uid from auth.users where lower(email) = lower(btrim(p_email));
  if uid is null then raise exception 'USER_NOT_FOUND'; end if;
  if uid = auth.uid() then raise exception 'CANNOT_EDIT_SELF'; end if;
  if exists (select 1 from public.staff_profiles where user_id = uid and restaurant_id <> rid) then
    raise exception 'ALREADY_STAFF_ELSEWHERE';
  end if;
  insert into public.staff_profiles (user_id, restaurant_id, role, display_name)
  values (uid, rid, p_role, nullif(btrim(coalesce(p_name, '')), ''))
  on conflict (user_id) do update set role = excluded.role, display_name = excluded.display_name;
end $$;

create or replace function public.remove_staff(p_user_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare rid uuid := public.current_restaurant_id();
begin
  if rid is null or not public.is_admin(rid) then raise exception 'FORBIDDEN'; end if;
  if p_user_id = auth.uid() then raise exception 'CANNOT_EDIT_SELF'; end if;
  delete from public.staff_profiles where user_id = p_user_id and restaurant_id = rid;
end $$;

-- Owner only (run from the SQL Editor, never callable from the website):
-- creates the restaurant if missing and makes an EXISTING auth user its admin.
create or replace function public.bootstrap_restaurant_admin(p_slug text, p_name text, p_admin_email text)
returns text language plpgsql security definer set search_path = public, auth as $$
declare rid uuid; uid uuid;
begin
  select id into uid from auth.users where lower(email) = lower(btrim(p_admin_email));
  if uid is null then raise exception 'No Supabase user with that email. Create the user first (Authentication -> Users).'; end if;
  select id into rid from public.restaurants where slug = lower(p_slug);
  if rid is null then
    insert into public.restaurants (slug, name) values (lower(p_slug), p_name) returning id into rid;
  end if;
  insert into public.staff_profiles (user_id, restaurant_id, role) values (uid, rid, 'admin')
  on conflict (user_id) do update set restaurant_id = excluded.restaurant_id, role = 'admin';
  return 'OK: ' || p_admin_email || ' is now admin of ' || p_slug;
end $$;

-- ---------- Lock down function execution ----------
revoke all on function public.place_order(text, text, uuid, jsonb) from public, anon, authenticated;
revoke all on function public.get_order_status(uuid) from public, anon, authenticated;
revoke all on function public.set_order_status(uuid, public.order_status) from public, anon, authenticated;
revoke all on function public.list_staff() from public, anon, authenticated;
revoke all on function public.add_staff(text, public.staff_role, text) from public, anon, authenticated;
revoke all on function public.remove_staff(uuid) from public, anon, authenticated;
revoke all on function public.bootstrap_restaurant_admin(text, text, text) from public, anon, authenticated;
revoke all on function public.current_restaurant_id() from public, anon, authenticated;
revoke all on function public.is_admin(uuid) from public, anon, authenticated;
revoke all on function public.is_staff_of(uuid) from public, anon, authenticated;

grant execute on function public.place_order(text, text, uuid, jsonb) to anon, authenticated;
grant execute on function public.get_order_status(uuid) to anon, authenticated;
grant execute on function public.set_order_status(uuid, public.order_status) to authenticated;
grant execute on function public.list_staff() to authenticated;
grant execute on function public.add_staff(text, public.staff_role, text) to authenticated;
grant execute on function public.remove_staff(uuid) to authenticated;
-- policies call these helpers as the logged-in / anonymous caller, so they need execute:
grant execute on function public.current_restaurant_id() to anon, authenticated;
grant execute on function public.is_admin(uuid) to anon, authenticated;
grant execute on function public.is_staff_of(uuid) to anon, authenticated;
