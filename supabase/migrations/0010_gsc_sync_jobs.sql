create table public.gsc_sync_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  google_connection_id uuid not null,
  search_console_property_id uuid not null,
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed')),
  sync_type text not null
    check (sync_type in ('initial', 'manual', 'scheduled')),
  requested_start_date date not null,
  requested_end_date date not null,
  actual_start_date date,
  actual_end_date date,
  started_at timestamptz,
  completed_at timestamptz,
  rows_processed integer not null default 0,
  daily_rows integer not null default 0,
  query_rows integer not null default 0,
  page_rows integer not null default 0,
  query_page_rows integer not null default 0,
  error_code text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- Both composite FKs enforce the job belongs to the same user as the
  -- property/connection it references, matching the pattern established in
  -- migrations 0008/0009 -- ownership is a database guarantee, not a
  -- route-handler filter.
  constraint gsc_sync_jobs_property_owner_fkey
    foreign key (search_console_property_id, user_id)
    references public.search_console_properties (id, user_id)
    on delete cascade,
  constraint gsc_sync_jobs_connection_owner_fkey
    foreign key (google_connection_id, user_id)
    references public.google_connections (id, user_id)
    on delete cascade
);

comment on table public.gsc_sync_jobs is 'One row per Search Console data sync attempt (initial/manual/scheduled).';

-- The sync-lock mechanism: at most one queued/running job per property,
-- enforced by Postgres itself. Starting a job is a single INSERT; a second
-- concurrent attempt gets a unique-violation and the caller fetches the
-- existing active job instead of starting a duplicate (see lib/gsc/sync-lock.ts).
create unique index gsc_sync_jobs_one_active_per_property
  on public.gsc_sync_jobs (search_console_property_id)
  where (status in ('queued', 'running'));

create index gsc_sync_jobs_property_created_idx
  on public.gsc_sync_jobs (search_console_property_id, created_at desc);

create trigger gsc_sync_jobs_set_updated_at
  before update on public.gsc_sync_jobs
  for each row execute function public.set_updated_at();
