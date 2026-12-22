-- DUNC admin: delete all test data so the founder can start with real data.
--
-- Run ONE time, by hand, in the Supabase SQL editor. This is NOT a migration.
-- It cannot be undone. Make a backup first (Database > Backups).
--
-- KEPT:    users, role_grants, user_access (people and their access),
--          app_settings (company details, stock rules, alert emails).
-- DELETED: the rows of every other table in the public schema.
--          Document numbers start again at 0001.
--
-- All of it is one block: if any part fails, nothing is deleted.

do $$
declare
  keep constant text[] := array['users', 'role_grants', 'user_access', 'app_settings'];
  tables text;
  seq text;
begin
  -- Stop if a real online payment exists. That is customer money, not test data.
  if to_regclass('public.payments') is not null
     and exists (select 1 from public.payments where method = 'razorpay') then
    raise exception 'A Razorpay payment exists. Nothing was deleted.';
  end if;

  -- Every table that exists now, except the ones to keep.
  select string_agg(format('%I.%I', schemaname, tablename), ', ' order by tablename)
    into tables
    from pg_tables
   where schemaname = 'public'
     and tablename <> all (keep);

  if tables is null then
    raise exception 'No tables found. Nothing was deleted.';
  end if;

  execute 'truncate table ' || tables;
  raise notice 'Cleared: %', tables;

  -- Order, lot and document numbers start again at 1.
  for seq in
    select format('%I.%I', schemaname, sequencename)
      from pg_sequences
     where schemaname = 'public'
       and sequencename in ('lot_no_seq', 'order_no_seq', 'sleeve_order_no_seq', 'doc_no_seq')
  loop
    execute 'alter sequence ' || seq || ' restart with 1';
  end loop;
end $$;

-- Check: every table must show 0 rows, except the four that are kept.
select relname as table_name, n_live_tup as rows_about
  from pg_stat_user_tables
 where schemaname = 'public'
 order by (relname in ('users', 'role_grants', 'user_access', 'app_settings')) desc, relname;
