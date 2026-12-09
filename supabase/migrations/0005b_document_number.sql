-- Fix: the variable "fy" had the same name as the column document_counters.fy,
-- so taking an invoice number failed with "column reference fy is ambiguous".
-- Safe to run more than once. It changes one function and no data.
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
