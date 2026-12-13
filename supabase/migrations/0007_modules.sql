-- DUNC: the founder's module structure.
--
-- Run once in the Supabase SQL editor, after 0006_cleanup.sql.
-- The shop and the admin stop working from the moment this runs until the
-- matching code is deployed. Deploy the code directly after it.
--
-- 1. Renames: products -> items, d2c_packs -> store_packs,
--    d2c_pack_items -> store_pack_items, d2c_availability -> store_availability,
--    expense_vendors -> vendors. Column names (product_id) do not change.
-- 2. Vendors: more types and contact details.
-- 3. Purchases: cost per can, expected date, sleeve purchase orders,
--    reorder level per item, dismissed reorder suggestions.
-- 4. Access: view / edit per module for each admin. Profile fields.
-- 5. Documents: one table and one private storage bucket.

begin;

-- ---------------------------------------------------------------------------
-- 1. Renames
-- ---------------------------------------------------------------------------
alter table public.products rename to items;
alter table public.d2c_packs rename to store_packs;
alter table public.d2c_pack_items rename to store_pack_items;
alter view public.d2c_availability rename to store_availability;
alter table public.expense_vendors rename to vendors;

alter table public.store_packs rename constraint d2c_packs_product_id_fkey to store_packs_product_id_fkey;
alter index if exists public.products_sku_key rename to items_sku_key;
alter index if exists public.d2c_packs_product_idx rename to store_packs_product_idx;
alter index if exists public.expense_vendors_name_key rename to vendors_name_key;

-- Functions name their tables in text, so they are written again with the
-- new names. The logic is the same as in 0005_operations.sql.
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
  prod public.items%rowtype;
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
    select * into prod from public.items where id = li.product_id;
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
  prod public.items%rowtype;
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
    select * into prod from public.items where id = (item ->> 'product_id')::uuid;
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
    from public.order_items i join public.items p on p.id = i.product_id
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
         '/purchases/orders/' || l.id, 'expired:' || x.id
  from public.lot_items x
  join public.lots l on l.id = x.lot_id and l.status = 'received'
  join public.items p on p.id = x.product_id
  left join public.batches b on b.id = x.batch_id
  where x.cans_left > 0 and x.expiry_date <= today
  on conflict (dedupe_key) do nothing;

  -- Sampling only: close to expiry, or returned. Repeats every day until gone.
  insert into public.notifications (kind, severity, title, body, link, dedupe_key)
  select 'push_to_sampling', 'warning',
         'Use for sampling: ' || x.cans_left || ' cans of ' || p.name,
         'Batch ' || coalesce(b.code, '?') || ', ' || (x.expiry_date - today) || ' days left'
           || case when x.sampling_only then ' (returned stock)' else '' end || '.',
         '/purchases/orders/' || l.id, 'sampling:' || x.id || ':' || today
  from public.lot_items x
  join public.lots l on l.id = x.lot_id and l.status = 'received'
  join public.items p on p.id = x.product_id
  left join public.batches b on b.id = x.batch_id
  where x.cans_left > 0 and x.expiry_date > today
    and (x.sampling_only or x.expiry_date - today < min_days)
  on conflict (dedupe_key) do nothing;

  -- Sitting in the warehouse too long. Counted from arrival, daily.
  insert into public.notifications (kind, severity, title, body, link, dedupe_key)
  select 'stock_age', 'warning',
         p.name || ': ' || x.cans_left || ' cans in the warehouse for ' || (today - l.received_at) || ' days',
         'Lot ' || l.code || ', batch ' || coalesce(b.code, '?') || '. Push this stock out first.',
         '/purchases/orders/' || l.id, 'age:' || x.id || ':' || today
  from public.lot_items x
  join public.lots l on l.id = x.lot_id and l.status = 'received'
  join public.items p on p.id = x.product_id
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
  join public.items p on p.id = x.product_id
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
         '/purchases/sleeves', 'sleeves:' || s.id || ':' || to_char(today, 'IYYY-IW')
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
         '/purchases', 'low:' || p.id || ':' || to_char(today, 'IYYY-IW')
  from public.store_availability a join public.items p on p.id = a.product_id
  where p.status = 'published' and a.cans <= low_cans
  on conflict (dedupe_key) do nothing;

  select count(*) into after_count from public.notifications;
  return (after_count - before_count)::integer;
end;
$$;

-- Old notifications keep working: point their links at the new screens.
update public.notifications set link = replace(link, '/inventory/lots/', '/purchases/orders/') where link like '/inventory/lots/%';
update public.notifications set link = '/purchases' where link = '/inventory/lots';
update public.notifications set link = '/purchases/sleeves' where link = '/inventory/sleeves';

-- ---------------------------------------------------------------------------
-- 2. Vendors: type and contact details
-- ---------------------------------------------------------------------------
alter table public.vendors drop constraint if exists expense_vendors_kind_check;
alter table public.vendors drop constraint if exists vendors_kind_check;
alter table public.vendors
  add constraint vendors_kind_check
    check (kind in ('manufacturer', 'sleeve', 'packaging', 'logistics', 'service', 'other')),
  add column if not exists contact_person text check (char_length(contact_person) <= 80),
  add column if not exists phone text check (char_length(phone) <= 20),
  add column if not exists email text check (char_length(email) <= 120),
  add column if not exists gstin text check (gstin is null or gstin ~ '^[0-9A-Z]{15}$'),
  add column if not exists is_active boolean not null default true;

-- ---------------------------------------------------------------------------
-- 3. Purchases
-- ---------------------------------------------------------------------------
-- Reorder level: below this many sellable cans, the portal suggests a
-- purchase order. 0 = no suggestion.
alter table public.items
  add column if not exists reorder_at integer not null default 0 check (reorder_at >= 0),
  add column if not exists reorder_qty integer not null default 0 check (reorder_qty >= 0);

-- What one can costs DUNC on this purchase order line, GST excluded.
alter table public.lot_items
  add column if not exists unit_cost numeric(10, 2) not null default 0 check (unit_cost >= 0);
grant insert (unit_cost), update (unit_cost) on public.lot_items to authenticated;

alter table public.lots add column if not exists expected_at date;

-- A purchase order for sleeves. Sleeve stock changes only when it is completed.
create sequence if not exists public.sleeve_order_no_seq;
create table if not exists public.sleeve_orders (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('SPO-' || lpad(nextval('public.sleeve_order_no_seq')::text, 4, '0')),
  sleeve_id uuid not null references public.sleeves (id) on delete restrict,
  vendor_id uuid references public.vendors (id) on delete set null,
  qty integer not null check (qty > 0),
  unit_cost numeric(10, 2) not null default 0 check (unit_cost >= 0),
  status text not null default 'open' check (status in ('open', 'in_progress', 'completed', 'cancelled')),
  ordered_at date not null default public.today_ist(),
  expected_at date,
  completed_at date,
  qty_received integer check (qty_received >= 0),
  note text check (char_length(note) <= 300),
  created_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists sleeve_orders_status_idx on public.sleeve_orders (status, ordered_at desc);

-- Mark a sleeve purchase order done: the sleeves enter stock.
create or replace function public.complete_sleeve_order(p_order uuid, p_qty integer, p_date date)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  o public.sleeve_orders%rowtype;
begin
  perform public.assert_staff();
  select * into o from public.sleeve_orders where id = p_order for update;
  if not found then
    raise exception 'Purchase order not found.' using errcode = 'P0002';
  end if;
  if o.status not in ('open', 'in_progress') then
    raise exception 'This purchase order is already completed or cancelled.' using errcode = '22023';
  end if;
  if p_qty is null or p_qty <= 0 then
    raise exception 'Quantity received must be more than zero.' using errcode = '22023';
  end if;
  if p_date > public.today_ist() then
    raise exception 'The received date cannot be in the future.' using errcode = '22023';
  end if;
  insert into public.sleeve_movements (sleeve_id, kind, qty, vendor_id, note)
  values (o.sleeve_id, 'received', p_qty, o.vendor_id, 'Purchase order ' || o.code);
  update public.sleeve_orders
  set status = 'completed', completed_at = p_date, qty_received = p_qty
  where id = p_order;
end;
$$;
revoke all on function public.complete_sleeve_order(uuid, integer, date) from public, anon;
grant execute on function public.complete_sleeve_order(uuid, integer, date) to authenticated, service_role;

-- A reorder suggestion the admin denied. It stays hidden until this date.
create table if not exists public.reorder_dismissals (
  kind text not null check (kind in ('item', 'sleeve')),
  ref_id uuid not null,
  hidden_until date not null,
  dismissed_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (kind, ref_id)
);

-- ---------------------------------------------------------------------------
-- 4. Access per module, profile fields
-- ---------------------------------------------------------------------------
create table if not exists public.user_access (
  user_id uuid not null references public.users (id) on delete cascade,
  module text not null check (module in (
    'dashboard', 'items', 'inventory', 'batches', 'sales', 'purchases',
    'expenses', 'distribution', 'store', 'docs', 'settings'
  )),
  can_view boolean not null default false,
  can_edit boolean not null default false,
  updated_by uuid references public.users (id) on delete set null default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (user_id, module),
  -- Edit without view makes no sense.
  check (can_view or not can_edit)
);
alter table public.user_access enable row level security;
drop policy if exists "user_access: read own or superadmin" on public.user_access;
create policy "user_access: read own or superadmin" on public.user_access
  for select to authenticated
  using (user_id = (select auth.uid()) or public.is_superadmin());
-- Only the superadmin changes access. Nobody can grant access to themself.
drop policy if exists "user_access: superadmin writes" on public.user_access;
create policy "user_access: superadmin writes" on public.user_access
  for all to authenticated
  using (public.is_superadmin() and user_id <> (select auth.uid()))
  with check (public.is_superadmin() and user_id <> (select auth.uid()));
revoke all on public.user_access from anon, authenticated;
grant select, insert, update, delete on public.user_access to authenticated;
grant all on public.user_access to service_role;

alter table public.users
  add column if not exists bio text check (char_length(bio) <= 300),
  add column if not exists avatar_path text check (char_length(avatar_path) <= 200),
  add column if not exists last_login_at timestamptz;
grant update (bio, avatar_path) on public.users to authenticated;

-- Called after a sign-in. A user can stamp only their own row.
create or replace function public.touch_login()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.users set last_login_at = now() where id = (select auth.uid());
$$;
revoke all on function public.touch_login() from public, anon;
grant execute on function public.touch_login() to authenticated;

-- Profile photos: public to read, each user writes only inside their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "dunc: user manages own avatar" on storage.objects;
create policy "dunc: user manages own avatar" on storage.objects
  for all to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------------------
-- 5. Documents
-- ---------------------------------------------------------------------------
create sequence if not exists public.doc_no_seq;
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  code text not null unique default ('DOC-' || lpad(nextval('public.doc_no_seq')::text, 5, '0')),
  name text not null check (char_length(name) between 1 and 120),
  category text not null default 'other' check (category in (
    'purchase', 'sales', 'item', 'batch', 'vendor', 'customer', 'expense', 'logistics', 'legal', 'other'
  )),
  -- A free reference: a purchase order number, an invoice number, a vendor name.
  ref text check (char_length(ref) <= 80),
  note text check (char_length(note) <= 300),
  doc_date date not null default public.today_ist(),
  path text not null unique,
  mime text not null,
  size_bytes integer not null check (size_bytes > 0),
  uploaded_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists documents_date_idx on public.documents (doc_date desc);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array[
  'application/pdf', 'image/webp', 'image/png', 'image/jpeg', 'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "dunc: admin manages documents" on storage.objects;
create policy "dunc: admin manages documents" on storage.objects
  for all to authenticated
  using (bucket_id = 'documents' and public.is_admin())
  with check (bucket_id = 'documents' and public.is_admin());

-- ---------------------------------------------------------------------------
-- Row level security and grants for the new tables
-- ---------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['sleeve_orders', 'reorder_dismissals', 'documents'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s: admin only" on public.%I', t, t);
    execute format(
      'create policy "%s: admin only" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())',
      t, t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
-- Received quantity and date are set only by complete_sleeve_order.
revoke update on public.sleeve_orders from authenticated;
grant update (vendor_id, qty, unit_cost, expected_at, note, status) on public.sleeve_orders to authenticated;
grant usage on sequence public.sleeve_order_no_seq, public.doc_no_seq to authenticated, service_role;

-- Admins who exist today keep what they had: view and edit on every module.
-- An admin added after this starts with no access until the superadmin ticks modules.
insert into public.user_access (user_id, module, can_view, can_edit)
select u.id, m.module, true, true
from public.users u
cross join unnest(array[
  'dashboard', 'items', 'inventory', 'batches', 'sales', 'purchases',
  'expenses', 'distribution', 'store', 'docs', 'settings'
]) as m(module)
where u.role = 'admin'
on conflict (user_id, module) do nothing;

commit;
