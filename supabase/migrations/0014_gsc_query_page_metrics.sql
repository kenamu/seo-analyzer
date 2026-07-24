create table public.gsc_query_page_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  search_console_property_id uuid not null,
  metric_date date not null,
  query text not null,
  page text not null,
  search_type text not null default 'web',
  clicks numeric not null default 0,
  impressions numeric not null default 0,
  ctr numeric not null default 0,
  position numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (search_console_property_id, metric_date, query, page, search_type),
  constraint gsc_query_page_metrics_property_owner_fkey
    foreign key (search_console_property_id, user_id)
    references public.search_console_properties (id, user_id)
    on delete cascade
);

comment on table public.gsc_query_page_metrics is 'Imported for future analysis; not surfaced in the Phase 2 dashboard.';

create index gsc_query_page_metrics_property_date_idx
  on public.gsc_query_page_metrics (search_console_property_id, metric_date);

create index gsc_query_page_metrics_property_query_page_idx
  on public.gsc_query_page_metrics (search_console_property_id, query, page);

create trigger gsc_query_page_metrics_set_updated_at
  before update on public.gsc_query_page_metrics
  for each row execute function public.set_updated_at();
