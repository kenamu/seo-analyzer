-- Phase 1 security remediation: make Google connection/property state writable
-- only through service-role-only transactional functions.

alter table public.google_connections
  add column google_subject text;

alter table public.google_connections
  add constraint google_connections_google_subject_nonempty
  check (google_subject is null or btrim(google_subject) <> '');

comment on column public.google_connections.google_subject is
  'Immutable Google OpenID Connect subject. Legacy rows are NULL until reconnected.';

-- A property must reference a connection owned by the same application user.
alter table public.google_connections
  add constraint google_connections_id_user_id_key unique (id, user_id);

alter table public.search_console_properties
  drop constraint search_console_properties_google_connection_id_fkey;

alter table public.search_console_properties
  add constraint search_console_properties_connection_owner_fkey
  foreign key (google_connection_id, user_id)
  references public.google_connections (id, user_id)
  on delete cascade;

-- Browser clients may read their properties, but all writes are server-only.
drop policy if exists properties_update_own on public.search_console_properties;
revoke insert, update, delete on public.search_console_properties from authenticated, anon;

-- Profile state, especially onboarding_completed, is server-controlled.
drop policy if exists profiles_update_own on public.profiles;
revoke insert, update, delete on public.profiles from authenticated, anon;

-- Save a validated Google connection and replace its discovered property set in
-- one transaction. Existing selections survive only while the site remains in
-- the current Google sites.list response.
create or replace function public.save_google_connection_and_reconcile_properties(
  p_user_id uuid,
  p_google_subject text,
  p_google_account_email text,
  p_encrypted_access_token text,
  p_encrypted_refresh_token text,
  p_token_expires_at timestamptz,
  p_scopes text,
  p_properties jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_connection_id uuid;
begin
  if p_google_subject is null or btrim(p_google_subject) = '' then
    raise exception 'google subject is required';
  end if;

  if jsonb_typeof(p_properties) <> 'array' then
    raise exception 'properties must be a JSON array';
  end if;

  insert into public.google_connections (
    user_id,
    google_subject,
    google_account_email,
    encrypted_access_token,
    encrypted_refresh_token,
    token_expires_at,
    scopes,
    connection_status,
    last_verified_at,
    last_error
  ) values (
    p_user_id,
    p_google_subject,
    p_google_account_email,
    p_encrypted_access_token,
    p_encrypted_refresh_token,
    p_token_expires_at,
    p_scopes,
    'connected',
    now(),
    null
  )
  on conflict (user_id) do update set
    google_subject = excluded.google_subject,
    google_account_email = excluded.google_account_email,
    encrypted_access_token = excluded.encrypted_access_token,
    encrypted_refresh_token = excluded.encrypted_refresh_token,
    token_expires_at = excluded.token_expires_at,
    scopes = excluded.scopes,
    connection_status = 'connected',
    last_verified_at = now(),
    last_error = null
  returning id into v_connection_id;

  create temporary table phase1_discovered_properties (
    site_url text primary key,
    property_type public.property_type not null,
    permission_level text not null
  ) on commit drop;

  insert into phase1_discovered_properties (site_url, property_type, permission_level)
  select site_url, property_type::public.property_type, permission_level
  from jsonb_to_recordset(p_properties) as property(
    site_url text,
    property_type text,
    permission_level text
  )
  where site_url is not null
    and btrim(site_url) <> ''
    and permission_level is not null
    and btrim(permission_level) <> '';

  insert into public.search_console_properties (
    user_id,
    google_connection_id,
    site_url,
    property_type,
    permission_level,
    discovered_at
  )
  select
    p_user_id,
    v_connection_id,
    site_url,
    property_type,
    permission_level,
    now()
  from phase1_discovered_properties
  on conflict (user_id, site_url) do update set
    google_connection_id = excluded.google_connection_id,
    property_type = excluded.property_type,
    permission_level = excluded.permission_level,
    discovered_at = excluded.discovered_at;

  delete from public.search_console_properties property
  where property.user_id = p_user_id
    and property.google_connection_id = v_connection_id
    and not exists (
      select 1
      from phase1_discovered_properties discovered
      where discovered.site_url = property.site_url
    );

  update public.profiles
  set onboarding_completed = exists (
    select 1
    from public.search_console_properties property
    where property.user_id = p_user_id
      and property.google_connection_id = v_connection_id
      and property.is_selected = true
  )
  where id = p_user_id;

  return v_connection_id;
end;
$$;

-- Selection and onboarding completion are one all-or-nothing operation.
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
  set is_selected = (id = p_property_id)
  where user_id = p_user_id
    and google_connection_id = v_connection_id
    and (is_selected = true or id = p_property_id);

  update public.profiles
  set onboarding_completed = true
  where id = p_user_id;

  if not found then
    raise exception 'profile not found';
  end if;
end;
$$;

-- Local disconnect is atomic; remote Google revocation is attempted by the
-- server before this function is called and never prevents local cleanup.
create or replace function public.disconnect_google_connection(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  delete from public.google_connections
  where user_id = p_user_id;

  update public.profiles
  set onboarding_completed = false
  where id = p_user_id;

  if not found then
    raise exception 'profile not found';
  end if;
end;
$$;

revoke all on function public.save_google_connection_and_reconcile_properties(
  uuid, text, text, text, text, timestamptz, text, jsonb
) from public, authenticated, anon;
grant execute on function public.save_google_connection_and_reconcile_properties(
  uuid, text, text, text, text, timestamptz, text, jsonb
) to service_role;

revoke all on function public.select_search_console_property(uuid, uuid)
  from public, authenticated, anon;
grant execute on function public.select_search_console_property(uuid, uuid)
  to service_role;

revoke all on function public.disconnect_google_connection(uuid)
  from public, authenticated, anon;
grant execute on function public.disconnect_google_connection(uuid)
  to service_role;
