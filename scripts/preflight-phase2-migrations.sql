-- Read-only preflight for migrations 0019, 0020, and 0021.
-- Run with psql against the target database. This file intentionally contains
-- no DDL or DML. It is safe before migration 0019, when later tables do not
-- exist yet.
\set ON_ERROR_STOP on
begin;
set transaction read only;

\echo 'Phase 2 migration preflight (read-only)'
\echo 'PREFLIGHT|INFO|database|checks are read-only; no credentials or dimensions are printed'

-- Supabase normally records this in supabase_migrations.schema_migrations.
-- A missing table is a warning: SQL cannot prove migration history in that DB.
select exists (
  select 1 from information_schema.tables
  where table_schema='supabase_migrations' and table_name='schema_migrations'
) as history_exists \gset
\if :history_exists
  select exists(select 1 from information_schema.columns where table_schema='supabase_migrations' and table_name='schema_migrations' and column_name='name') as history_name_exists \gset
  \if :history_name_exists
    select format('PREFLIGHT|INFO|migration_history|%s|recorded version:name pairs',
      coalesce(string_agg(version::text || ':' || coalesce(name, 'unnamed'), ',' order by version::text), 'none'))
    from supabase_migrations.schema_migrations
    where version in ('0019','0020','0021','19','20','21');
  \else
    select format('PREFLIGHT|INFO|migration_history|%s|recorded versions; this history table has no name column',
      coalesce(string_agg(version::text, ',' order by version::text), 'none'))
    from supabase_migrations.schema_migrations
    where version in ('0019','0020','0021','19','20','21');
  \endif
  select format('PREFLIGHT|%s|migration_history_partial|%s|%s',
    case when (
      exists(select 1 from supabase_migrations.schema_migrations where version in ('0019','19'))
      and not (exists(select 1 from supabase_migrations.schema_migrations where version in ('0020','20'))
        and exists(select 1 from supabase_migrations.schema_migrations where version in ('0021','21')))
    ) or (
      not exists(select 1 from supabase_migrations.schema_migrations where version in ('0019','19'))
      and exists(select 1 from supabase_migrations.schema_migrations where version in ('0020','20','0021','21'))
    ) then 'BLOCKING' else 'PASS' end,
    (select count(*) from supabase_migrations.schema_migrations where version in ('0019','19','0020','20','0021','21')),
    '0019 without 0020/0021 requires investigation')
  where exists(select 1 from supabase_migrations.schema_migrations where version in ('0019','19'));
\else
  \echo 'PREFLIGHT|WARNING|migration_history_unavailable|1|supabase_migrations.schema_migrations was not found; compare deployment records before proceeding'
\endif

\if :history_exists
  select format('PREFLIGHT|PASS|schema_looks_like_0019|%s|%s',
    case when exists(select 1 from information_schema.columns where table_schema='public' and table_name='gsc_sync_jobs' and column_name='lease_owner') then 1 else 0 end,
    case when exists(select 1 from information_schema.columns where table_schema='public' and table_name='gsc_sync_jobs' and column_name='lease_owner')
      then 'durable columns exist; compare recorded migration contents when needed' else 'durable columns not present' end);
\else
  select format('PREFLIGHT|%s|schema_looks_like_0019|%s|%s',
    case when exists(select 1 from information_schema.columns where table_schema='public' and table_name='gsc_sync_jobs' and column_name='lease_owner') then 'WARNING' else 'PASS' end,
    case when exists(select 1 from information_schema.columns where table_schema='public' and table_name='gsc_sync_jobs' and column_name='lease_owner') then 1 else 0 end,
    case when exists(select 1 from information_schema.columns where table_schema='public' and table_name='gsc_sync_jobs' and column_name='lease_owner')
      then 'durable columns exist; verify the deployed 0019 contents and checksum' else 'durable columns not present' end);
\endif

-- Production metric checks. Samples contain only UUID identifiers and counts.
select format('PREFLIGHT|%s|daily_metric_values|%s|sample_ids=%s',
  case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
  coalesce(string_agg(id::text, ',' order by id::text), 'none'))
from public.gsc_daily_metrics
where clicks < 0 or impressions < 0 or ctr < 0 or ctr > 1 or position < 0
   or lower(clicks::text) in ('nan','infinity','-infinity')
   or lower(impressions::text) in ('nan','infinity','-infinity')
   or lower(ctr::text) in ('nan','infinity','-infinity')
   or lower(position::text) in ('nan','infinity','-infinity')
   or search_type <> 'web';

select format('PREFLIGHT|%s|query_metric_values|%s|sample_ids=%s',
  case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
  coalesce(string_agg(id::text, ',' order by id::text), 'none'))
from public.gsc_query_metrics
where clicks < 0 or impressions < 0 or ctr < 0 or ctr > 1 or position < 0
   or btrim(query) = '' or search_type <> 'web'
   or lower(clicks::text) in ('nan','infinity','-infinity')
   or lower(impressions::text) in ('nan','infinity','-infinity')
   or lower(ctr::text) in ('nan','infinity','-infinity')
   or lower(position::text) in ('nan','infinity','-infinity');

select format('PREFLIGHT|%s|page_metric_values|%s|sample_ids=%s',
  case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
  coalesce(string_agg(id::text, ',' order by id::text), 'none'))
from public.gsc_page_metrics
where clicks < 0 or impressions < 0 or ctr < 0 or ctr > 1 or position < 0
   or btrim(page) = '' or search_type <> 'web'
   or lower(clicks::text) in ('nan','infinity','-infinity')
   or lower(impressions::text) in ('nan','infinity','-infinity')
   or lower(ctr::text) in ('nan','infinity','-infinity')
   or lower(position::text) in ('nan','infinity','-infinity');

select format('PREFLIGHT|%s|query_page_metric_values|%s|sample_ids=%s',
  case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
  coalesce(string_agg(id::text, ',' order by id::text), 'none'))
from public.gsc_query_page_metrics
where clicks < 0 or impressions < 0 or ctr < 0 or ctr > 1 or position < 0
   or btrim(query) = '' or btrim(page) = '' or search_type <> 'web'
   or lower(clicks::text) in ('nan','infinity','-infinity')
   or lower(impressions::text) in ('nan','infinity','-infinity')
   or lower(ctr::text) in ('nan','infinity','-infinity')
   or lower(position::text) in ('nan','infinity','-infinity');

select format('PREFLIGHT|%s|metric_ownership|%s|sample_ids=%s',
  case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
  coalesce(string_agg(id::text, ',' order by id::text), 'none'))
from (
  select m.id from public.gsc_daily_metrics m left join public.search_console_properties p on p.id=m.search_console_property_id left join auth.users u on u.id=m.user_id where p.id is null or u.id is null or p.user_id <> m.user_id
  union all
  select m.id from public.gsc_query_metrics m left join public.search_console_properties p on p.id=m.search_console_property_id left join auth.users u on u.id=m.user_id where p.id is null or u.id is null or p.user_id <> m.user_id
  union all
  select m.id from public.gsc_page_metrics m left join public.search_console_properties p on p.id=m.search_console_property_id left join auth.users u on u.id=m.user_id where p.id is null or u.id is null or p.user_id <> m.user_id
  union all
  select m.id from public.gsc_query_page_metrics m left join public.search_console_properties p on p.id=m.search_console_property_id left join auth.users u on u.id=m.user_id where p.id is null or u.id is null or p.user_id <> m.user_id
) ownership;

select format('PREFLIGHT|%s|metric_duplicate_keys|%s|sample_keys=%s',
  case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
  coalesce(string_agg(search_console_property_id::text || ':' || metric_date::text, ',' order by search_console_property_id::text), 'none'))
from (
  select search_console_property_id, metric_date, search_type from public.gsc_daily_metrics group by 1,2,3 having count(*) > 1
  union all
  select search_console_property_id, metric_date, search_type from public.gsc_query_metrics group by 1,2,3,query having count(*) > 1
  union all
  select search_console_property_id, metric_date, search_type from public.gsc_page_metrics group by 1,2,3,page having count(*) > 1
  union all
  select search_console_property_id, metric_date, search_type from public.gsc_query_page_metrics group by 1,2,3,query,page having count(*) > 1
) duplicates;

-- Legacy job checks. Queued/running are warnings because 0019 deliberately
-- converts them to legacy_job_not_resumable failures; malformed values block.
select format('PREFLIGHT|%s|job_statuses|%s|sample_ids=%s',
  case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
  coalesce(string_agg(id::text, ',' order by id::text), 'none'))
from public.gsc_sync_jobs
where status not in ('queued','running','succeeded','failed');

select format('PREFLIGHT|%s|legacy_active_jobs|%s|sample_ids=%s',
  case when count(*) > 0 then 'WARNING' else 'PASS' end, count(*),
  coalesce(string_agg(id::text, ',' order by id::text), 'none'))
from public.gsc_sync_jobs where status in ('queued','running');

select format('PREFLIGHT|%s|job_ranges_counters|%s|sample_ids=%s',
  case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
  coalesce(string_agg(id::text, ',' order by id::text), 'none'))
from public.gsc_sync_jobs
where requested_start_date > requested_end_date
   or rows_processed < 0 or daily_rows < 0 or query_rows < 0 or page_rows < 0 or query_page_rows < 0;

select format('PREFLIGHT|%s|job_terminal_timestamps|%s|sample_ids=%s',
  case when count(*) > 0 then 'WARNING' else 'PASS' end, count(*),
  coalesce(string_agg(id::text, ',' order by id::text), 'none'))
from public.gsc_sync_jobs
where status in ('succeeded','failed') and completed_at is null
   or completed_at is not null and completed_at < created_at;

select format('PREFLIGHT|%s|active_job_duplicates|%s|sample_properties=%s',
  case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
  coalesce(string_agg(search_console_property_id::text, ',' order by search_console_property_id::text), 'none'))
from (
  select search_console_property_id from public.gsc_sync_jobs
  where status in ('queued','running') group by 1 having count(*) > 1
) duplicates;

select format('PREFLIGHT|%s|job_ownership|%s|sample_ids=%s',
  case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
  coalesce(string_agg(j.id::text, ',' order by j.id::text), 'none'))
from public.gsc_sync_jobs j
left join public.search_console_properties p on p.id=j.search_console_property_id
left join public.google_connections c on c.id=j.google_connection_id
left join auth.users u on u.id=j.user_id
where p.id is null or c.id is null or u.id is null
   or p.user_id <> j.user_id or c.user_id <> j.user_id;

-- Later objects are expected to be absent before 0019. When present, inspect
-- them without assuming their contents are safe.
select exists(select 1 from information_schema.tables where table_schema='public' and table_name='gsc_sync_job_datasets') as progress_exists \gset
\if :progress_exists
  select format('PREFLIGHT|%s|dataset_progress|%s|sample_jobs=%s',
    case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
    coalesce(string_agg(sync_job_id::text, ',' order by sync_job_id::text), 'none'))
  from public.gsc_sync_job_datasets
  where dataset not in ('daily','query','page','query_page') or next_start_row < 0
     or pages_fetched < 0 or fetched_row_count < 0 or staged_row_count < 0
     or sync_job_id not in (select id from public.gsc_sync_jobs);
\else
  \echo 'PREFLIGHT|INFO|dataset_progress|0|table is not present before migration 0019'
\endif

select exists(select 1 from information_schema.tables where table_schema='public' and table_name='gsc_daily_metrics_staging') as daily_staging_exists \gset
\if :daily_staging_exists
  select format('PREFLIGHT|%s|daily_staging_integrity|%s|sample_jobs=%s',
    case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
    coalesce(string_agg(s.sync_job_id::text, ',' order by s.sync_job_id::text), 'none'))
  from public.gsc_daily_metrics_staging s
  left join public.gsc_sync_jobs j on j.id=s.sync_job_id
  where j.id is null or j.user_id <> s.user_id or j.search_console_property_id <> s.search_console_property_id;
\else
  \echo 'PREFLIGHT|INFO|staging_integrity|0|staging tables are not present before migration 0019'
\endif

select exists(select 1 from information_schema.tables where table_schema='public' and table_name='gsc_query_metrics_staging') as query_staging_exists \gset
\if :query_staging_exists
  select format('PREFLIGHT|%s|query_staging_integrity|%s|sample_jobs=%s',
    case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
    coalesce(string_agg(s.sync_job_id::text, ',' order by s.sync_job_id::text), 'none'))
  from public.gsc_query_metrics_staging s left join public.gsc_sync_jobs j on j.id=s.sync_job_id
  where j.id is null or j.user_id <> s.user_id or j.search_console_property_id <> s.search_console_property_id;
\endif

select exists(select 1 from information_schema.tables where table_schema='public' and table_name='gsc_page_metrics_staging') as page_staging_exists \gset
\if :page_staging_exists
  select format('PREFLIGHT|%s|page_staging_integrity|%s|sample_jobs=%s',
    case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
    coalesce(string_agg(s.sync_job_id::text, ',' order by s.sync_job_id::text), 'none'))
  from public.gsc_page_metrics_staging s left join public.gsc_sync_jobs j on j.id=s.sync_job_id
  where j.id is null or j.user_id <> s.user_id or j.search_console_property_id <> s.search_console_property_id;
\endif

select exists(select 1 from information_schema.tables where table_schema='public' and table_name='gsc_query_page_metrics_staging') as query_page_staging_exists \gset
\if :query_page_staging_exists
  select format('PREFLIGHT|%s|query_page_staging_integrity|%s|sample_jobs=%s',
    case when count(*) > 0 then 'BLOCKING' else 'PASS' end, count(*),
    coalesce(string_agg(s.sync_job_id::text, ',' order by s.sync_job_id::text), 'none'))
  from public.gsc_query_page_metrics_staging s left join public.gsc_sync_jobs j on j.id=s.sync_job_id
  where j.id is null or j.user_id <> s.user_id or j.search_console_property_id <> s.search_console_property_id;
\endif

select format('PREFLIGHT|INFO|constraint_simulation|%s|metric checks mirror migrations 0019-0021; no constraints were created',
  case when exists(select 1 from public.gsc_daily_metrics where clicks < 0 or impressions < 0 or ctr < 0 or ctr > 1 or position < 0)
    then 'FAIL' else 'PASS' end);

\echo 'PREFLIGHT|SUMMARY|review all WARNING rows; BLOCKING rows require reviewed remediation before migration'
commit;
