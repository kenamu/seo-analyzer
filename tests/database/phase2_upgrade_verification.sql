\set ON_ERROR_STOP on

do $$
declare
  q record;
  report_row record;
begin
  if (select count(*) from public.gsc_daily_metrics where user_id='55555555-5555-4555-8555-555555555555') <> 1
    or (select count(*) from public.gsc_query_metrics where user_id='55555555-5555-4555-8555-555555555555') <> 1
    or (select count(*) from public.gsc_page_metrics where user_id='55555555-5555-4555-8555-555555555555') <> 1
    or (select count(*) from public.gsc_query_page_metrics where user_id='55555555-5555-4555-8555-555555555555') <> 1 then
    raise exception 'legacy production metrics were lost';
  end if;

  if exists (
    select 1 from public.gsc_sync_jobs
    where id in ('20000000-5555-4000-8000-000000000001','20000000-5555-4000-8000-000000000002')
      and (status <> 'failed' or completed_at is null or error_code <> 'legacy_job_not_resumable'
        or retryable or lease_owner is not null or lease_expires_at is not null)
  ) then raise exception 'legacy active jobs were not safely terminated'; end if;

  if not exists (
    select 1 from public.gsc_sync_jobs
    where id='20000000-5555-4000-8000-000000000003'
      and status='succeeded' and completed_at is not null and published_at is not null
      and rows_processed=4
  ) then raise exception 'legacy succeeded job was not preserved'; end if;

  if not exists (
    select 1 from public.gsc_sync_jobs
    where id='20000000-5555-4000-8000-000000000004'
      and status='failed' and completed_at is not null and not retryable
  ) then raise exception 'legacy failed job was not preserved'; end if;

  select * into q from public.queue_gsc_sync(
    '55555555-5555-4555-8555-555555555555',
    '10000000-5555-4000-8000-000000000001',
    'aaaaaaaa-5555-4aaa-8aaa-aaaaaaaa5555',
    current_date-55,current_date,0,5);
  if q.outcome <> 'queued' then raise exception 'legacy active job still blocks durable queue'; end if;

  select * into report_row from public.gsc_query_report(
    '55555555-5555-4555-8555-555555555555',
    '10000000-5555-4000-8000-000000000003',
    current_date-27,current_date,'','clicks','desc',1,25);
  if report_row.query <> 'legacy query' or report_row.clicks <> 8 then
    raise exception 'legacy reporting data unavailable after upgrade';
  end if;

  if exists (
    select 1 from public.gsc_daily_metrics
    where search_console_property_id='10000000-6666-4000-8000-000000000004'
      and user_id <> '66666666-6666-4666-8666-666666666666'
  ) then raise exception 'tenant ownership changed during upgrade'; end if;
end $$;

select 'populated migration-0018 upgrade test passed' as result;
