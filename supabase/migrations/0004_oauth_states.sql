-- Short-lived, single-use CSRF state values for the Google OAuth authorization flow.
create table public.oauth_states (
  state text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  consumed_at timestamptz
);

comment on table public.oauth_states is 'Single-use, expiring state values binding a Google OAuth authorization attempt to a logged-in user.';

-- Speeds up cleanup of stale/expired rows for a user before issuing a new state.
create index oauth_states_user_id_idx on public.oauth_states (user_id);
