-- 0008: keep each user's Google photo, so other people in the portal can see it.
--
-- Run once in the Supabase SQL editor. Safe to run again.
--
-- The photo address is copied from the Google sign-in data by the database
-- itself. No user can write this column: there is no update grant on it.

alter table public.users
  add column if not exists google_photo_url text
    check (
      google_photo_url is null
      or (char_length(google_photo_url) <= 500
          and google_photo_url ~ '^https://[a-z0-9.-]+\.googleusercontent\.com/')
    );

-- The photo address in a user's sign-in data. Only an https address on
-- Google's own image host is accepted, because it is put into an <img src>.
create or replace function public.google_photo_of(meta jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p ~ '^https://[a-z0-9.-]+\.googleusercontent\.com/' and char_length(p) <= 500 then p
  end
  from (select coalesce(meta ->> 'avatar_url', meta ->> 'picture') as p) s;
$$;
revoke all on function public.google_photo_of(jsonb) from public, anon, authenticated;

-- Called after a sign-in. A user can stamp only their own row. It now also
-- refreshes the Google photo, so a new photo on the Google account shows
-- after the next sign-in.
create or replace function public.touch_login()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.users u
     set last_login_at = now(),
         google_photo_url = (
           select public.google_photo_of(a.raw_user_meta_data)
             from auth.users a
            where a.id = u.id
         )
   where u.id = (select auth.uid());
$$;
revoke all on function public.touch_login() from public, anon;
grant execute on function public.touch_login() to authenticated;

-- People who signed in before this migration.
update public.users u
   set google_photo_url = public.google_photo_of(a.raw_user_meta_data)
  from auth.users a
 where a.id = u.id
   and u.google_photo_url is distinct from public.google_photo_of(a.raw_user_meta_data);
