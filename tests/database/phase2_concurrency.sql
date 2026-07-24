\set ON_ERROR_STOP on

create extension if not exists dblink;

select dblink_connect('worker_one', 'dbname=postgres user=postgres');
select dblink_connect('worker_two', 'dbname=postgres user=postgres');

-- Two independent sessions queue the same property concurrently. Advisory
-- transaction locking must serialize them into one queued and one existing
-- result, never two active rows.
select dblink_send_query('worker_one', $q$
  select outcome from public.queue_gsc_sync(
    '44444444-4444-4444-8444-444444444444',
    'ffffffff-2222-4fff-8fff-ffffffffff22',
    'dddddddd-2222-4ddd-8ddd-dddddddddd22',
    current_date-55,current_date,0,5)
$q$);
select dblink_send_query('worker_two', $q$
  select outcome from public.queue_gsc_sync(
    '44444444-4444-4444-8444-444444444444',
    'ffffffff-2222-4fff-8fff-ffffffffff22',
    'dddddddd-2222-4ddd-8ddd-dddddddddd22',
    current_date-55,current_date,0,5)
$q$);

create temporary table concurrent_queue_outcomes(outcome text);
insert into concurrent_queue_outcomes select outcome from dblink_get_result('worker_one') as t(outcome text);
insert into concurrent_queue_outcomes select outcome from dblink_get_result('worker_two') as t(outcome text);
select dblink_disconnect('worker_one');
select dblink_disconnect('worker_two');
select dblink_connect('worker_one', 'dbname=postgres user=postgres');
select dblink_connect('worker_two', 'dbname=postgres user=postgres');

do $$
begin
  if (select count(*) from concurrent_queue_outcomes where outcome='queued') <> 1
    or (select count(*) from concurrent_queue_outcomes where outcome='existing') <> 1 then
    raise exception 'concurrent queueing did not serialize';
  end if;
  if (select count(*) from public.gsc_sync_jobs where search_console_property_id='ffffffff-2222-4fff-8fff-ffffffffff22' and status in ('queued','running','publishing','retry_wait')) <> 1 then
    raise exception 'concurrent queueing created duplicate active jobs';
  end if;
end $$;

-- Two independent workers race to claim the only eligible job.
select dblink_send_query('worker_one', $q$
  select coalesce((select id::text from public.claim_gsc_sync_job('race-worker-one',120) limit 1),'')
$q$);
select dblink_send_query('worker_two', $q$
  select coalesce((select id::text from public.claim_gsc_sync_job('race-worker-two',120) limit 1),'')
$q$);
create temporary table concurrent_claims(worker text, job_id text);
insert into concurrent_claims select 'one',job_id from dblink_get_result('worker_one') as t(job_id text);
insert into concurrent_claims select 'two',job_id from dblink_get_result('worker_two') as t(job_id text);
select dblink_disconnect('worker_one');
select dblink_disconnect('worker_two');
select dblink_connect('worker_one', 'dbname=postgres user=postgres');
select dblink_connect('worker_two', 'dbname=postgres user=postgres');

do $$
begin
  if (select count(*) from concurrent_claims where job_id <> '') <> 1 then
    raise exception 'exactly one concurrent worker must claim the job';
  end if;
  if (select attempt_count from public.gsc_sync_jobs where status='running' and search_console_property_id='ffffffff-2222-4fff-8fff-ffffffffff22') <> 1 then
    raise exception 'concurrent claim incremented attempts incorrectly';
  end if;
end $$;

-- Expire the lease and race two recovery workers. Exactly one resumes it.
update public.gsc_sync_jobs
set lease_expires_at=now()-interval '1 second',heartbeat_at=now()-interval '5 minutes'
where status='running' and search_console_property_id='ffffffff-2222-4fff-8fff-ffffffffff22';

create temporary table expired_lease_context as
select id as job_id, lease_owner as old_owner
from public.gsc_sync_jobs
where status='running'
  and search_console_property_id='ffffffff-2222-4fff-8fff-ffffffffff22';

-- Before stale recovery, the expired owner must already be unable to mutate
-- anything. This specifically covers the gap where no replacement worker has
-- changed lease_owner yet.
do $$
declare
  ctx record;
  before_job public.gsc_sync_jobs%rowtype;
  after_job public.gsc_sync_jobs%rowtype;
  before_dataset public.gsc_sync_job_datasets%rowtype;
  after_dataset public.gsc_sync_job_datasets%rowtype;
begin
  select * into ctx from expired_lease_context;
  select * into before_job from public.gsc_sync_jobs where id=ctx.job_id;
  select * into before_dataset
  from public.gsc_sync_job_datasets
  where sync_job_id=ctx.job_id and dataset='daily';

  if public.renew_gsc_sync_lease(ctx.job_id,ctx.old_owner,120) then
    raise exception 'expired owner renewed before recovery';
  end if;
  begin
    perform public.stage_gsc_dataset_page(ctx.job_id,ctx.old_owner,'daily','[]'::jsonb,0,true);
    raise exception 'expired owner updated progress before recovery';
  exception when others then
    if sqlerrm = 'expired owner updated progress before recovery' then raise; end if;
  end;
  begin
    perform public.yield_gsc_sync_job(ctx.job_id,ctx.old_owner);
    raise exception 'expired owner yielded before recovery';
  exception when others then
    if sqlerrm = 'expired owner yielded before recovery' then raise; end if;
  end;
  begin
    perform public.schedule_gsc_sync_retry(ctx.job_id,ctx.old_owner,'test','safe',now()+interval '1 minute');
    raise exception 'expired owner scheduled retry before recovery';
  exception when others then
    if sqlerrm = 'expired owner scheduled retry before recovery' then raise; end if;
  end;
  begin
    perform public.fail_gsc_sync_job(ctx.job_id,ctx.old_owner,'test','safe');
    raise exception 'expired owner failed job before recovery';
  exception when others then
    if sqlerrm = 'expired owner failed job before recovery' then raise; end if;
  end;

  select * into after_job from public.gsc_sync_jobs where id=ctx.job_id;
  select * into after_dataset
  from public.gsc_sync_job_datasets
  where sync_job_id=ctx.job_id and dataset='daily';

  if row(before_job.status,before_job.lease_owner,before_job.lease_expires_at,before_job.next_attempt_at,
         before_job.retryable,before_job.error_code,before_job.current_stage,before_job.pages_processed,
         before_job.rows_processed,before_job.attempt_count,before_job.heartbeat_at)
     is distinct from
     row(after_job.status,after_job.lease_owner,after_job.lease_expires_at,after_job.next_attempt_at,
         after_job.retryable,after_job.error_code,after_job.current_stage,after_job.pages_processed,
         after_job.rows_processed,after_job.attempt_count,after_job.heartbeat_at) then
    raise exception 'expired owner changed job metadata before recovery';
  end if;
  if row(before_dataset.status,before_dataset.next_start_row,before_dataset.pages_fetched,
         before_dataset.fetched_row_count,before_dataset.staged_row_count,before_dataset.completed_at)
     is distinct from
     row(after_dataset.status,after_dataset.next_start_row,after_dataset.pages_fetched,
         after_dataset.fetched_row_count,after_dataset.staged_row_count,after_dataset.completed_at) then
    raise exception 'expired owner changed dataset progress before recovery';
  end if;
end $$;

select dblink_send_query('worker_one', $q$
  select coalesce((select id::text from public.claim_gsc_sync_job('recovery-one',120) limit 1),'')
$q$);
select dblink_send_query('worker_two', $q$
  select coalesce((select id::text from public.claim_gsc_sync_job('recovery-two',120) limit 1),'')
$q$);
truncate concurrent_claims;
insert into concurrent_claims select 'one',job_id from dblink_get_result('worker_one') as t(job_id text);
insert into concurrent_claims select 'two',job_id from dblink_get_result('worker_two') as t(job_id text);
select dblink_disconnect('worker_one');
select dblink_disconnect('worker_two');
select dblink_connect('worker_one', 'dbname=postgres user=postgres');
select dblink_connect('worker_two', 'dbname=postgres user=postgres');

do $$
declare
  j public.gsc_sync_jobs%rowtype;
  old_owner text := (select expired_lease_context.old_owner from expired_lease_context);
begin
  select * into j from public.gsc_sync_jobs
  where status='running' and search_console_property_id='ffffffff-2222-4fff-8fff-ffffffffff22';
  if (select count(*) from concurrent_claims where job_id <> '') <> 1
    or j.attempt_count <> 2 or j.lease_owner not in ('recovery-one','recovery-two') then
    raise exception 'stale recovery was not single-owner';
  end if;
  if public.renew_gsc_sync_lease(j.id,old_owner,120) then
    raise exception 'former owner renewed a recovered lease';
  end if;
  begin
    perform public.yield_gsc_sync_job(j.id,old_owner);
    raise exception 'former owner yielded recovered job';
  exception when others then
    if sqlerrm = 'former owner yielded recovered job' then raise; end if;
  end;
  begin
    perform public.stage_gsc_dataset_page(j.id,old_owner,'daily','[]'::jsonb,0,true);
    raise exception 'former owner staged after lease loss';
  exception when others then
    if sqlerrm = 'former owner staged after lease loss' then raise; end if;
  end;
  begin
    perform public.schedule_gsc_sync_retry(j.id,old_owner,'test','safe',now());
    raise exception 'former owner scheduled retry after lease loss';
  exception when others then
    if sqlerrm = 'former owner scheduled retry after lease loss' then raise; end if;
  end;
  begin
    perform public.fail_gsc_sync_job(j.id,old_owner,'test','safe');
    raise exception 'former owner failed job after lease loss';
  exception when others then
    if sqlerrm = 'former owner failed job after lease loss' then raise; end if;
  end;
  begin
    perform public.publish_gsc_sync(j.id,old_owner);
    raise exception 'former owner published after lease loss';
  exception when others then
    if sqlerrm = 'former owner published after lease loss' then raise; end if;
  end;
end $$;

-- Complete a small snapshot, then publish from two sessions concurrently.
do $$
declare j public.gsc_sync_jobs%rowtype;
begin
  select * into j from public.gsc_sync_jobs
  where status='running' and search_console_property_id='ffffffff-2222-4fff-8fff-ffffffffff22';
  perform public.stage_gsc_dataset_page(j.id,j.lease_owner,'daily',jsonb_build_array(jsonb_build_object(
    'metric_date',current_date,'search_type','web','clicks',1,'impressions',10,'ctr',.1,'position',1)),1,true);
  perform public.stage_gsc_dataset_page(j.id,j.lease_owner,'query',jsonb_build_array(jsonb_build_object(
    'metric_date',current_date,'query','concurrent','search_type','web','clicks',1,'impressions',10,'ctr',.1,'position',1)),1,true);
  perform public.stage_gsc_dataset_page(j.id,j.lease_owner,'page',jsonb_build_array(jsonb_build_object(
    'metric_date',current_date,'page','https://four.example/concurrent','search_type','web','clicks',1,'impressions',10,'ctr',.1,'position',1)),1,true);
  perform public.stage_gsc_dataset_page(j.id,j.lease_owner,'query_page',jsonb_build_array(jsonb_build_object(
    'metric_date',current_date,'query','concurrent','page','https://four.example/concurrent','search_type','web','clicks',1,'impressions',10,'ctr',.1,'position',1)),1,true);
  perform public.begin_gsc_publication(j.id,j.lease_owner);
end $$;

select dblink_send_query('worker_one', $q$
  select status from public.publish_gsc_sync(
    (select id from public.gsc_sync_jobs where status='publishing' limit 1),
    (select lease_owner from public.gsc_sync_jobs where status='publishing' limit 1))
$q$);
select dblink_send_query('worker_two', $q$
  select status from public.publish_gsc_sync(
    (select id from public.gsc_sync_jobs where status in ('publishing','succeeded') order by created_at desc limit 1),
    coalesce((select lease_owner from public.gsc_sync_jobs where status='publishing' limit 1),'recovery-one'))
$q$);
create temporary table publication_results(status text);
insert into publication_results select status from dblink_get_result('worker_one') as t(status text);
insert into publication_results select status from dblink_get_result('worker_two') as t(status text);

do $$
begin
  if (select count(*) from publication_results where status='succeeded') <> 2 then
    raise exception 'concurrent publication was not idempotent';
  end if;
  if (select count(*) from public.gsc_query_metrics where search_console_property_id='ffffffff-2222-4fff-8fff-ffffffffff22' and query='concurrent') <> 1 then
    raise exception 'concurrent publication duplicated production rows';
  end if;
end $$;

select dblink_disconnect('worker_one');
select dblink_disconnect('worker_two');
select 'phase2 concurrent database tests passed' as result;
