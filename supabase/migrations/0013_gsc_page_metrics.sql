create table public.gsc_page_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  search_console_property_id uuid not null,
  metric_date date not null,
  page text not null,
  search_type text not null default 'web',
  clicks numeric not null default 0,
  impressions numeric not null default 0,
  ctr numeric not null default 0,
  position numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (search_console_property_id, metric_date, page, search_type),
  constraint gsc_page_metrics_property_owner_fkey
    foreign key (search_console_property_id, user_id)
    references public.search_console_properties (id, user_id)
    on delete cascade
);

create index gsc_page_metrics_property_date_idx
  on public.gsc_page_metrics (search_console_property_id, metric_date);

create index gsc_page_metrics_property_page_idx
  on public.gsc_page_metrics (search_console_property_id, page);

create trigger gsc_page_metrics_set_updated_at
  before update on public.gsc_page_metrics
  for each row execute function public.set_updated_at();
