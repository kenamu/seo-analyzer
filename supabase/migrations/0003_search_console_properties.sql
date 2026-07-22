create type public.property_type as enum ('domain', 'url_prefix');

create table public.search_console_properties (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  google_connection_id uuid not null references public.google_connections (id) on delete cascade,
  site_url text not null,
  property_type public.property_type not null,
  permission_level text not null,
  is_selected boolean not null default false,
  discovered_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, site_url)
);

comment on table public.search_console_properties is 'Search Console properties discovered for a user''s connected Google account.';
comment on column public.search_console_properties.site_url is 'Exact siteUrl string as returned by the Search Console API, e.g. sc-domain:example.com or https://example.com/.';

-- Enforce at most one selected property per user at the database level.
create unique index search_console_properties_one_selected_per_user
  on public.search_console_properties (user_id)
  where (is_selected = true);

create trigger search_console_properties_set_updated_at
  before update on public.search_console_properties
  for each row execute function public.set_updated_at();
