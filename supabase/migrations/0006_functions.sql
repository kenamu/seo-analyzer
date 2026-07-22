-- Atomically swap which property is selected for a user. Runs as a single
-- transaction so a property_id that isn't owned by the user raises and rolls
-- back both statements, rather than leaving zero or two properties selected.
create or replace function public.select_search_console_property (p_user_id uuid, p_property_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_updated int;
begin
  update public.search_console_properties
  set is_selected = false
  where user_id = p_user_id
    and is_selected = true
    and id <> p_property_id;

  update public.search_console_properties
  set is_selected = true
  where id = p_property_id
    and user_id = p_user_id;

  get diagnostics v_updated = row_count;

  if v_updated = 0 then
    raise exception 'property % not found or not owned by user %', p_property_id, p_user_id;
  end if;
end;
$$;

revoke all on function public.select_search_console_property (uuid, uuid) from public, authenticated, anon;
grant execute on function public.select_search_console_property (uuid, uuid) to service_role;
