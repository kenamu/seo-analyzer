-- Google Search Console OAuth connection: one per user. Secrets only, never
-- exposed to anon/authenticated clients (see 0005_rls_and_grants.sql).
create table public.google_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  google_account_email text not null,
  encrypted_access_token text not null,
  encrypted_refresh_token text not null,
  token_expires_at timestamptz not null,
  scopes text not null,
  connection_status text not null default 'connected'
    check (connection_status in ('connected', 'error', 'revoked')),
  last_verified_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.google_connections is 'Encrypted Google OAuth tokens for Search Console access. Server-only, service_role access exclusively.';

create trigger google_connections_set_updated_at
  before update on public.google_connections
  for each row execute function public.set_updated_at();
