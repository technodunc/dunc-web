-- DUNC seed data: the content the site showed before it had a database.
-- For a NEW database only. Run once in the Supabase SQL editor, after every
-- file in supabase/migrations (0001 to 0006).
-- Safe to re-run: existing rows are left alone.

-- The one superadmin. Applied the first time this Google account signs in.
insert into public.role_grants (email, role)
values ('technodunc@gmail.com', 'superadmin')
on conflict (email) do nothing;

insert into public.products
  (slug, name, tagline, description, tags, profile, serve, syrup,
   image_path, hero_image_path, color_bg, color_deep, color_soft,
   can_x, can_y, can_w, can_h, sku, status, sort_order)
values
  ('mint-mojito', 'Mint Mojito', 'Fresh. Bright. Cooling.',
   'Crisp organic tea with peppermint and basil, a soft citrus edge and a whisper of warm spice.',
   array['Peppermint', 'Basil', 'Lemongrass', 'Fresh citrus lift'],
   array['Herbal', 'Citrus'],
   'Best at 4–6°C. Drink it from the can, or pour over crushed ice with a mint sprig and a lime wheel.',
   'Mint Mojito Syrup',
   'products/mint-mojito.webp', 'products/hero/mint-mojito.webp',
   '#b9d532', '#17401a', '#e9f2c0', 120, 250, 331, 800, 'DUNC-001', 'published', 1),
  ('passion-fruit', 'Passion Fruit', 'Tropical. Vibrant. Alive.',
   'Passion fruit tang over floral herbs and warm baking spices. It finishes dry, lively and lightly sparkling.',
   array['Passion fruit', 'Chamomile', 'Cardamom', 'Warm baking spices'],
   array['Fruity', 'Floral'],
   'Best at 4–6°C. Chill it and pour into a highball over ice. A basil leaf or a vanilla pod works well.',
   'Passion Fruit Syrup',
   'products/passion-fruit.webp', 'products/hero/passion-fruit.webp',
   '#f28a1e', '#6e1717', '#fde0bd', 110, 250, 346, 830, 'DUNC-002', 'published', 2),
  ('spiced-jamun', 'Spiced Jamun', 'Deep. Fruity. Distinctly Indian.',
   'Ripe jamun with clove, cinnamon and cardamom over a slow-brewed tea base. Bold, dry and Indian in character.',
   array['Jamun', 'Clove', 'Cinnamon', 'Black cardamom'],
   array['Fruity', 'Spiced'],
   'Best at 4–8°C. Pour into a stemmed glass. Good with rich, fried and festive food.',
   'Spiced Jamun Syrup',
   'products/spiced-jamun.webp', 'products/hero/spiced-jamun.webp',
   '#b07ad6', '#3a1157', '#ead9f5', 95, 258, 325, 812, 'DUNC-003', 'published', 3)
on conflict (slug) do nothing;

-- Packs of 6 and 12 cans at MRP, for any flavour that has no pack yet.
-- Stock starts at zero: enter the cans on hand as a lot in the admin portal.
-- The Bengaluru warehouse is created by 0005_operations.sql.
do $$
declare
  p record;
  n integer;
  new_pack uuid;
begin
  for p in select id, mrp from public.products pr
           where not exists (select 1 from public.d2c_packs k where k.product_id = pr.id) loop
    foreach n in array array[6, 12] loop
      insert into public.d2c_packs (product_id, label, price, sort_order)
      values (p.id, 'Pack of ' || n, p.mrp * n, n)
      returning id into new_pack;
      insert into public.d2c_pack_items (pack_id, product_id, cans) values (new_pack, p.id, n);
    end loop;
  end loop;
end $$;

insert into public.faqs (question, answer, sort_order)
select v.question, v.answer, v.sort_order
from (values
  ('What is DUNC?', 'A modern, non-alcoholic sparkling kombucha. Real brewed tea, a live kombucha culture, botanicals and fruit, in a 250 ml can.', 1),
  ('How much sugar is in a can?', 'Less than 4 g per 250 ml serve. Nothing artificial goes in.', 2),
  ('Where do you deliver?', 'We deliver in Bengaluru right now. More cities follow when the online store opens.', 3),
  ('How do I order?', 'Add cans to your cart, enter your delivery address at checkout and pay online by UPI, card or netbanking.', 4),
  ('How should I serve it?', 'Cold. Chill the can to 4–6°C and drink it straight, or pour it over ice.', 5),
  ('Is DUNC a health drink?', 'No. DUNC makes no medical, therapeutic or curative claims. It is a drink we brew for flavour.', 6)
) as v (question, answer, sort_order)
where not exists (select 1 from public.faqs);

-- The three reviews published on the previous drinkdunc.com, word for word.
insert into public.reviews (product_id, name, rating, body, status, source, created_at)
select p.id, v.name, 5, v.body, 'approved', 'drinkdunc.com', v.created_at::timestamptz
from (values
  ('spiced-jamun', 'Rishu Anand', 'If you enjoy nostalgic Indian flavours reimagined in a modern, probiotic drink, this is an easy must-try. It’s bold, fizzy, and feels genuinely crafted rather than artificial. Will definitely be stocking up on more!', '2026-11-15'),
  ('passion-fruit', 'Aliviya', 'I love the idea of passion fruit kombucha. It was flavourful and fizzy. Love the packaging.', '2026-11-10'),
  ('spiced-jamun', 'Rishu A', 'I loved the Spiced Jamun flavour. It was so refreshing and flavourful. Would like to order more. Highly recommended. Thanks.', '2026-11-10')
) as v (slug, name, body, created_at)
join public.products p on p.slug = v.slug
where not exists (select 1 from public.reviews where source = 'drinkdunc.com');
