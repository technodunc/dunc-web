-- Run once in the Supabase SQL editor, after 0005_operations.sql.
--
-- The shop reads the view d2c_availability without signing in. That view calls
-- threshold() to know how many days before expiry stock stops being sellable,
-- and Postgres checks function permission against the caller, not the view.
-- threshold() returns one whole number from the stock rules in Settings
-- (for example 60); it gives no access to any table.
grant execute on function public.threshold(text, integer) to anon;
