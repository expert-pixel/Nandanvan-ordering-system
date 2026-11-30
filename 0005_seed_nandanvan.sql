-- 0005: Nandanvan restaurant + SAMPLE menu + tables 1-10.
-- !! The dishes and prices below are PLACEHOLDERS (the real menu could not be read from Google Maps).
-- !! Replace them from Admin -> Menu after you log in.
insert into public.restaurants (slug, name, welcome_message, opening_hours, tax_percent)
values ('nandanvan', 'Nandanvan', 'Welcome to Nandanvan. Order from your table and we will bring it to you.',
        'Daily 11:00 AM - 11:00 PM (edit in Admin -> Settings)', 5)
on conflict (slug) do nothing;

do $$
declare rid uuid; cid uuid; c record; i record;
begin
  select id into rid from public.restaurants where slug = 'nandanvan';
  if exists (select 1 from public.categories where restaurant_id = rid) then return; end if;

  for c in select * from (values
      (1, 'Starters'), (2, 'Main Course'), (3, 'Breads & Rice'), (4, 'Beverages'), (5, 'Desserts')
    ) as v(ord, name) loop
    insert into public.categories (restaurant_id, name, sort_order) values (rid, c.name, c.ord) returning id into cid;

    for i in select * from (values
      ('Starters','Paneer Tikka','Cottage cheese marinated in spices, grilled in the tandoor.',280,true),
      ('Starters','Hara Bhara Kebab','Spinach and green pea patties, shallow fried.',240,true),
      ('Starters','Crispy Corn','Golden fried sweet corn tossed with pepper and herbs.',220,true),
      ('Starters','Veg Spring Rolls','Crisp rolls filled with seasoned vegetables.',200,true),
      ('Main Course','Sev Tamatar','Indore favourite: sev simmered in a tangy tomato gravy.',260,true),
      ('Main Course','Dal Bafla','Wheat baffle with ghee, served with dal and chutney.',250,true),
      ('Main Course','Paneer Butter Masala','Cottage cheese in a rich, creamy tomato gravy.',300,true),
      ('Main Course','Dal Makhani','Slow-cooked black lentils finished with butter and cream.',260,true),
      ('Main Course','Kadhai Vegetable','Seasonal vegetables tossed with kadhai spices.',270,true),
      ('Main Course','Malai Kofta','Cottage cheese dumplings in a mild cashew gravy.',290,true),
      ('Breads & Rice','Butter Naan','Soft tandoor-baked bread brushed with butter.',60,true),
      ('Breads & Rice','Tandoori Roti','Whole wheat bread from the tandoor.',30,true),
      ('Breads & Rice','Lachha Paratha','Layered flaky whole wheat paratha.',70,true),
      ('Breads & Rice','Jeera Rice','Basmati rice tempered with cumin.',160,true),
      ('Breads & Rice','Veg Biryani','Fragrant basmati rice layered with vegetables and spices.',260,true),
      ('Beverages','Masala Chai','Hot tea brewed with spices and milk.',60,true),
      ('Beverages','Cold Coffee','Chilled coffee blended with milk and ice cream.',140,true),
      ('Beverages','Fresh Lime Soda','Sweet or salted, with fresh lime.',100,true),
      ('Beverages','Mango Lassi','Thick yoghurt drink blended with mango.',130,true),
      ('Desserts','Gulab Jamun','Warm milk dumplings in saffron sugar syrup.',110,true),
      ('Desserts','Moong Dal Halwa','Slow-roasted lentil pudding with ghee and nuts.',140,true),
      ('Desserts','Jalebi with Rabdi','Crisp jalebi served with thickened sweet milk.',150,true)
    ) as v(cat, name, descr, price, veg) where v.cat = c.name loop
      insert into public.menu_items (restaurant_id, category_id, name, description, price, is_veg, is_featured, created_at)
      values (rid, cid, i.name, i.descr, i.price, i.veg, i.name in ('Sev Tamatar','Paneer Tikka','Jalebi with Rabdi'), clock_timestamp());
    end loop;
  end loop;

  insert into public.restaurant_tables (restaurant_id, label)
  select rid, n::text from generate_series(1, 10) n on conflict do nothing;
end $$;
