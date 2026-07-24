alter table public.gsc_sync_jobs enable row level security;
alter table public.gsc_daily_metrics enable row level security;
alter table public.gsc_query_metrics enable row level security;
alter table public.gsc_page_metrics enable row level security;
alter table public.gsc_query_page_metrics enable row level security;

-- Owner may read their own rows only. All writes (ingestion, job lifecycle)
-- happen exclusively via the service-role client in server-only sync code --
-- matching the write-lockdown Phase 1's remediation applied to
-- search_console_properties/profiles. No insert/update/delete policy exists
-- for authenticated/anon on any of these tables at all.
revoke insert, update, delete on public.gsc_sync_jobs from authenticated, anon;
revoke insert, update, delete on public.gsc_daily_metrics from authenticated, anon;
revoke insert, update, delete on public.gsc_query_metrics from authenticated, anon;
revoke insert, update, delete on public.gsc_page_metrics from authenticated, anon;
revoke insert, update, delete on public.gsc_query_page_metrics from authenticated, anon;

create policy gsc_sync_jobs_select_own on public.gsc_sync_jobs
  for select using ((select auth.uid ()) = user_id);

create policy gsc_daily_metrics_select_own on public.gsc_daily_metrics
  for select using ((select auth.uid ()) = user_id);

create policy gsc_query_metrics_select_own on public.gsc_query_metrics
  for select using ((select auth.uid ()) = user_id);

create policy gsc_page_metrics_select_own on public.gsc_page_metrics
  for select using ((select auth.uid ()) = user_id);

create policy gsc_query_page_metrics_select_own on public.gsc_query_page_metrics
  for select using ((select auth.uid ()) = user_id);
