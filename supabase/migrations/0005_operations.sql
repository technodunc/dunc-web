-- DUNC operations: sleeves, batches, warehouses, lots, FEFO stock, D2C packs,
-- coupons, customers, orders, payments, invoices, notifications, settings.
--
-- Run once in the Supabase SQL editor, after 0004_expense_vendors.sql.
-- Safe to re-run. This file only ADDS things, with one exception: the old
-- "orders" table (one row per website checkout) is replaced. It stops with an
-- error, changing nothing, if that table holds a paid order.
-- The old columns and tables that are no longer needed are removed later by
-- 0006_cleanup.sql, once the new screens are in use.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
-- Today's date in India, whatever time zone the server runs in.
create or replace function public.today_ist()
returns date
language sql
stable
set search_path = ''
as $$ select (now() at time zone 'Asia/Kolkata')::date $$;

-- Passes for an admin, and for the server's secret key (no signed-in user).
-- Everyone else is refused. Functions that use it are never granted to anon.
create or replace function public.assert_staff()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is not null and not public.is_admin() then
    raise exception 'Admins only.' using errcode = '42501';
  end if;
end;
$$;

-- ---------------------------------------------------------------------------
-- Settings: company details for invoices, thresholds, alert emails
-- ---------------------------------------------------------------------------
create table if not exists public.app_settings (
  key text primary key check (key ~ '^[a-z_]{1,40}$'),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value)
values
  -- Filled in from the Settings screen; printed on every invoice.
  ('company', jsonb_build_object(
    'legal_name', '', 'address', '', 'state', 'Karnataka', 'state_code', '29',
    'phone', '', 'email', '', 'gstin', '', 'fssai', '',
    'bank_name', '', 'bank_account_name', '', 'bank_account_no', '', 'bank_ifsc', '', 'bank_branch', '',
    'terms', ''
  )),
  ('thresholds', jsonb_build_object(
    'stock_age_days', 30,     -- alert when a lot line has been in the warehouse this long
    'min_sale_days', 60,      -- under this many days to expiry: sampling only
    'recall_months', 4,       -- B2B stock this old since manufacturing: recall alert
    'low_cans', 48            -- per flavour
  )),
  ('alerts', jsonb_build_object('emails', jsonb_build_array()))
on conflict (key) do nothing;

create or replace function public.threshold(p_name text, p_default integer)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select (value ->> p_name)::integer from public.app_settings where key = 'thresholds'),
    p_default
  );
$$;

-- ---------------------------------------------------------------------------
-- Vendors: the saved expense vendors, now with a kind
-- ---------------------------------------------------------------------------
alter table public.expense_vendors
  add column if not exists kind text not null default 'other'
    check (kind in ('sleeve', 'manufacturer', 'other'));

-- ---------------------------------------------------------------------------
-- Sleeves: the printed wrap around a can. Stock is the sum of its movements.
-- ---------------------------------------------------------------------------
create table if not exists public.sleeves (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]+(-[A-Z0-9]+)*$'),   -- SLV-MM-001
  description text not null default '' check (char_length(description) <= 200),
  low_at integer not null default 2000 check (low_at >= 0),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Batches: the manufacturer's vat. An ID and a description, nothing else.
-- The manufacturing date is NOT here: it belongs to the lot.
-- ---------------------------------------------------------------------------
create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (char_length(code) between 1 and 40),   -- NSF2175
  description text not null default '' check (char_length(description) <= 500),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Warehouses: where lots arrive and orders ship from
-- ---------------------------------------------------------------------------
create table if not exists public.warehouses (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 80),
  line1 text not null default '',
  line2 text not null default '',
  city text not null,
  state text not null,
  pincode text check (pincode is null or pincode ~ '^\d{6}$'),
  -- Leading digits of every PIN code this warehouse delivers to, e.g. {560,562}.
  pin_prefixes text[] not null default '{}',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from public.warehouses) then
    insert into public.warehouses (name, city, state, pin_prefixes)
    values ('Bengaluru', 'Bengaluru', 'Karnataka', '{56}');
    -- Carry over the PIN prefixes the shop delivers to today.
    if to_regclass('public.delivery_cities') is not null then
      execute $q$
        update public.warehouses
        set pin_prefixes = coalesce((select array_agg(distinct pin_prefix) from public.delivery_cities), '{56}')
      $q$;
    end if;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- Products: the new facts a product carries
-- ---------------------------------------------------------------------------
alter table public.products
  add column if not exists sku text,
  add column if not exists sleeve_id uuid references public.sleeves (id) on delete set null,
  add column if not exists hsn_code text not null default '22060000' check (hsn_code ~ '^\d{4,8}$'),
  add column if not exists gst_percent numeric(5, 2) not null default 18 check (gst_percent between 0 and 40),
  add column if not exists mrp integer not null default 150 check (mrp >= 0),            -- INR per can
  add column if not exists can_ml integer not null default 250 check (can_ml > 0),
  add column if not exists shelf_life_months integer not null default 6 check (shelf_life_months between 1 and 36),
  -- Empty means "use the shared list / panel in the code".
  add column if not exists ingredients text not null default '',
  add column if not exists nutrition jsonb;

update public.products p
set sku = 'DUNC-' || lpad(n.rn::text, 3, '0')
from (select id, row_number() over (order by sort_order, created_at) as rn from public.products) n
where p.id = n.id and p.sku is null;

alter table public.products alter column sku set not null;
create unique index if not exists products_sku_key on public.products (sku);

-- ---------------------------------------------------------------------------
-- Lots: one order placed with the manufacturer, or one return from a customer
-- ---------------------------------------------------------------------------
create sequence if not exists public.lot_no_seq;
create sequence if not exists public.order_no_seq;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'd2c' check (kind in ('d2c', 'b2b', 'sampling')),
  name text not null check (char_length(name) between 1 and 120),
  contact_name text,
  email text,
  phone text,
  gstin text check (gstin is null or gstin ~ '^[0-9]{2}[A-Z0-9]{13}$'),
  line1 text not null default '',
  line2 text not null default '',
  city text not null default '',
  state text not null default '',
  pincode text check (pincode is null or pincode ~ '^\d{6}$'),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists customers_email_idx on public.customers (lower(email));
create index if not exists customers_kind_idx on public.customers (kind, name);

-- Ship-to addresses. A hotel group can be billed at one and shipped to many.
create table if not exists public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete cascade,
  label text not null default 'Main',
  contact_name text,
  phone text,
  line1 text not null,
  line2 text not null default '',
  city text not null,
  state text not null,
  pincode text not null check (pincode ~ '^\d{6}$'),
  created_at timestamptz not null default now()
);
create index if not exists customer_addresses_customer_idx on public.customer_addresses (customer_id);

create table if not exists public.lots (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('LOT-' || lpad(nextval('public.lot_no_seq')::text, 4, '0')),
  kind text not null default 'purchase' check (kind in ('purchase', 'return')),
  vendor_id uuid references public.expense_vendors (id) on delete set null,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  -- Set on a return: who sent the stock back.
  customer_id uuid references public.customers (id) on delete set null,
  status text not null default 'ordered' check (status in ('ordered', 'in_transit', 'received', 'cancelled')),
  -- The day the drink was put into cans. Known once the manufacturer has canned it.
  mfg_date date,
  ordered_at date not null default public.today_ist(),
  received_at date,
  note text,
  created_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists lots_status_idx on public.lots (status, ordered_at desc);

-- One line per flavour in a lot. This is the unit FEFO picks from.
create table if not exists public.lot_items (
  id uuid primary key default gen_random_uuid(),
  lot_id uuid not null references public.lots (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  batch_id uuid references public.batches (id) on delete restrict,
  mfg_date date,
  expiry_date date,
  boxes_ordered integer not null default 0 check (boxes_ordered >= 0),
  cans_ordered integer not null default 0 check (cans_ordered >= 0),
  cans_received integer not null default 0 check (cans_received >= 0),
  cans_left integer not null default 0 check (cans_left >= 0),
  -- Returned stock: goes out as sampling only, never sold again.
  sampling_only boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists lot_items_fefo_idx on public.lot_items (product_id, expiry_date) where cans_left > 0;
create index if not exists lot_items_lot_idx on public.lot_items (lot_id);
create index if not exists lot_items_batch_idx on public.lot_items (batch_id);

-- ---------------------------------------------------------------------------
-- D2C: packs and coupons
-- ---------------------------------------------------------------------------
create table if not exists public.d2c_packs (
  id uuid primary key default gen_random_uuid(),
  -- The product page this pack is sold on.
  product_id uuid not null references public.products (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 40),   -- "Pack of 6"
  price integer not null check (price >= 0),                         -- INR, GST included
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists d2c_packs_product_idx on public.d2c_packs (product_id, sort_order);

-- What is inside a pack. One row today (one flavour). An assorted pack later
-- is simply several rows.
create table if not exists public.d2c_pack_items (
  pack_id uuid not null references public.d2c_packs (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete cascade,
  cans integer not null check (cans > 0),
  primary key (pack_id, product_id)
);

-- First run only: packs of 6, 12 and 24 at today's per-can price.
do $$
declare
  p record;
  n integer;
  new_pack uuid;
  has_price boolean := exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'products' and column_name = 'price_per_can'
  );
  per_can integer;
begin
  if exists (select 1 from public.d2c_packs) then
    return;
  end if;
  for p in select id, mrp from public.products loop
    per_can := p.mrp;
    if has_price then
      execute 'select price_per_can from public.products where id = $1' into per_can using p.id;
    end if;
    foreach n in array array[6, 12, 24] loop
      insert into public.d2c_packs (product_id, label, price, sort_order)
      values (p.id, 'Pack of ' || n, per_can * n, n)
      returning id into new_pack;
      insert into public.d2c_pack_items (pack_id, product_id, cans) values (new_pack, p.id, n);
    end loop;
  end loop;
end $$;

create table if not exists public.coupons (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[A-Z0-9]{3,20}$'),
  percent integer not null check (percent between 1 and 100),
  valid_from date not null default public.today_ist(),
  valid_until date not null,
  is_active boolean not null default true,
  max_uses integer check (max_uses is null or max_uses > 0),
  used_count integer not null default 0 check (used_count >= 0),
  created_at timestamptz not null default now(),
  check (valid_until >= valid_from)
);

-- ---------------------------------------------------------------------------
-- Orders. The old table held one JSON blob per website checkout.
-- ---------------------------------------------------------------------------
do $$
declare
  paid integer;
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'orders' and column_name = 'items'
  ) then
    execute $q$ select count(*) from public.orders where status = 'paid' $q$ into paid;
    if paid > 0 then
      raise exception 'The old orders table holds % paid order(s). Export them first, then run this again.', paid;
    end if;
    drop table public.orders;
  end if;
end $$;

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  number text not null unique default ('ORD-' || lpad(nextval('public.order_no_seq')::text, 6, '0')),
  channel text not null check (channel in ('website', 'whatsapp', 'b2b', 'sampling', 'replacement')),
  -- pending = draft or awaiting payment; confirmed = stock has been taken.
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'dispatched', 'delivered', 'cancelled')),
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid', 'partial', 'paid', 'not_applicable')),
  customer_id uuid references public.customers (id) on delete set null,
  -- Copies taken when the order is placed: {name, contact_name, gstin, phone, email, line1, line2, city, state, pincode}
  bill_to jsonb not null,
  ship_to jsonb not null,
  warehouse_id uuid not null references public.warehouses (id) on delete restrict,
  coupon_id uuid references public.coupons (id) on delete set null,
  coupon_code text,
  subtotal numeric(12, 2) not null default 0 check (subtotal >= 0),   -- before GST, after discount
  discount numeric(12, 2) not null default 0 check (discount >= 0),
  delivery numeric(12, 2) not null default 0 check (delivery >= 0),
  tax numeric(12, 2) not null default 0 check (tax >= 0),
  total numeric(12, 2) not null default 0 check (total >= 0),
  razorpay_order_id text unique,
  tracking_note text,
  notes text,
  created_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  confirmed_at timestamptz,
  dispatched_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz
);
create index if not exists orders_status_idx on public.orders (status, created_at desc);
create index if not exists orders_customer_idx on public.orders (customer_id, created_at desc);
create index if not exists orders_channel_idx on public.orders (channel, created_at desc);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid not null references public.products (id) on delete restrict,
  pack_id uuid references public.d2c_packs (id) on delete set null,
  description text not null,
  cans integer not null check (cans > 0),
  unit_price numeric(12, 2) not null default 0 check (unit_price >= 0),   -- per can, before GST
  mrp numeric(12, 2) not null default 0,
  hsn_code text not null,
  gst_percent numeric(5, 2) not null,
  discount numeric(12, 2) not null default 0 check (discount >= 0),
  taxable numeric(12, 2) not null default 0 check (taxable >= 0),
  tax numeric(12, 2) not null default 0 check (tax >= 0),
  total numeric(12, 2) not null default 0 check (total >= 0)
);
create index if not exists order_items_order_idx on public.order_items (order_id);

-- ---------------------------------------------------------------------------
-- Movements: every change to a can count or a sleeve count is one row here
-- ---------------------------------------------------------------------------
create table if not exists public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  lot_item_id uuid not null references public.lot_items (id) on delete restrict,
  kind text not null check (kind in
    ('inward', 'return_in', 'sale', 'sampling', 'replacement', 'cancelled', 'damage', 'adjust')),
  cans integer not null check (cans <> 0),           -- plus = into stock, minus = out
  order_item_id uuid references public.order_items (id) on delete set null,
  note text,
  created_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists stock_movements_lot_item_idx on public.stock_movements (lot_item_id, created_at);
create index if not exists stock_movements_order_item_idx on public.stock_movements (order_item_id);

create table if not exists public.sleeve_movements (
  id uuid primary key default gen_random_uuid(),
  sleeve_id uuid not null references public.sleeves (id) on delete restrict,
  kind text not null check (kind in ('received', 'used', 'wasted', 'adjust')),
  qty integer not null check (qty <> 0),             -- plus = into stock, minus = out
  vendor_id uuid references public.expense_vendors (id) on delete set null,
  lot_item_id uuid references public.lot_items (id) on delete set null,
  note text,
  created_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists sleeve_movements_sleeve_idx on public.sleeve_movements (sleeve_id, created_at);

-- ---------------------------------------------------------------------------
-- Payments, invoices, document numbers
-- ---------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  method text not null check (method in ('razorpay', 'bank', 'upi', 'cash')),
  amount numeric(12, 2) not null check (amount > 0),
  -- Unique, so one Razorpay payment can never be counted twice.
  razorpay_payment_id text unique,
  fee numeric(12, 2) not null default 0 check (fee >= 0),         -- gateway fee
  fee_tax numeric(12, 2) not null default 0 check (fee_tax >= 0), -- GST on the fee
  reference text,                                                 -- UTR, cheque number
  received_at timestamptz not null default now(),
  created_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists payments_order_idx on public.payments (order_id);
create index if not exists payments_received_idx on public.payments (received_at desc);

create table if not exists public.document_counters (
  series text not null,
  fy text not null,          -- "26-27"
  last_no integer not null default 0,
  primary key (series, fy)
);

-- An invoice is a frozen copy: editing a customer or product later never changes it.
create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  -- GST rule 46: at most 16 characters, consecutive within a financial year.
  number text not null unique check (char_length(number) <= 16),
  kind text not null check (kind in ('tax_invoice', 'quotation')),
  order_id uuid not null references public.orders (id) on delete restrict,
  issued_at timestamptz not null default now(),
  place_of_supply text not null,
  -- {seller, bill_to, ship_to, lines:[{description, batch, expiry, hsn, cans, rate, mrp, gst_percent, taxable, cgst, sgst, igst, total}], terms}
  snapshot jsonb not null,
  taxable numeric(12, 2) not null,
  tax numeric(12, 2) not null,
  total numeric(12, 2) not null,
  status text not null default 'issued' check (status in ('issued', 'cancelled')),
  created_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists invoices_order_idx on public.invoices (order_id);
create index if not exists invoices_issued_idx on public.invoices (issued_at desc);
-- One live tax invoice per order.
create unique index if not exists invoices_one_tax_invoice
  on public.invoices (order_id) where kind = 'tax_invoice' and status = 'issued';

-- Next number in a series for the current financial year (April to March).
-- "DW" -> DW/26-27/000001
create or replace function public.next_document_number(p_series text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := public.today_ist();
  y integer := extract(year from today)::integer - case when extract(month from today) < 4 then 1 else 0 end;
  v_fy text := lpad((y % 100)::text, 2, '0') || '-' || lpad(((y + 1) % 100)::text, 2, '0');
  n integer;
begin
  perform public.assert_staff();
  if p_series !~ '^[A-Z]{1,3}$' then
    raise exception 'Bad series.' using errcode = '22023';
  end if;
  insert into public.document_counters (series, fy, last_no) values (p_series, v_fy, 1)
  on conflict (series, fy) do update set last_no = public.document_counters.last_no + 1
  returning last_no into n;
  return p_series || '/' || v_fy || '/' || lpad(n::text, 6, '0');
end;
$$;

-- ---------------------------------------------------------------------------
-- Notifications
-- ---------------------------------------------------------------------------
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  severity text not null default 'info' check (severity in ('info', 'warning', 'danger')),
  title text not null,
  body text not null default '',
  link text,                       -- path inside the admin, e.g. /inventory/lots/<id>
  -- The same alert is never written twice.
  dedupe_key text not null unique,
  read_at timestamptz,
  emailed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_unread_idx on public.notifications (created_at desc) where read_at is null;

-- ---------------------------------------------------------------------------
-- Stock functions
-- ---------------------------------------------------------------------------

-- Receive a purchase lot into the warehouse.
-- p_items: [{"lot_item_id": "...", "batch_id": "...", "mfg_date": "2026-11-20", "cans_received": 240}]
-- Adds the cans, and takes the same number of sleeves out of sleeve stock.
create or replace function public.receive_lot(p_lot uuid, p_received date, p_items jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  lot public.lots%rowtype;
  item jsonb;
  li public.lot_items%rowtype;
  prod public.products%rowtype;
  mfg date;
  expiry date;
  cans integer;
begin
  perform public.assert_staff();
  select * into lot from public.lots where id = p_lot for update;
  if not found or lot.kind <> 'purchase' then
    raise exception 'Lot not found.' using errcode = 'P0002';
  end if;
  if lot.status not in ('ordered', 'in_transit') then
    raise exception 'This lot was already received or cancelled.' using errcode = '22023';
  end if;
  if p_received > public.today_ist() then
    raise exception 'The received date cannot be in the future.' using errcode = '22023';
  end if;

  for item in select * from jsonb_array_elements(p_items) loop
    select * into li from public.lot_items
      where id = (item ->> 'lot_item_id')::uuid and lot_id = p_lot for update;
    if not found then
      raise exception 'A line does not belong to this lot.' using errcode = '22023';
    end if;
    select * into prod from public.products where id = li.product_id;
    mfg := (item ->> 'mfg_date')::date;
    cans := (item ->> 'cans_received')::integer;
    if mfg is null or (item ->> 'batch_id') is null then
      raise exception 'Every line needs a batch and a manufacturing date.' using errcode = '22023';
    end if;
    if mfg > p_received then
      raise exception 'Manufacturing date is after the received date (%).', prod.name using errcode = '22023';
    end if;
    if cans is null or cans < 0 then
      raise exception 'Cans received must be zero or more.' using errcode = '22023';
    end if;
    expiry := (mfg + make_interval(months => prod.shelf_life_months))::date;
    if expiry <= public.today_ist() then
      raise exception 'EXPIRED: % made on % is past its best-before date (%). It cannot be taken into stock.',
        prod.name, mfg, expiry using errcode = '22023';
    end if;

    update public.lot_items
    set batch_id = (item ->> 'batch_id')::uuid, mfg_date = mfg, expiry_date = expiry,
        cans_received = cans, cans_left = cans
    where id = li.id;

    if cans > 0 then
      insert into public.stock_movements (lot_item_id, kind, cans, note)
      values (li.id, 'inward', cans, 'Lot ' || lot.code || ' received');
      if prod.sleeve_id is not null then
        insert into public.sleeve_movements (sleeve_id, kind, qty, lot_item_id, note)
        values (prod.sleeve_id, 'used', -cans, li.id, 'Used on lot ' || lot.code);
      end if;
    end if;
  end loop;

  update public.lots
  set status = 'received', received_at = p_received,
      mfg_date = coalesce(mfg_date, (select min(mfg_date) from public.lot_items where lot_id = p_lot))
  where id = p_lot;
end;
$$;

-- Take back stock from a customer (B2B recall). Returned cans are for
-- sampling only. Stock past its best-before date is refused.
-- p_items: [{"product_id": "...", "batch_id": "...", "mfg_date": "2026-08-01", "cans": 48}]
create or replace function public.receive_return(
  p_customer uuid, p_warehouse uuid, p_received date, p_items jsonb, p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_lot uuid;
  item jsonb;
  prod public.products%rowtype;
  mfg date;
  expiry date;
  cans integer;
  new_item uuid;
begin
  perform public.assert_staff();
  if p_received > public.today_ist() then
    raise exception 'The received date cannot be in the future.' using errcode = '22023';
  end if;
  insert into public.lots (kind, warehouse_id, customer_id, status, received_at, ordered_at, note)
  values ('return', p_warehouse, p_customer, 'received', p_received, p_received, p_note)
  returning id into new_lot;

  for item in select * from jsonb_array_elements(p_items) loop
    select * into prod from public.products where id = (item ->> 'product_id')::uuid;
    if not found then
      raise exception 'Product not found.' using errcode = 'P0002';
    end if;
    mfg := (item ->> 'mfg_date')::date;
    cans := (item ->> 'cans')::integer;
    if mfg is null or (item ->> 'batch_id') is null or cans is null or cans <= 0 then
      raise exception 'Every line needs a batch, a manufacturing date and a number of cans.' using errcode = '22023';
    end if;
    expiry := (mfg + make_interval(months => prod.shelf_life_months))::date;
    if expiry <= public.today_ist() then
      raise exception 'EXPIRED: % made on % is past its best-before date (%). Discard it; it cannot be taken into stock.',
        prod.name, mfg, expiry using errcode = '22023';
    end if;
    insert into public.lot_items
      (lot_id, product_id, batch_id, mfg_date, expiry_date, cans_ordered, cans_received, cans_left, sampling_only)
    values (new_lot, prod.id, (item ->> 'batch_id')::uuid, mfg, expiry, cans, cans, cans, true)
    returning id into new_item;
    insert into public.stock_movements (lot_item_id, kind, cans, note)
    values (new_item, 'return_in', cans, coalesce(p_note, 'Returned by customer'));
  end loop;
  return new_lot;
end;
$$;

-- Damage, count corrections. p_cans is signed: -3 removes three cans.
create or replace function public.adjust_stock(p_lot_item uuid, p_cans integer, p_kind text, p_note text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  li public.lot_items%rowtype;
begin
  perform public.assert_staff();
  if p_kind not in ('damage', 'adjust') or p_cans = 0 then
    raise exception 'Bad adjustment.' using errcode = '22023';
  end if;
  if p_kind = 'damage' and p_cans > 0 then
    raise exception 'Damage removes cans: enter a negative number.' using errcode = '22023';
  end if;
  if coalesce(trim(p_note), '') = '' then
    raise exception 'Say why the count is changing.' using errcode = '22023';
  end if;
  select * into li from public.lot_items where id = p_lot_item for update;
  if not found or li.expiry_date is null then
    raise exception 'That stock line has not been received.' using errcode = '22023';
  end if;
  if li.cans_left + p_cans < 0 then
    raise exception 'Only % cans are left on this line.', li.cans_left using errcode = '22023';
  end if;
  update public.lot_items set cans_left = cans_left + p_cans where id = p_lot_item;
  insert into public.stock_movements (lot_item_id, kind, cans, note)
  values (p_lot_item, p_kind, p_cans, trim(p_note));
end;
$$;

-- Take an order's cans out of stock, earliest expiry first (FEFO), and mark
-- the order confirmed. Everything happens or nothing does: if any flavour is
-- short the order stays pending and no can moves.
--   website, whatsapp, b2b, replacement: fresh stock only, with at least
--     thresholds.min_sale_days left.
--   sampling: any stock not yet expired, oldest first, so ageing and returned
--     cans leave first.
create or replace function public.confirm_order(p_order uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
  oi record;
  li record;
  need integer;
  take integer;
  today date := public.today_ist();
  min_days integer := public.threshold('min_sale_days', 60);
  move_kind text;
begin
  perform public.assert_staff();
  select * into o from public.orders where id = p_order for update;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if o.status <> 'pending' then
    return;   -- already confirmed: safe to call twice
  end if;
  move_kind := case o.channel when 'sampling' then 'sampling' when 'replacement' then 'replacement' else 'sale' end;

  for oi in
    select i.id, i.product_id, i.cans, p.name
    from public.order_items i join public.products p on p.id = i.product_id
    where i.order_id = p_order
    order by i.id
  loop
    need := oi.cans;
    for li in
      select x.id, x.cans_left
      from public.lot_items x join public.lots l on l.id = x.lot_id
      where x.product_id = oi.product_id
        and l.warehouse_id = o.warehouse_id
        and l.status = 'received'
        and x.cans_left > 0
        and x.expiry_date > today
        and (o.channel = 'sampling' or (not x.sampling_only and x.expiry_date - today >= min_days))
      order by x.expiry_date, x.mfg_date, x.created_at
      for update of x
    loop
      exit when need = 0;
      take := least(need, li.cans_left);
      update public.lot_items set cans_left = cans_left - take where id = li.id;
      insert into public.stock_movements (lot_item_id, kind, cans, order_item_id, note)
      values (li.id, move_kind, -take, oi.id, 'Order ' || o.number);
      need := need - take;
    end loop;
    if need > 0 then
      raise exception 'NOT_ENOUGH_STOCK: % is short by % cans.', oi.name, need using errcode = '22023';
    end if;
  end loop;

  if o.coupon_id is not null then
    update public.coupons set used_count = used_count + 1 where id = o.coupon_id;
  end if;
  update public.orders set status = 'confirmed', confirmed_at = now() where id = p_order;
end;
$$;

-- Cancel an order that has not been dispatched; its cans go back to the same
-- stock lines they came from.
create or replace function public.cancel_order(p_order uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.orders%rowtype;
  m record;
begin
  perform public.assert_staff();
  select * into o from public.orders where id = p_order for update;
  if not found then
    raise exception 'Order not found.' using errcode = 'P0002';
  end if;
  if o.status not in ('pending', 'confirmed') then
    raise exception 'Only an order that has not been dispatched can be cancelled.' using errcode = '22023';
  end if;
  if o.status = 'confirmed' then
    for m in
      select sm.lot_item_id, sm.order_item_id, -sum(sm.cans) as cans
      from public.stock_movements sm join public.order_items i on i.id = sm.order_item_id
      where i.order_id = p_order
      group by sm.lot_item_id, sm.order_item_id
      having sum(sm.cans) < 0
    loop
      update public.lot_items set cans_left = cans_left + m.cans where id = m.lot_item_id;
      insert into public.stock_movements (lot_item_id, kind, cans, order_item_id, note)
      values (m.lot_item_id, 'cancelled', m.cans, m.order_item_id, 'Order ' || o.number || ' cancelled');
    end loop;
    if o.coupon_id is not null then
      update public.coupons set used_count = greatest(used_count - 1, 0) where id = o.coupon_id;
    end if;
  end if;
  update public.orders set status = 'cancelled', cancelled_at = now() where id = p_order;
end;
$$;

-- ---------------------------------------------------------------------------
-- Views
-- ---------------------------------------------------------------------------
create or replace view public.sleeve_stock
with (security_invoker = true) as
  select s.id as sleeve_id, coalesce(sum(m.qty), 0)::integer as qty
  from public.sleeves s left join public.sleeve_movements m on m.sleeve_id = s.id
  group by s.id;

-- Cans the shop may sell, per flavour: received, not returned stock, not
-- close to expiry. Shows a number only, so it is safe for the public shop;
-- it deliberately runs with the owner's rights (the tables stay private).
create or replace view public.d2c_availability as
  select p.id as product_id,
         coalesce(sum(x.cans_left) filter (
           where l.status = 'received' and not x.sampling_only
             and x.expiry_date - public.today_ist() >= public.threshold('min_sale_days', 60)
         ), 0)::integer as cans
  from public.products p
  left join public.lot_items x on x.product_id = p.id and x.cans_left > 0
  left join public.lots l on l.id = x.lot_id
  group by p.id;

-- PIN prefixes the shop delivers to. No addresses.
create or replace view public.delivery_areas as
  select w.id as warehouse_id, w.city, w.state, unnest(w.pin_prefixes) as pin_prefix
  from public.warehouses w
  where w.is_active;

-- ---------------------------------------------------------------------------
-- Daily checks: writes notifications. Run by the server once a day; an admin
-- can also run it from the portal. Returns how many new alerts were written.
-- ---------------------------------------------------------------------------
create or replace function public.run_daily_checks()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  today date := public.today_ist();
  age_days integer := public.threshold('stock_age_days', 30);
  min_days integer := public.threshold('min_sale_days', 60);
  recall_months integer := public.threshold('recall_months', 4);
  low_cans integer := public.threshold('low_cans', 48);
  before_count bigint;
  after_count bigint;
begin
  perform public.assert_staff();
  select count(*) into before_count from public.notifications;

  -- Past best-before with cans still on the shelf.
  insert into public.notifications (kind, severity, title, body, link, dedupe_key)
  select 'expired', 'danger',
         x.cans_left || ' cans of ' || p.name || ' have expired',
         'Batch ' || coalesce(b.code, '?') || ', best before ' || to_char(x.expiry_date, 'DD Mon YYYY') || '. Write them off.',
         '/inventory/lots/' || l.id, 'expired:' || x.id
  from public.lot_items x
  join public.lots l on l.id = x.lot_id and l.status = 'received'
  join public.products p on p.id = x.product_id
  left join public.batches b on b.id = x.batch_id
  where x.cans_left > 0 and x.expiry_date <= today
  on conflict (dedupe_key) do nothing;

  -- Sampling only: close to expiry, or returned. Repeats every day until gone.
  insert into public.notifications (kind, severity, title, body, link, dedupe_key)
  select 'push_to_sampling', 'warning',
         'Use for sampling: ' || x.cans_left || ' cans of ' || p.name,
         'Batch ' || coalesce(b.code, '?') || ', ' || (x.expiry_date - today) || ' days left'
           || case when x.sampling_only then ' (returned stock)' else '' end || '.',
         '/inventory/lots/' || l.id, 'sampling:' || x.id || ':' || today
  from public.lot_items x
  join public.lots l on l.id = x.lot_id and l.status = 'received'
  join public.products p on p.id = x.product_id
  left join public.batches b on b.id = x.batch_id
  where x.cans_left > 0 and x.expiry_date > today
    and (x.sampling_only or x.expiry_date - today < min_days)
  on conflict (dedupe_key) do nothing;

  -- Sitting in the warehouse too long. Counted from arrival, daily.
  insert into public.notifications (kind, severity, title, body, link, dedupe_key)
  select 'stock_age', 'warning',
         p.name || ': ' || x.cans_left || ' cans in the warehouse for ' || (today - l.received_at) || ' days',
         'Lot ' || l.code || ', batch ' || coalesce(b.code, '?') || '. Push this stock out first.',
         '/inventory/lots/' || l.id, 'age:' || x.id || ':' || today
  from public.lot_items x
  join public.lots l on l.id = x.lot_id and l.status = 'received'
  join public.products p on p.id = x.product_id
  left join public.batches b on b.id = x.batch_id
  where x.cans_left > 0 and x.expiry_date > today and not x.sampling_only
    and x.expiry_date - today >= min_days
    and today - l.received_at >= age_days
  on conflict (dedupe_key) do nothing;

  -- B2B recall: cans delivered to a business that are now recall_months old.
  insert into public.notifications (kind, severity, title, body, link, dedupe_key)
  select 'recall', 'warning',
         'Recall check: ' || coalesce(o.bill_to ->> 'name', 'B2B customer'),
         (-sum(sm.cans)) || ' cans of ' || p.name || ', batch ' || coalesce(b.code, '?')
           || ', made ' || to_char(x.mfg_date, 'DD Mon YYYY') || '. Ask what is unsold and take it back for sampling.',
         '/sales/orders/' || o.id, 'recall:' || o.id || ':' || x.id
  from public.stock_movements sm
  join public.order_items i on i.id = sm.order_item_id
  join public.orders o on o.id = i.order_id and o.channel = 'b2b' and o.status in ('confirmed', 'dispatched', 'delivered')
  join public.lot_items x on x.id = sm.lot_item_id
  join public.products p on p.id = x.product_id
  left join public.batches b on b.id = x.batch_id
  where (x.mfg_date + make_interval(months => recall_months))::date <= today
    and x.expiry_date > today
  group by o.id, o.bill_to, x.id, x.mfg_date, p.name, b.code
  having sum(sm.cans) < 0
  on conflict (dedupe_key) do nothing;

  -- Low sleeves. Once a week per sleeve.
  insert into public.notifications (kind, severity, title, body, link, dedupe_key)
  select 'low_sleeves', 'warning',
         'Sleeves running low: ' || s.code,
         q.qty || ' left (alert level ' || s.low_at || '). Order more from the sleeve vendor.',
         '/inventory/sleeves', 'sleeves:' || s.id || ':' || to_char(today, 'IYYY-IW')
  from public.sleeves s
  join (select sleeve_id, coalesce(sum(qty), 0) as qty from public.sleeve_movements group by sleeve_id) q
    on q.sleeve_id = s.id
  where q.qty <= s.low_at
  on conflict (dedupe_key) do nothing;

  -- Low cans per flavour. Once a week per flavour.
  insert into public.notifications (kind, severity, title, body, link, dedupe_key)
  select 'low_stock', 'warning',
         'Low stock: ' || p.name,
         a.cans || ' sellable cans left (alert level ' || low_cans || ').',
         '/inventory/lots', 'low:' || p.id || ':' || to_char(today, 'IYYY-IW')
  from public.d2c_availability a join public.products p on p.id = a.product_id
  where p.status = 'published' and a.cans <= low_cans
  on conflict (dedupe_key) do nothing;

  select count(*) into after_count from public.notifications;
  return (after_count - before_count)::integer;
end;
$$;

-- ---------------------------------------------------------------------------
-- Row-level security. Everything new is admin-only, except what the shop
-- must read: active packs of published products.
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array[
    'app_settings', 'sleeves', 'sleeve_movements', 'batches', 'warehouses', 'lots', 'lot_items',
    'stock_movements', 'd2c_packs', 'd2c_pack_items', 'coupons', 'customers', 'customer_addresses',
    'orders', 'order_items', 'payments', 'invoices', 'document_counters', 'notifications'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s: admin only" on public.%I', t, t);
    execute format(
      'create policy "%s: admin only" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
      t, t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;

  -- Admins read and write these directly.
  foreach t in array array[
    'app_settings', 'sleeves', 'batches', 'warehouses', 'd2c_packs', 'd2c_pack_items', 'coupons',
    'customers', 'customer_addresses', 'notifications'
  ] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;

  -- Orders and lots: admins write them, but stock counts and document
  -- numbers change only through the functions above.
  foreach t in array array['lots', 'lot_items', 'orders', 'order_items', 'payments', 'invoices', 'sleeve_movements'] loop
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
  grant select on public.stock_movements, public.document_counters to authenticated;
end $$;

-- cans_left is changed only by the functions (which run as the owner).
revoke update (cans_left, cans_received, sampling_only) on public.lot_items from authenticated;
revoke update on public.lot_items from authenticated;
grant update (product_id, batch_id, mfg_date, boxes_ordered, cans_ordered) on public.lot_items to authenticated;
revoke insert on public.lot_items from authenticated;
grant insert (lot_id, product_id, batch_id, mfg_date, boxes_ordered, cans_ordered) on public.lot_items to authenticated;
-- An issued invoice is never edited; it can only be cancelled.
revoke update, delete on public.invoices from authenticated;
grant update (status) on public.invoices to authenticated;
-- Movements and payments are a ledger: no edits.
revoke update, delete on public.sleeve_movements, public.payments from authenticated;

drop policy if exists "d2c_packs: public reads active" on public.d2c_packs;
create policy "d2c_packs: public reads active" on public.d2c_packs
  for select to anon, authenticated
  using (
    is_active and exists (
      select 1 from public.products p where p.id = product_id and p.status = 'published'
    )
  );
drop policy if exists "d2c_pack_items: public reads active" on public.d2c_pack_items;
create policy "d2c_pack_items: public reads active" on public.d2c_pack_items
  for select to anon, authenticated
  using (exists (select 1 from public.d2c_packs k where k.id = pack_id and k.is_active));
grant select on public.d2c_packs, public.d2c_pack_items to anon;

grant select on public.d2c_availability, public.delivery_areas to anon, authenticated, service_role;
grant select on public.sleeve_stock to authenticated, service_role;

grant usage on sequence public.lot_no_seq, public.order_no_seq to authenticated, service_role;

-- Functions: never callable by a visitor.
revoke all on function public.assert_staff() from public, anon;
revoke all on function public.threshold(text, integer) from public, anon;
revoke all on function public.next_document_number(text) from public, anon;
revoke all on function public.receive_lot(uuid, date, jsonb) from public, anon;
revoke all on function public.receive_return(uuid, uuid, date, jsonb, text) from public, anon;
revoke all on function public.adjust_stock(uuid, integer, text, text) from public, anon;
revoke all on function public.confirm_order(uuid) from public, anon;
revoke all on function public.cancel_order(uuid) from public, anon;
revoke all on function public.run_daily_checks() from public, anon;
grant execute on function public.assert_staff() to authenticated, service_role;
-- anon too: the public view d2c_availability calls it (see 0005a_shop_read.sql).
grant execute on function public.threshold(text, integer) to anon, authenticated, service_role;
grant execute on function public.next_document_number(text) to authenticated, service_role;
grant execute on function public.receive_lot(uuid, date, jsonb) to authenticated, service_role;
grant execute on function public.receive_return(uuid, uuid, date, jsonb, text) to authenticated, service_role;
grant execute on function public.adjust_stock(uuid, integer, text, text) to authenticated, service_role;
grant execute on function public.confirm_order(uuid) to authenticated, service_role;
grant execute on function public.cancel_order(uuid) to authenticated, service_role;
grant execute on function public.run_daily_checks() to authenticated, service_role;
