-- DUNC cleanup. Run ONCE in the Supabase SQL editor, after 0005, 0005a and 0005b.
--
-- TAKE A BACKUP FIRST. This file deletes data and cannot be undone.
--   Part 1 removes the rows made while the admin portal was tested.
--   Part 2 drops the tables, the function and the product columns that
--          nothing reads any more.
-- Everything runs in one transaction: if any step fails, nothing changes.

begin;

-- ---------------------------------------------------------------------------
-- Part 1. Test rows
-- ---------------------------------------------------------------------------
do $$
declare
  test_customers uuid[];
  test_orders uuid[];
  test_lots uuid[];
  test_lines uuid[];
  left_orders integer;
  left_lots integer;
  left_invoices integer;
begin
  select coalesce(array_agg(id), '{}') into test_customers
  from public.customers where name = 'Test Cafe (sample)';

  select coalesce(array_agg(id), '{}') into test_orders
  from public.orders where customer_id = any (test_customers);

  -- Test lots: every lot that holds the test batch, and the test returns.
  select coalesce(array_agg(distinct l.id), '{}') into test_lots
  from public.lots l
  left join public.lot_items i on i.lot_id = l.id
  left join public.batches b on b.id = i.batch_id
  where b.code = 'TEST-B1' or l.customer_id = any (test_customers);

  select coalesce(array_agg(id), '{}') into test_lines
  from public.lot_items where lot_id = any (test_lots);

  -- A real order that took cans from a test lot would lose its stock record.
  if exists (
    select 1
    from public.stock_movements m
    join public.order_items oi on oi.id = m.order_item_id
    where m.lot_item_id = any (test_lines) and not (oi.order_id = any (test_orders))
  ) then
    raise exception 'A real order has taken cans from a test lot. Nothing was changed. Cancel that order first.';
  end if;

  delete from public.invoices where order_id = any (test_orders);
  delete from public.payments where order_id = any (test_orders);
  delete from public.stock_movements
  where lot_item_id = any (test_lines)
     or order_item_id in (select id from public.order_items where order_id = any (test_orders));
  delete from public.orders where id = any (test_orders);          -- order lines go with it
  delete from public.sleeve_movements
  where lot_item_id = any (test_lines)
     or sleeve_id in (select id from public.sleeves where code = 'SLV-TEST-001');
  delete from public.lots where id = any (test_lots);              -- lot lines go with it
  update public.products set sleeve_id = null
  where sleeve_id in (select id from public.sleeves where code = 'SLV-TEST-001');
  delete from public.sleeves where code = 'SLV-TEST-001';
  delete from public.batches b
  where b.code = 'TEST-B1' and not exists (select 1 from public.lot_items i where i.batch_id = b.id);
  delete from public.coupons where code = 'TEST10';
  delete from public.customers where id = any (test_customers);
  -- Alerts are written again by the next daily check if they still apply.
  delete from public.notifications;

  -- Start the numbers again at 1, but only where nothing real is left.
  select count(*) into left_orders from public.orders;
  select count(*) into left_lots from public.lots;
  select count(*) into left_invoices from public.invoices;
  if left_orders = 0 then perform setval('public.order_no_seq', 1, false); end if;
  if left_lots = 0 then perform setval('public.lot_no_seq', 1, false); end if;
  if left_invoices = 0 then delete from public.document_counters; end if;
  raise notice 'Left after cleanup: % orders, % lots, % invoices.', left_orders, left_lots, left_invoices;
end $$;

-- ---------------------------------------------------------------------------
-- Part 2. Tables, function and columns that nothing reads any more
-- ---------------------------------------------------------------------------
drop function if exists public.decrement_stock(text, jsonb);   -- replaced by confirm_order
drop table if exists public.processed_payments;                -- replaced by payments
drop table if exists public.delivery_cities;                   -- replaced by warehouses
drop table if exists public.user_addresses;                    -- never used

alter table public.products
  drop column if exists stock_qty,       -- stock is counted from lots
  drop column if exists low_stock_at,    -- the level is in Settings
  drop column if exists price_per_can;   -- prices are on packs

commit;
