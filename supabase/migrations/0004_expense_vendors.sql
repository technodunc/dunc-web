-- DUNC expense manager: saved vendors (people and businesses paid often).
-- Run once in the Supabase SQL editor, after 0003_expenses.sql. Safe to re-run.
-- A transaction still stores the name as plain text (expenses.party), so a
-- one-off name works, and deleting a saved vendor changes no transaction.

create table if not exists public.expense_vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  -- Optional: phone, GST number, what they supply.
  details text check (details is null or char_length(details) <= 200),
  created_at timestamptz not null default now()
);

-- "Acme" and "acme" count as the same vendor.
create unique index if not exists expense_vendors_name_key on public.expense_vendors (lower(name));

alter table public.expense_vendors enable row level security;

drop policy if exists "expense_vendors: admin only" on public.expense_vendors;
create policy "expense_vendors: admin only" on public.expense_vendors
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

revoke all on public.expense_vendors from anon, authenticated;
grant select, insert, update, delete on public.expense_vendors to authenticated;
grant all on public.expense_vendors to service_role;
