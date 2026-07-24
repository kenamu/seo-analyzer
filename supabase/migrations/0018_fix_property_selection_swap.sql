-- select_search_console_property (introduced by the phase1 security
-- remediation migration) swapped is_selected in a single UPDATE:
--
--   update public.search_console_properties
--   set is_selected = (id = p_property_id)
--   where user_id = p_user_id
--     and google_connection_id = v_connection_id
--     and (is_selected = true or id = p_property_id)
--
-- A same-statement swap of a value guarded by a non-deferrable unique index
-- (search_console_properties_one_selected_per_user, at most one
-- is_selected=true per user) is order-dependent: Postgres checks the unique
-- constraint per row as it updates, not once at the end of the statement, so
-- this raised "duplicate key value violates unique constraint" whenever a
-- user tried to switch from one already-selected property to another.
-- Selecting a property for the first time (no prior selection) never hit
-- this, which is why it went unnoticed until a real property switch.
--
-- Fixed by splitting back into two statements in a fixed order: clear the
-- old selection first, then set the new one -- never a transient duplicate.
create or replace function public.select_search_console_property(
  p_user_id uuid,
  p_property_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_connection_id uuid;
begin
  select connection.id into v_connection_id
  from public.google_connections connection
  join public.search_console_properties property
    on property.google_connection_id = connection.id
   and property.user_id = connection.user_id
  where connection.user_id = p_user_id
    and property.id = p_property_id
    and connection.connection_status = 'connected'
  for update of connection, property;

  if v_connection_id is null then
    raise exception 'property not found on active connection';
  end if;

  update public.search_console_properties
  set is_selected = false
  where user_id = p_user_id
    and google_connection_id = v_connection_id
    and is_selected = true
    and id <> p_property_id;

  update public.search_console_properties
  set is_selected = true
  where id = p_property_id
    and user_id = p_user_id
    and google_connection_id = v_connection_id;

  update public.profiles
  set onboarding_completed = true
  where id = p_user_id;

  if not found then
    raise exception 'profile not found';
  end if;
end;
$$;
