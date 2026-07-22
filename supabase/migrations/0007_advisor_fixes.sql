-- Fix advisor findings from the initial schema.

-- 1. set_updated_at was missing a pinned search_path.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 2. handle_new_user is a trigger function only; it must not be directly
-- callable via PostgREST RPC by anon/authenticated.
revoke all on function public.handle_new_user () from public, anon, authenticated;

-- 3. Covering index for the search_console_properties -> google_connections FK.
create index search_console_properties_google_connection_id_idx
  on public.search_console_properties (google_connection_id);

-- 4. Re-create RLS policies wrapping auth.uid() in a scalar subquery so it's
-- evaluated once per query instead of once per row.
drop policy profiles_select_own on public.profiles;
drop policy profiles_update_own on public.profiles;

create policy profiles_select_own on public.profiles
  for select using ((select auth.uid ()) = id);

create policy profiles_update_own on public.profiles
  for update using ((select auth.uid ()) = id)
  with check ((select auth.uid ()) = id);

drop policy properties_select_own on public.search_console_properties;
drop policy properties_update_own on public.search_console_properties;

create policy properties_select_own on public.search_console_properties
  for select using ((select auth.uid ()) = user_id);

create policy properties_update_own on public.search_console_properties
  for update using ((select auth.uid ()) = user_id)
  with check ((select auth.uid ()) = user_id);
