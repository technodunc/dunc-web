-- DUNC: users and roles, catalog, content, reviews, storage.
-- Run once in the Supabase SQL editor. Safe to re-run: every statement is
-- written to be idempotent.

-- ---------------------------------------------------------------------------
-- Users, roles, address book
-- ---------------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null unique,
  first_name text,
  last_name text,
  phone text,
  role text not null default 'customer'
    check (role in ('customer', 'admin', 'superadmin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  label text not null default 'Home',
  name text not null,
  phone text not null,
  line1 text not null,
  line2 text,
  city text not null,
  state text not null,
  pincode text not null check (pincode ~ '^\d{6}$'),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists user_addresses_user_id_idx on public.user_addresses (user_id);

-- Email -> role, so the superadmin can grant access before a first sign-in.
create table if not exists public.role_grants (
  email text primary key check (email = lower(email)),
  role text not null check (role in ('admin', 'superadmin')),
  granted_by uuid references public.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- Role checks used by every policy. SECURITY DEFINER so they can read
-- public.users without tripping that table's own policies.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.users
    where id = (select auth.uid()) and role in ('admin', 'superadmin')
  );
$$;

create or replace function public.is_superadmin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.users
    where id = (select auth.uid()) and role = 'superadmin'
  );
$$;

-- Creates the public.users row at first sign-in. A role grant is applied only
-- for Google sign-ins, where Google has verified the email address; any other
-- sign-up method always starts as a customer.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  full_name text := coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', '');
  granted text;
begin
  if new.raw_app_meta_data ->> 'provider' = 'google' then
    select role into granted from public.role_grants where email = lower(new.email);
  end if;

  insert into public.users (id, email, first_name, last_name, role)
  values (
    new.id,
    lower(new.email),
    nullif(coalesce(new.raw_user_meta_data ->> 'given_name', split_part(full_name, ' ', 1)), ''),
    nullif(coalesce(
      new.raw_user_meta_data ->> 'family_name',
      nullif(substr(full_name, length(split_part(full_name, ' ', 1)) + 2), '')
    ), ''),
    coalesce(granted, 'customer')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- The only way to change a role. Superadmin only; superadmins cannot be
-- changed from the app, and nobody can be promoted to superadmin here.
create or replace function public.set_user_role(target_email text, new_role text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  target text := lower(trim(target_email));
begin
  if not public.is_superadmin() then
    raise exception 'Only the superadmin can change roles.' using errcode = '42501';
  end if;
  if new_role not in ('customer', 'admin') then
    raise exception 'Role must be customer or admin.' using errcode = '22023';
  end if;
  if target !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Enter a valid email address.' using errcode = '22023';
  end if;
  if exists (select 1 from public.users where email = target and role = 'superadmin')
     or exists (select 1 from public.role_grants where email = target and role = 'superadmin') then
    raise exception 'The superadmin cannot be changed.' using errcode = '42501';
  end if;

  if new_role = 'admin' then
    insert into public.role_grants (email, role, granted_by)
    values (target, 'admin', (select auth.uid()))
    on conflict (email) do update set role = 'admin', granted_by = excluded.granted_by;
  else
    delete from public.role_grants where email = target;
  end if;

  update public.users set role = new_role, updated_at = now() where email = target;
end;
$$;

revoke all on function public.set_user_role(text, text) from public, anon;
grant execute on function public.set_user_role(text, text) to authenticated;

alter table public.users enable row level security;
alter table public.user_addresses enable row level security;
alter table public.role_grants enable row level security;

drop policy if exists "users: read own or admin" on public.users;
create policy "users: read own or admin" on public.users
  for select to authenticated
  using (id = (select auth.uid()) or public.is_admin());

drop policy if exists "users: update own profile" on public.users;
create policy "users: update own profile" on public.users
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- Column-level lock: a signed-in user can edit their name and phone, never
-- their role or email.
revoke insert, update, delete on public.users from anon, authenticated;
grant update (first_name, last_name, phone) on public.users to authenticated;

drop policy if exists "addresses: own rows" on public.user_addresses;
create policy "addresses: own rows" on public.user_addresses
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "addresses: admin read" on public.user_addresses;
create policy "addresses: admin read" on public.user_addresses
  for select to authenticated
  using (public.is_admin());

drop policy if exists "role_grants: superadmin read" on public.role_grants;
create policy "role_grants: superadmin read" on public.role_grants
  for select to authenticated
  using (public.is_superadmin());
revoke insert, update, delete on public.role_grants from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Catalog
-- ---------------------------------------------------------------------------
create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  name text not null,
  tagline text not null default '',
  description text not null default '',
  tags text[] not null default '{}',
  profile text[] not null default '{}',
  serve text not null default '',
  syrup text not null default '',
  -- Paths inside the product-images bucket.
  image_path text,
  hero_image_path text,
  color_bg text not null default '#b9d532' check (color_bg ~ '^#[0-9a-fA-F]{6}$'),
  color_deep text not null default '#17401a' check (color_deep ~ '^#[0-9a-fA-F]{6}$'),
  color_soft text not null default '#e9f2c0' check (color_soft ~ '^#[0-9a-fA-F]{6}$'),
  -- Where the can's label sits in the product photo, in pixels. Used by the 3D can.
  can_x integer not null default 120 check (can_x >= 0),
  can_y integer not null default 250 check (can_y >= 0),
  can_w integer not null default 330 check (can_w > 0),
  can_h integer not null default 800 check (can_h > 0),
  price_per_can integer not null default 150 check (price_per_can >= 0), -- INR
  stock_qty integer not null default 0 check (stock_qty >= 0),           -- cans
  low_stock_at integer not null default 48 check (low_stock_at >= 0),
  status text not null default 'draft' check (status in ('draft', 'published')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.products enable row level security;

drop policy if exists "products: public reads published" on public.products;
create policy "products: public reads published" on public.products
  for select to anon, authenticated
  using (status = 'published' or public.is_admin());

drop policy if exists "products: admin writes" on public.products;
create policy "products: admin writes" on public.products
  for all to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Content: FAQs and delivery cities
-- ---------------------------------------------------------------------------
create table if not exists public.faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.delivery_cities (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  state text not null,
  -- Leading digits every PIN code in this city starts with, e.g. '56'.
  pin_prefix text not null check (pin_prefix ~ '^\d{1,6}$'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

alter table public.faqs enable row level security;
alter table public.delivery_cities enable row level security;

drop policy if exists "faqs: public read" on public.faqs;
create policy "faqs: public read" on public.faqs
  for select to anon, authenticated using (true);
drop policy if exists "faqs: admin writes" on public.faqs;
create policy "faqs: admin writes" on public.faqs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "cities: public read" on public.delivery_cities;
create policy "cities: public read" on public.delivery_cities
  for select to anon, authenticated using (true);
drop policy if exists "cities: admin writes" on public.delivery_cities;
create policy "cities: admin writes" on public.delivery_cities
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- Reviews: anyone can submit, nothing shows until an admin approves it
-- ---------------------------------------------------------------------------
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 40),
  rating integer not null check (rating between 1 and 5),
  title text check (title is null or char_length(title) <= 80),
  body text not null check (char_length(body) between 20 and 1000),
  liked text[] not null default '{}' check (cardinality(liked) <= 4),
  -- Paths inside the review-photos bucket.
  photos text[] not null default '{}' check (cardinality(photos) <= 3),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  source text,
  created_at timestamptz not null default now()
);
create index if not exists reviews_product_status_idx on public.reviews (product_id, status);

alter table public.reviews enable row level security;

drop policy if exists "reviews: public reads approved" on public.reviews;
create policy "reviews: public reads approved" on public.reviews
  for select to anon, authenticated
  using (status = 'approved' or public.is_admin());

drop policy if exists "reviews: anyone submits pending" on public.reviews;
create policy "reviews: anyone submits pending" on public.reviews
  for insert to anon, authenticated
  with check (status = 'pending' and source is null);

drop policy if exists "reviews: admin moderates" on public.reviews;
create policy "reviews: admin moderates" on public.reviews
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists "reviews: admin deletes" on public.reviews;
create policy "reviews: admin deletes" on public.reviews
  for delete to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Stock: reduced once per confirmed Razorpay payment, server-side only
-- ---------------------------------------------------------------------------
create table if not exists public.processed_payments (
  payment_id text primary key,
  created_at timestamptz not null default now()
);
alter table public.processed_payments enable row level security; -- no policies: server only

-- items: [{"slug": "mint-mojito", "cans": 12}, ...]
-- Returns false when this payment was already processed.
create or replace function public.decrement_stock(p_payment_id text, p_items jsonb)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  item jsonb;
begin
  insert into public.processed_payments (payment_id) values (p_payment_id)
  on conflict (payment_id) do nothing;
  if not found then
    return false;
  end if;

  for item in select * from jsonb_array_elements(p_items) loop
    update public.products
    set stock_qty = greatest(stock_qty - (item ->> 'cans')::integer, 0),
        updated_at = now()
    where slug = item ->> 'slug';
  end loop;
  return true;
end;
$$;

-- Callable only with the server's secret key, never from a browser.
revoke all on function public.decrement_stock(text, jsonb) from public, anon, authenticated;
grant execute on function public.decrement_stock(text, jsonb) to service_role;

-- ---------------------------------------------------------------------------
-- Table privileges. Stated outright so nothing depends on the project's
-- default grants. Row-level security above still decides which rows.
-- ---------------------------------------------------------------------------
grant select on public.products, public.faqs, public.delivery_cities, public.reviews
  to anon, authenticated;
grant insert on public.reviews to anon, authenticated;
grant insert, update, delete on public.products, public.faqs, public.delivery_cities
  to authenticated;
grant update, delete on public.reviews to authenticated;
grant select on public.users, public.user_addresses, public.role_grants to authenticated;
grant insert, update, delete on public.user_addresses to authenticated;
revoke all on public.processed_payments from anon, authenticated;
grant all on public.users, public.user_addresses, public.role_grants, public.products,
  public.faqs, public.delivery_cities, public.reviews, public.processed_payments
  to service_role;

-- ---------------------------------------------------------------------------
-- Storage buckets and their policies
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('product-images', 'product-images', true, 5242880, array['image/webp', 'image/png', 'image/jpeg']),
  ('site-assets', 'site-assets', true, 5242880, array['image/webp', 'image/png', 'image/jpeg', 'image/svg+xml']),
  ('review-photos', 'review-photos', true, 5242880, array['image/webp', 'image/png', 'image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "dunc: admin manages images" on storage.objects;
create policy "dunc: admin manages images" on storage.objects
  for all to authenticated
  using (bucket_id in ('product-images', 'site-assets', 'review-photos') and public.is_admin())
  with check (bucket_id in ('product-images', 'site-assets', 'review-photos') and public.is_admin());

-- Visitors may add review photos (type and size are capped by the bucket),
-- but cannot list, replace or delete anything.
drop policy if exists "dunc: visitors add review photos" on storage.objects;
create policy "dunc: visitors add review photos" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'review-photos' and (storage.foldername(name))[1] = 'submitted');
