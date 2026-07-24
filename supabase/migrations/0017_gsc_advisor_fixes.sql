-- Covering indexes for the composite ownership FKs added in 0010-0014,
-- matching the pattern already used for search_console_properties in 0009.
create index gsc_sync_jobs_property_owner_idx
  on public.gsc_sync_jobs (search_console_property_id, user_id);

create index gsc_sync_jobs_connection_owner_idx
  on public.gsc_sync_jobs (google_connection_id, user_id);

create index gsc_daily_metrics_property_owner_idx
  on public.gsc_daily_metrics (search_console_property_id, user_id);

create index gsc_query_metrics_property_owner_idx
  on public.gsc_query_metrics (search_console_property_id, user_id);

create index gsc_page_metrics_property_owner_idx
  on public.gsc_page_metrics (search_console_property_id, user_id);

create index gsc_query_page_metrics_property_owner_idx
  on public.gsc_query_page_metrics (search_console_property_id, user_id);
