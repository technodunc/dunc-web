-- DUNC orders: one row per checkout, so the admin portal can show a
-- customer's order history. Run once in the Supabase SQL editor, after
-- 0001_catalog.sql. Safe to re-run.
--
-- A row is written as "pending" when the shop creates the Razorpay order and
-- becomes "paid" once the payment signature is verified. Both writes use the
-- server's secret key; no browser can insert or change an order.

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  razorpay_order_id text not null unique,
  razorpay_payment_id text,
  status text not null default 'pending' check (status in ('pending', 'paid')),
  -- Checkout is guest for now, so orders are matched to accounts by email.
  email text not null,
  name text not null,
  phone text not null,
  address text not null,
  city text not null,
  pincode text not null,
  delivery_note text,
  -- [{"slug": "...", "name": "...", "pack": 6, "qty": 1, "subscribe": false, "amount": 900}]
  items jsonb not null,
  subtotal integer not null check (subtotal >= 0),
  delivery integer not null check (delivery >= 0),
  total integer not null check (total >= 0),
  created_at timestamptz not null default now(),
  paid_at timestamptz
);

create index if not exists orders_email_idx on public.orders (lower(email), created_at desc);

alter table public.orders enable row level security;

drop policy if exists "orders: admin read" on public.orders;
create policy "orders: admin read" on public.orders
  for select to authenticated
  using (public.is_admin());

revoke all on public.orders from anon, authenticated;
grant select on public.orders to authenticated;
grant all on public.orders to service_role;
