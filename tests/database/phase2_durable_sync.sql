\set ON_ERROR_STOP on

create temporary table durable_ctx(job_id uuid, lease_owner text);

-- Queueing creates exactly four durable cursors and returns the same active
-- job on a duplicate request.
do $$
declare q record; q2 record;
begin
  select * into q from public.queue_gsc_sync(
    '44444444-4444-4444-8444-444444444444',
    'ffffffff-2222-4fff-8fff-ffffffffff22',
    'dddddddd-2222-4ddd-8ddd-dddddddddd22', current_date - 55, current_date, 300, 5);
  if q.outcome <> 'queued' then raise exception 'first request was not queued'; end if;
  insert into durable_ctx values(q.job_id, 'worker-a');
  select * into q2 from public.queue_gsc_sync(
    '44444444-4444-4444-8444-444444444444',
    'ffffffff-2222-4fff-8fff-ffffffffff22',
    'dddddddd-2222-4ddd-8ddd-dddddddddd22', current_date - 55, current_date, 300, 5);
  if q2.outcome <> 'existing' or q2.job_id <> q.job_id then raise exception 'duplicate queue did not return active job'; end if;
  if (select count(*) from public.gsc_sync_job_datasets where sync_job_id=q.job_id) <> 4 then raise exception 'dataset cursors missing'; end if;
end $$;

-- A worker claims once; another worker cannot claim the same row.
do $$
declare j public.gsc_sync_jobs%rowtype; n integer;
begin
  select * into j from public.claim_gsc_sync_job('worker-a', 120);
  if j.id is null or j.status <> 'running' or j.attempt_count <> 1 then raise exception 'claim failed'; end if;
  select count(*) into n from public.claim_gsc_sync_job('worker-b', 120);
  if n <> 0 then raise exception 'duplicate worker claim succeeded'; end if;
  if public.renew_gsc_sync_lease(j.id,'worker-b',120) then raise exception 'wrong owner renewed lease'; end if;
  if not public.renew_gsc_sync_lease(j.id,'worker-a',120) then raise exception 'lease owner could not renew'; end if;
end $$;

-- Old rows must remain visible while staging is incomplete.
insert into public.gsc_query_metrics(user_id,search_console_property_id,metric_date,query,clicks,impressions,ctr,position)
values('44444444-4444-4444-8444-444444444444','ffffffff-2222-4fff-8fff-ffffffffff22',current_date,'stale query',9,90,.1,2);

do $$
declare jid uuid := (select job_id from durable_ctx); d text;
begin
  perform public.stage_gsc_dataset_page(jid,'worker-a','daily',jsonb_build_array(jsonb_build_object(
    'metric_date',current_date,'search_type','web','clicks',11,'impressions',110,'ctr',.1,'position',3)),1,true);
  if not exists(select 1 from public.gsc_daily_metrics where search_console_property_id='ffffffff-2222-4fff-8fff-ffffffffff22' and clicks=7) then
    raise exception 'old production snapshot changed before publication';
  end if;
  perform public.stage_gsc_dataset_page(jid,'worker-a','query',jsonb_build_array(jsonb_build_object(
    'metric_date',current_date,'query','new query','search_type','web','clicks',6,'impressions',60,'ctr',.1,'position',2)),1,true);
  perform public.stage_gsc_dataset_page(jid,'worker-a','page',jsonb_build_array(jsonb_build_object(
    'metric_date',current_date,'page','https://four.example/new','search_type','web','clicks',5,'impressions',50,'ctr',.1,'position',4)),1,true);
  perform public.stage_gsc_dataset_page(jid,'worker-a','query_page','[]'::jsonb,0,true);
end $$;

do $$
declare jid uuid := (select job_id from durable_ctx); j public.gsc_sync_jobs%rowtype;
begin
  perform public.begin_gsc_publication(jid,'worker-a');
  j := public.publish_gsc_sync(jid,'worker-a');
  if j.status <> 'succeeded' or j.published_at is null then raise exception 'publication did not succeed'; end if;
  if exists(select 1 from public.gsc_query_metrics where search_console_property_id=j.search_console_property_id and query='stale query') then raise exception 'stale production row survived'; end if;
  if not exists(select 1 from public.gsc_query_metrics where search_console_property_id=j.search_console_property_id and query='new query') then raise exception 'new snapshot missing'; end if;
  -- Already-published calls are idempotent even after the lease is released.
  j := public.publish_gsc_sync(jid,'worker-a');
  if j.status <> 'succeeded' then raise exception 'idempotent publication failed'; end if;
end $$;

-- A subsequent request is database-cooled down across all app instances.
do $$
declare q record;
begin
  select * into q from public.queue_gsc_sync(
    '44444444-4444-4444-8444-444444444444','ffffffff-2222-4fff-8fff-ffffffffff22',
    'dddddddd-2222-4ddd-8ddd-dddddddddd22',current_date-55,current_date,300,5);
  if q.outcome <> 'cooldown' or q.cooldown_until is null then raise exception 'cooldown was not enforced'; end if;
end $$;

-- Expired leases are recovered from the durable cursor and can be claimed by
-- a different worker without leaving the property blocked forever.
do $$
declare q record; j public.gsc_sync_jobs%rowtype;
begin
  select * into q from public.queue_gsc_sync(
    '44444444-4444-4444-8444-444444444444','ffffffff-2222-4fff-8fff-ffffffffff22',
    'dddddddd-2222-4ddd-8ddd-dddddddddd22',current_date-55,current_date,0,5);
  if q.outcome <> 'queued' then raise exception 'recovery fixture was not queued'; end if;
  select * into j from public.claim_gsc_sync_job('expired-worker',30);
  update public.gsc_sync_jobs set lease_expires_at=now()-interval '1 second',heartbeat_at=now()-interval '2 minutes' where id=j.id;
  select * into j from public.claim_gsc_sync_job('recovery-worker',30);
  if j.lease_owner <> 'recovery-worker' or j.attempt_count <> 2 then raise exception 'expired lease was not recovered'; end if;
  perform public.fail_gsc_sync_job(j.id,'recovery-worker','test_terminal','Test cleanup.');
end $$;

-- Browser roles have no staging access and cannot execute orchestration/report functions.
do $$
declare t text;
begin
  foreach t in array array['gsc_sync_job_datasets','gsc_daily_metrics_staging','gsc_query_metrics_staging','gsc_page_metrics_staging','gsc_query_page_metrics_staging'] loop
    if has_table_privilege('authenticated','public.'||t,'select') then raise exception 'authenticated can read %',t; end if;
    if has_table_privilege('authenticated','public.'||t,'insert') then raise exception 'authenticated can write %',t; end if;
    if has_table_privilege('anon','public.'||t,'select') then raise exception 'anon can read %',t; end if;
  end loop;
  if has_function_privilege('authenticated','public.claim_gsc_sync_job(text,integer)','execute') then raise exception 'authenticated can claim jobs'; end if;
  if has_function_privilege('authenticated','public.gsc_query_report(uuid,uuid,date,date,text,text,text,integer,integer)','execute') then raise exception 'authenticated can execute report'; end if;
  if has_function_privilege('authenticated','public.gsc_worker_health()','execute') then raise exception 'authenticated can inspect worker health'; end if;
end $$;

-- Service-role report math and cross-tenant filtering are proven in real SQL.
set role service_role;
do $$
declare n integer; r record;
begin
  select count(*) into n from public.gsc_query_report(
    '33333333-3333-4333-8333-333333333333','ffffffff-2222-4fff-8fff-ffffffffff22',current_date-27,current_date,'','clicks','desc',1,25);
  if n <> 0 then raise exception 'cross-tenant report returned data'; end if;
  select * into r from public.gsc_query_report(
    '44444444-4444-4444-8444-444444444444','ffffffff-2222-4fff-8fff-ffffffffff22',current_date-27,current_date,'','clicks','desc',1,25);
  if r.clicks <> 6 or abs(r.ctr-.1) > .00001 or abs(r.position-2) > .00001 then raise exception 'report aggregation incorrect'; end if;
end $$;
reset role;

set role service_role;
do $$
declare h record;
begin
  select * into h from public.gsc_worker_health();
  if h.queued_count < 0 or h.retry_wait_count < 0 or h.stale_count < 0 then
    raise exception 'worker health returned invalid counters';
  end if;
end $$;
reset role;

select 'phase2 durable sync database tests passed' as result;
