-- DUNC expense manager, and removal of the FAQ table.
-- Run once in the Supabase SQL editor, after 0002_orders.sql. Safe to re-run.

-- ---------------------------------------------------------------------------
-- FAQs now live in the code (src/lib/site.ts). THIS DELETES THE TABLE and the
-- six rows in it; the same six questions are already in the code.
-- ---------------------------------------------------------------------------
drop table if exists public.faqs;

-- ---------------------------------------------------------------------------
-- Categories: a name and an emoji, managed in the admin portal
-- ---------------------------------------------------------------------------
create table if not exists public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 40),
  emoji text not null default '🧾' check (char_length(emoji) between 1 and 16),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Transactions: money going out (an expense) or coming in
-- ---------------------------------------------------------------------------
create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  direction text not null default 'outgoing' check (direction in ('outgoing', 'incoming')),
  category_id uuid references public.expense_categories (id) on delete set null,
  amount numeric(12, 2) not null check (amount > 0),
  -- Who was paid, or who paid.
  party text,
  paid_at timestamptz not null default now(),
  -- Path inside the private "receipts" storage bucket.
  receipt_path text,
  notes text,
  created_by uuid references public.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists expenses_paid_at_idx on public.expenses (paid_at desc);
create index if not exists expenses_category_idx on public.expenses (category_id);

alter table public.expense_categories enable row level security;
alter table public.expenses enable row level security;

drop policy if exists "expense_categories: admin only" on public.expense_categories;
create policy "expense_categories: admin only" on public.expense_categories
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "expenses: admin only" on public.expenses;
create policy "expenses: admin only" on public.expenses
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.expense_categories, public.expenses from anon, authenticated;
grant select, insert, update, delete on public.expense_categories, public.expenses to authenticated;
grant all on public.expense_categories, public.expenses to service_role;

insert into public.expense_categories (name, emoji)
values
  ('Ingredients', '🍋'),
  ('Packaging', '🥫'),
  ('Manufacturing', '🏭'),
  ('Shipping', '🚚'),
  ('Marketing', '📣'),
  ('Salaries', '👥'),
  ('Rent', '🏠'),
  ('Software', '💻'),
  ('Sales', '💰'),
  ('Other', '🧾')
on conflict (name) do nothing;

-- ---------------------------------------------------------------------------
-- Receipts: a PRIVATE bucket. Only admins can upload, view or delete, and
-- the portal shows a receipt through a short-lived signed link.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880,
        array['image/webp', 'image/png', 'image/jpeg', 'application/pdf'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "dunc: admin manages receipts" on storage.objects;
create policy "dunc: admin manages receipts" on storage.objects
  for all to authenticated
  using (bucket_id = 'receipts' and public.is_admin())
  with check (bucket_id = 'receipts' and public.is_admin());
