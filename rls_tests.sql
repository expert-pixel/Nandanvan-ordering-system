-- SECURITY TESTS. Paste this whole file into Supabase -> SQL Editor and press Run.
-- It creates two fake restaurants + fake users, tries to break in as different people,
-- and then ROLLS BACK so nothing is left behind.
-- Expected last result: a row saying  ALL SECURITY TESTS PASSED
-- If a test fails you will see an error beginning with  FAILED:
begin;

create function pg_temp.as_user(p_role text, p_uid uuid, p_sql text) returns bigint
language plpgsql as $$
declare n bigint;
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', p_role)::text, true);
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('role', p_role, true);
  begin
    execute p_sql into n;
  exception when others then
    n := -1;     -- -1 means "blocked with an error"
  end;
  perform set_config('role', 'postgres', true);
  return n;
end $$;

create function pg_temp.expect(p_name text, p_ok boolean) returns void language plpgsql as $$
begin
  if not p_ok then raise exception 'FAILED: %', p_name; end if;
end $$;

do $$
declare
  ra uuid := gen_random_uuid(); rb uuid := gen_random_uuid();
  admin_a uuid := gen_random_uuid(); kitchen_a uuid := gen_random_uuid(); counter_a uuid := gen_random_uuid();
  admin_b uuid := gen_random_uuid();
  cat_a uuid := gen_random_uuid(); cat_b uuid := gen_random_uuid();
  item_a uuid := gen_random_uuid(); item_off uuid := gen_random_uuid(); item_b uuid := gen_random_uuid();
  res jsonb; res2 jsonb; oid uuid; total numeric; n bigint; unprotected int; err text;
begin
  insert into auth.users (id, email, aud, role) values
    (admin_a, 'admin-a@test.invalid', 'authenticated', 'authenticated'),
    (kitchen_a, 'kitchen-a@test.invalid', 'authenticated', 'authenticated'),
    (counter_a, 'counter-a@test.invalid', 'authenticated', 'authenticated'),
    (admin_b, 'admin-b@test.invalid', 'authenticated', 'authenticated');
  insert into public.restaurants (id, slug, name, tax_percent, service_charge_percent) values
    (ra, 'test-a', 'Test A', 10, 0), (rb, 'test-b', 'Test B', 0, 0);
  insert into public.staff_profiles (user_id, restaurant_id, role) values
    (admin_a, ra, 'admin'), (kitchen_a, ra, 'kitchen'), (counter_a, ra, 'counter'), (admin_b, rb, 'admin');
  insert into public.restaurant_tables (restaurant_id, label) values (ra, '1'), (rb, '1');
  insert into public.categories (id, restaurant_id, name) values (cat_a, ra, 'Cat A'), (cat_b, rb, 'Cat B');
  insert into public.menu_items (id, restaurant_id, category_id, name, price) values
    (item_a, ra, cat_a, 'Dish A', 100), (item_b, rb, cat_b, 'Dish B', 50);
  insert into public.menu_items (id, restaurant_id, category_id, name, price, is_available) values
    (item_off, ra, cat_a, 'Sold Out Dish', 80, false);

  -- 1. every table in public has RLS enabled
  select count(*) into unprotected from pg_tables where schemaname = 'public' and not rowsecurity;
  perform pg_temp.expect('RLS enabled on every public table', unprotected = 0);

  -- 2. place an order as a CUSTOMER (anon). Price must come from the database.
  res := public.place_order('test-a', '1', gen_random_uuid(),
          json_build_array(json_build_object('menu_item_id', item_a, 'quantity', 2, 'instructions', 'no onions', 'price', 1))::jsonb);
  oid := (res->>'order_id')::uuid;
  select o.total into total from public.orders o where o.id = oid;
  perform pg_temp.expect('server computes total from DB price (2 x 100 + 10% tax = 220)', total = 220);

  -- 3. duplicate submission returns the same order
  declare rid uuid := gen_random_uuid(); begin
    res  := public.place_order('test-a', '1', rid, json_build_array(json_build_object('menu_item_id', item_a, 'quantity', 1))::jsonb);
    res2 := public.place_order('test-a', '1', rid, json_build_array(json_build_object('menu_item_id', item_a, 'quantity', 1))::jsonb);
    perform pg_temp.expect('duplicate request id returns same order', res->>'order_id' = res2->>'order_id');
  end;

  -- 4. unavailable dish, other restaurant's dish, bad table
  begin
    perform public.place_order('test-a', '1', gen_random_uuid(), json_build_array(json_build_object('menu_item_id', item_off, 'quantity', 1))::jsonb);
    raise exception 'FAILED: sold-out dish was orderable';
  exception when others then
    get stacked diagnostics err = message_text;
    perform pg_temp.expect('sold-out dish rejected', err like 'UNAVAILABLE:%');
  end;
  begin
    perform public.place_order('test-a', '1', gen_random_uuid(), json_build_array(json_build_object('menu_item_id', item_b, 'quantity', 1))::jsonb);
    raise exception 'FAILED: other restaurant dish was orderable';
  exception when others then
    get stacked diagnostics err = message_text;
    perform pg_temp.expect('cross-restaurant dish rejected', err like 'UNAVAILABLE:%');
  end;
  begin
    perform public.place_order('test-a', '999', gen_random_uuid(), json_build_array(json_build_object('menu_item_id', item_a, 'quantity', 1))::jsonb);
    raise exception 'FAILED: invalid table accepted';
  exception when others then
    get stacked diagnostics err = message_text;
    perform pg_temp.expect('invalid table rejected', err = 'INVALID_TABLE');
  end;

  -- 5. category OFF blocks ordering
  update public.categories set is_active = false where id = cat_a;
  begin
    perform public.place_order('test-a', '1', gen_random_uuid(), json_build_array(json_build_object('menu_item_id', item_a, 'quantity', 1))::jsonb);
    raise exception 'FAILED: dish in disabled category was orderable';
  exception when others then
    get stacked diagnostics err = message_text;
    perform pg_temp.expect('disabled category blocks ordering', err like 'UNAVAILABLE:%');
  end;
  update public.categories set is_active = true where id = cat_a;

  -- 6. CUSTOMER (anon) cannot read orders, staff, or write anything
  perform pg_temp.expect('anon cannot read orders',      pg_temp.as_user('anon', null, 'select count(*) from public.orders') <= 0);
  perform pg_temp.expect('anon cannot read order_items', pg_temp.as_user('anon', null, 'select count(*) from public.order_items') <= 0);
  perform pg_temp.expect('anon cannot read staff',       pg_temp.as_user('anon', null, 'select count(*) from public.staff_profiles') <= 0);
  perform pg_temp.expect('anon cannot change price', pg_temp.as_user('anon', null,
      format('with u as (update public.menu_items set price = 1 where id = %L returning 1) select count(*) from u', item_a)) <= 0);
  perform pg_temp.expect('anon cannot insert order directly', pg_temp.as_user('anon', null,
      format('with i as (insert into public.orders (restaurant_id, table_label, order_number, request_id) values (%L, ''1'', 1, gen_random_uuid()) returning 1) select count(*) from i', ra)) <= 0);
  perform pg_temp.expect('anon cannot call add_staff', pg_temp.as_user('anon', null, 'select count(*) from (select public.add_staff(''x@y.z'', ''admin'', null)) q') = -1);
  perform pg_temp.expect('anon cannot call set_order_status', pg_temp.as_user('anon', null,
      format('select count(*) from (select public.set_order_status(%L, ''ready'')) q', oid)) = -1);
  perform pg_temp.expect('anon cannot call bootstrap_restaurant_admin', pg_temp.as_user('anon', null,
      'select count(*) from (select public.bootstrap_restaurant_admin(''test-a'', ''x'', ''admin-a@test.invalid'')) q') = -1);
  perform pg_temp.expect('anon CAN read public menu', pg_temp.as_user('anon', null, 'select count(*) from public.menu_items') >= 1);

  -- 7. KITCHEN / COUNTER cannot manage the menu
  perform pg_temp.expect('kitchen cannot change price', pg_temp.as_user('authenticated', kitchen_a,
      format('with u as (update public.menu_items set price = 1 where id = %L returning 1) select count(*) from u', item_a)) <= 0);
  perform pg_temp.expect('counter cannot add dish', pg_temp.as_user('authenticated', counter_a,
      format('with i as (insert into public.menu_items (restaurant_id, name, price) values (%L, ''x'', 1) returning 1) select count(*) from i', ra)) <= 0);
  perform pg_temp.expect('kitchen cannot edit settings', pg_temp.as_user('authenticated', kitchen_a,
      format('with u as (update public.restaurants set name = ''hacked'' where id = %L returning 1) select count(*) from u', ra)) <= 0);
  perform pg_temp.expect('kitchen cannot call add_staff', pg_temp.as_user('authenticated', kitchen_a,
      'select count(*) from (select public.add_staff(''counter-a@test.invalid'', ''admin'', null)) q') = -1);

  -- 8. status rules per role
  perform pg_temp.expect('kitchen can accept order', pg_temp.as_user('authenticated', kitchen_a,
      format('select count(*) from (select public.set_order_status(%L, ''accepted'')) q', oid)) = 1);
  perform pg_temp.expect('kitchen cannot mark served', pg_temp.as_user('authenticated', kitchen_a,
      format('select count(*) from (select public.set_order_status(%L, ''served'')) q', oid)) = -1);
  perform pg_temp.expect('counter cannot mark preparing', pg_temp.as_user('authenticated', counter_a,
      format('select count(*) from (select public.set_order_status(%L, ''preparing'')) q', oid)) = -1);
  perform pg_temp.expect('counter can mark served', pg_temp.as_user('authenticated', counter_a,
      format('select count(*) from (select public.set_order_status(%L, ''served'')) q', oid)) = 1);
  perform pg_temp.expect('admin of other restaurant cannot change status', pg_temp.as_user('authenticated', admin_b,
      format('select count(*) from (select public.set_order_status(%L, ''cancelled'')) q', oid)) = -1);

  -- 9. RESTAURANT ISOLATION
  perform pg_temp.expect('admin A sees own orders', pg_temp.as_user('authenticated', admin_a, 'select count(*) from public.orders') >= 2);
  perform pg_temp.expect('admin B sees NO orders of restaurant A', pg_temp.as_user('authenticated', admin_b, 'select count(*) from public.orders') = 0);
  perform pg_temp.expect('admin B sees no order items of A', pg_temp.as_user('authenticated', admin_b, 'select count(*) from public.order_items') = 0);
  perform pg_temp.expect('admin B sees no staff of A', pg_temp.as_user('authenticated', admin_b,
      format('select count(*) from public.staff_profiles where restaurant_id = %L', ra)) = 0);
  perform pg_temp.expect('admin B cannot edit A dish', pg_temp.as_user('authenticated', admin_b,
      format('with u as (update public.menu_items set price = 1 where id = %L returning 1) select count(*) from u', item_a)) <= 0);
  perform pg_temp.expect('admin B cannot delete A dish', pg_temp.as_user('authenticated', admin_b,
      format('with d as (delete from public.menu_items where id = %L returning 1) select count(*) from d', item_a)) <= 0);
  perform pg_temp.expect('admin B cannot add dish to A', pg_temp.as_user('authenticated', admin_b,
      format('with i as (insert into public.menu_items (restaurant_id, name, price) values (%L, ''x'', 1) returning 1) select count(*) from i', ra)) <= 0);
  perform pg_temp.expect('admin B cannot rename restaurant A', pg_temp.as_user('authenticated', admin_b,
      format('with u as (update public.restaurants set name = ''hacked'' where id = %L returning 1) select count(*) from u', ra)) <= 0);
  perform pg_temp.expect('admin A CAN edit own dish', pg_temp.as_user('authenticated', admin_a,
      format('with u as (update public.menu_items set price = 120 where id = %L returning 1) select count(*) from u', item_a)) = 1);
  perform pg_temp.expect('admin A cannot move dish into restaurant B category', pg_temp.as_user('authenticated', admin_a,
      format('with u as (update public.menu_items set category_id = %L where id = %L returning 1) select count(*) from u', cat_b, item_a)) <= 0);

  -- 10. price snapshot is immutable when menu price changes
  perform pg_temp.expect('old order keeps its price after menu change',
    (select unit_price from public.order_items where order_id = oid limit 1) = 100);

  raise notice 'ALL SECURITY TESTS PASSED';
end $$;

select 'ALL SECURITY TESTS PASSED' as result;
rollback;
