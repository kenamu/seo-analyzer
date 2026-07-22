-- Enable RLS everywhere.
alter table public.profiles enable row level security;
alter table public.google_connections enable row level security;
alter table public.search_console_properties enable row level security;
alter table public.oauth_states enable row level security;

-- ---------------------------------------------------------------------------
-- profiles: owner can read and update their own row. No client insert/delete
-- (the row is created by the on_auth_user_created trigger and never deleted
-- directly by clients; cascades from auth.users on account deletion).
-- ---------------------------------------------------------------------------
revoke insert, delete on public.profiles from authenticated, anon;

create policy profiles_select_own on public.profiles
  for select using (auth.uid () = id);

create policy profiles_update_own on public.profiles
  for update using (auth.uid () = id)
  with check (auth.uid () = id);

-- ---------------------------------------------------------------------------
-- google_connections: secrets table. No RLS policies are defined, which means
-- authenticated/anon have zero row access regardless of ownership. Table-level
-- grants are revoked entirely as belt-and-suspenders, since Supabase's default
-- privileges otherwise grant table access to anon/authenticated independent of
-- RLS. All reads/writes happen exclusively through the service-role client in
-- server-only code, always filtered by a user_id derived from the verified
-- session (never a client-supplied value).
-- ---------------------------------------------------------------------------
revoke all on public.google_connections from authenticated, anon;
grant all on public.google_connections to service_role;

-- ---------------------------------------------------------------------------
-- search_console_properties: non-secret. Owner can read and update (for
-- selection-state changes, though selection itself is done via the
-- select_search_console_property() RPC below). No client insert/delete:
-- discovery inserts and disconnect deletes happen only via service_role.
-- ---------------------------------------------------------------------------
revoke insert, delete on public.search_console_properties from authenticated, anon;

create policy properties_select_own on public.search_console_properties
  for select using (auth.uid () = user_id);

create policy properties_update_own on public.search_console_properties
  for update using (auth.uid () = user_id)
  with check (auth.uid () = user_id);

-- ---------------------------------------------------------------------------
-- oauth_states: secrets table, same treatment as google_connections. State
-- issuance/consumption happens only via service_role in the authorize/callback
-- route handlers.
-- ---------------------------------------------------------------------------
revoke all on public.oauth_states from authenticated, anon;
grant all on public.oauth_states to service_role;
