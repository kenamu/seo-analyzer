\set ON_ERROR_STOP on

create temporary table volume_ctx(job_id uuid, lease_owner text, started_at timestamptz);

insert into public.gsc_query_metrics(
  user_id,search_console_property_id,metric_date,query,clicks,impressions,ctr,position
) values
  ('44444444-4444-4444-8444-444444444444','ffffffff-2222-4fff-8fff-ffffffffff22',current_date,'stale-volume-row',9,90,.1,2),
  ('44444444-4444-4444-8444-444444444444','ffffffff-2222-4fff-8fff-ffffffffff22',current_date-56,'outside-import-range',3,30,.1,3);

do $$
declare q record; j public.gsc_sync_jobs%rowtype;
begin
  select * into q from public.queue_gsc_sync(
    '44444444-4444-4444-8444-444444444444','ffffffff-2222-4fff-8fff-ffffffffff22',
    'dddddddd-2222-4ddd-8ddd-dddddddddd22',current_date-55,current_date,0,5);
  if q.outcome <> 'queued' then raise exception 'volume job was not queued'; end if;
  select * into j from public.claim_gsc_sync_job('volume-worker',300);
  insert into volume_ctx values(j.id,'volume-worker',clock_timestamp());
end $$;

-- Production remains the prior complete snapshot while all volume is staged.
do $$
begin
  if not exists(select 1 from public.gsc_query_metrics where query='stale-volume-row') then
    raise exception 'old production data disappeared before publication';
  end if;
end $$;

-- Daily is naturally bounded to 56 rows.
do $$
declare payload jsonb;
begin
  select jsonb_agg(jsonb_build_object(
    'metric_date',current_date-(n-1),'search_type','web',
    'clicks',n,'impressions',n*10,'ctr',.1,'position',n/10.0
  )) into payload from generate_series(1,56) n;
  perform public.stage_gsc_dataset_page(
    (select job_id from volume_ctx),'volume-worker','daily',payload,56,true);
end $$;

-- Exercise repeated bounded page commits for the high-cardinality datasets.
do $$
declare dataset text; batch integer; payload jsonb; cursor integer;
begin
  foreach dataset in array array['query','page','query_page'] loop
    cursor := 0;
    for batch in 0..4 loop
      if dataset='query' then
        select jsonb_agg(jsonb_build_object(
          'metric_date',current_date-(n%56),'query','volume-query-'||n,
          'search_type','web','clicks',n%20,'impressions',(n%20)*10,
          'ctr',case when n%20=0 then 0 else .1 end,'position',(n%100)/10.0
        )) into payload from generate_series(batch*200+1,batch*200+200) n;
      elsif dataset='page' then
        select jsonb_agg(jsonb_build_object(
          'metric_date',current_date-(n%56),'page','https://volume.example/page-'||n,
          'search_type','web','clicks',n%20,'impressions',(n%20)*10,
          'ctr',case when n%20=0 then 0 else .1 end,'position',(n%100)/10.0
        )) into payload from generate_series(batch*200+1,batch*200+200) n;
      else
        select jsonb_agg(jsonb_build_object(
          'metric_date',current_date-(n%56),'query','volume-query-'||n,
          'page','https://volume.example/page-'||n,'search_type','web',
          'clicks',n%20,'impressions',(n%20)*10,
          'ctr',case when n%20=0 then 0 else .1 end,'position',(n%100)/10.0
        )) into payload from generate_series(batch*200+1,batch*200+200) n;
      end if;
      cursor := cursor + 200;
      perform public.stage_gsc_dataset_page(
        (select job_id from volume_ctx),'volume-worker',dataset,payload,cursor,batch=4);
    end loop;
  end loop;
end $$;

do $$
declare j public.gsc_sync_jobs%rowtype; elapsed interval; other_before bigint; other_after bigint;
begin
  select count(*) into other_before from public.gsc_daily_metrics
  where user_id <> '44444444-4444-4444-8444-444444444444';
  perform public.begin_gsc_publication((select job_id from volume_ctx),'volume-worker');
  j := public.publish_gsc_sync((select job_id from volume_ctx),'volume-worker');
  elapsed := clock_timestamp()-(select started_at from volume_ctx);
  raise notice 'high-volume stage plus publication duration: %', elapsed;

  select count(*) into other_after from public.gsc_daily_metrics
  where user_id <> '44444444-4444-4444-8444-444444444444';
  if j.status <> 'succeeded' or j.daily_rows<>56 or j.query_rows<>1000
    or j.page_rows<>1000 or j.query_page_rows<>1000 then
    raise exception 'published volume row counts are inaccurate';
  end if;
  if exists(select 1 from public.gsc_query_metrics where query='stale-volume-row') then
    raise exception 'stale in-range row survived volume publication';
  end if;
  if not exists(select 1 from public.gsc_query_metrics where query='outside-import-range') then
    raise exception 'out-of-range production row was deleted';
  end if;
  if other_before <> other_after then
    raise exception 'another tenant changed during publication';
  end if;
  j := public.publish_gsc_sync(j.id,'volume-worker');
  if j.status <> 'succeeded' then raise exception 'repeated volume publication failed'; end if;
end $$;

select 'phase2 high-volume publication test passed' as result;
