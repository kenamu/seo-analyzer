-- Durable, resumable Search Console ingestion for serverless workers.

alter table public.gsc_sync_jobs drop constraint if exists gsc_sync_jobs_status_check;
alter table public.gsc_sync_jobs
  add constraint gsc_sync_jobs_status_check
  check (status in ('queued', 'running', 'publishing', 'retry_wait', 'succeeded', 'failed', 'cancelled'));

alter table public.gsc_sync_jobs
  add column lease_owner text,
  add column lease_expires_at timestamptz,
  add column heartbeat_at timestamptz,
  add column attempt_count integer not null default 0,
  add column max_attempts integer not null default 5,
  add column next_attempt_at timestamptz not null default now(),
  add column current_dataset text,
  add column current_start_row integer not null default 0,
  add column current_stage text not null default 'queued',
  add column pages_processed integer not null default 0,
  add column published_at timestamptz,
  add column failure_category text,
  add column retryable boolean not null default false;
alter table public.gsc_sync_jobs
  add constraint gsc_sync_jobs_id_user_property_key
  unique (id, user_id, search_console_property_id);

drop index if exists public.gsc_sync_jobs_one_active_per_property;
create unique index gsc_sync_jobs_one_active_per_property
  on public.gsc_sync_jobs (search_console_property_id)
  where status in ('queued', 'running', 'publishing', 'retry_wait');
create index gsc_sync_jobs_claim_idx
  on public.gsc_sync_jobs (next_attempt_at, created_at)
  where status in ('queued', 'running', 'publishing', 'retry_wait');

alter table public.gsc_sync_jobs
  add constraint gsc_sync_jobs_nonnegative_counts check (
    rows_processed >= 0 and daily_rows >= 0 and query_rows >= 0 and
    page_rows >= 0 and query_page_rows >= 0 and pages_processed >= 0 and
    current_start_row >= 0 and attempt_count >= 0 and max_attempts > 0
  ),
  add constraint gsc_sync_jobs_requested_range check (requested_start_date <= requested_end_date),
  add constraint gsc_sync_jobs_actual_range check (
    actual_start_date is null or actual_end_date is null or actual_start_date <= actual_end_date
  ),
  add constraint gsc_sync_jobs_current_dataset check (
    current_dataset is null or current_dataset in ('daily', 'query', 'page', 'query_page')
  ),
  add constraint gsc_sync_jobs_terminal_completion check (
    status not in ('succeeded', 'failed', 'cancelled') or completed_at is not null
  ) not valid;

-- This migration was still unpublished when the populated-upgrade review found
-- that legacy request-bound jobs have neither durable cursors nor staging data.
-- They cannot honestly be resumed. Preserve historical terminal jobs and
-- production metrics, but terminate legacy active work so it cannot block the
-- durable queue. Existing successes are treated as historical publications.
update public.gsc_sync_jobs
set status = 'failed',
    completed_at = coalesce(completed_at, now()),
    error_code = 'legacy_job_not_resumable',
    error_message = 'This sync was safely stopped during the durable worker upgrade. Start a new sync.',
    failure_category = 'migration',
    retryable = false,
    current_stage = 'failed',
    lease_owner = null,
    lease_expires_at = null,
    heartbeat_at = null
where status in ('queued', 'running', 'publishing', 'retry_wait');

update public.gsc_sync_jobs
set completed_at = coalesce(completed_at, created_at),
    published_at = coalesce(published_at, completed_at, created_at),
    current_stage = 'succeeded',
    retryable = false,
    lease_owner = null,
    lease_expires_at = null
where status = 'succeeded';

update public.gsc_sync_jobs
set completed_at = coalesce(completed_at, created_at),
    current_stage = 'failed',
    retryable = false,
    lease_owner = null,
    lease_expires_at = null
where status in ('failed', 'cancelled');

alter table public.gsc_sync_jobs validate constraint gsc_sync_jobs_terminal_completion;

create table public.gsc_sync_job_datasets (
  sync_job_id uuid not null references public.gsc_sync_jobs (id) on delete cascade,
  dataset text not null check (dataset in ('daily', 'query', 'page', 'query_page')),
  status text not null default 'pending' check (status in ('pending', 'running', 'completed')),
  next_start_row integer not null default 0 check (next_start_row >= 0),
  pages_fetched integer not null default 0 check (pages_fetched >= 0),
  fetched_row_count integer not null default 0 check (fetched_row_count >= 0),
  staged_row_count integer not null default 0 check (staged_row_count >= 0),
  started_at timestamptz,
  completed_at timestamptz,
  last_error text,
  updated_at timestamptz not null default now(),
  primary key (sync_job_id, dataset)
);

create trigger gsc_sync_job_datasets_set_updated_at before update on public.gsc_sync_job_datasets
  for each row execute function public.set_updated_at();

create table public.gsc_daily_metrics_staging (
  sync_job_id uuid not null references public.gsc_sync_jobs (id) on delete cascade,
  user_id uuid not null,
  search_console_property_id uuid not null,
  metric_date date not null,
  search_type text not null,
  clicks numeric not null,
  impressions numeric not null,
  ctr numeric not null,
  position numeric not null,
  created_at timestamptz not null default now(),
  primary key (sync_job_id, search_console_property_id, metric_date, search_type)
);
create table public.gsc_query_metrics_staging (
  sync_job_id uuid not null references public.gsc_sync_jobs (id) on delete cascade,
  user_id uuid not null,
  search_console_property_id uuid not null,
  metric_date date not null,
  query text not null,
  search_type text not null,
  clicks numeric not null,
  impressions numeric not null,
  ctr numeric not null,
  position numeric not null,
  created_at timestamptz not null default now(),
  primary key (sync_job_id, search_console_property_id, metric_date, query, search_type)
);
create table public.gsc_page_metrics_staging (
  sync_job_id uuid not null references public.gsc_sync_jobs (id) on delete cascade,
  user_id uuid not null,
  search_console_property_id uuid not null,
  metric_date date not null,
  page text not null,
  search_type text not null,
  clicks numeric not null,
  impressions numeric not null,
  ctr numeric not null,
  position numeric not null,
  created_at timestamptz not null default now(),
  primary key (sync_job_id, search_console_property_id, metric_date, page, search_type)
);
create table public.gsc_query_page_metrics_staging (
  sync_job_id uuid not null references public.gsc_sync_jobs (id) on delete cascade,
  user_id uuid not null,
  search_console_property_id uuid not null,
  metric_date date not null,
  query text not null,
  page text not null,
  search_type text not null,
  clicks numeric not null,
  impressions numeric not null,
  ctr numeric not null,
  position numeric not null,
  created_at timestamptz not null default now(),
  primary key (sync_job_id, search_console_property_id, metric_date, query, page, search_type)
);

alter table public.gsc_daily_metrics_staging add constraint gsc_daily_staging_job_owner_fkey
  foreign key (sync_job_id,user_id,search_console_property_id)
  references public.gsc_sync_jobs(id,user_id,search_console_property_id) on delete cascade;
alter table public.gsc_query_metrics_staging add constraint gsc_query_staging_job_owner_fkey
  foreign key (sync_job_id,user_id,search_console_property_id)
  references public.gsc_sync_jobs(id,user_id,search_console_property_id) on delete cascade;
alter table public.gsc_page_metrics_staging add constraint gsc_page_staging_job_owner_fkey
  foreign key (sync_job_id,user_id,search_console_property_id)
  references public.gsc_sync_jobs(id,user_id,search_console_property_id) on delete cascade;
alter table public.gsc_query_page_metrics_staging add constraint gsc_query_page_staging_job_owner_fkey
  foreign key (sync_job_id,user_id,search_console_property_id)
  references public.gsc_sync_jobs(id,user_id,search_console_property_id) on delete cascade;

do $$
declare t text;
begin
  foreach t in array array[
    'gsc_daily_metrics_staging','gsc_query_metrics_staging',
    'gsc_page_metrics_staging','gsc_query_page_metrics_staging'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
alter table public.gsc_sync_job_datasets enable row level security;
revoke all on public.gsc_sync_job_datasets from anon, authenticated;

-- Production and staging metric invariants. NOT VALID + VALIDATE makes this
-- forward-only and verifies existing rows instead of silently changing them.
do $$
declare t text;
begin
  foreach t in array array[
    'gsc_daily_metrics','gsc_query_metrics','gsc_page_metrics','gsc_query_page_metrics',
    'gsc_daily_metrics_staging','gsc_query_metrics_staging',
    'gsc_page_metrics_staging','gsc_query_page_metrics_staging'
  ] loop
    execute format('alter table public.%I add constraint %I check (clicks >= 0 and impressions >= 0 and ctr >= 0 and ctr <= 1 and position >= 0 and search_type = ''web'') not valid', t, t || '_metric_values_check');
    execute format('alter table public.%I validate constraint %I', t, t || '_metric_values_check');
  end loop;
end $$;
alter table public.gsc_query_metrics add constraint gsc_query_metrics_query_nonempty check (btrim(query) <> '') not valid;
alter table public.gsc_query_metrics validate constraint gsc_query_metrics_query_nonempty;
alter table public.gsc_page_metrics add constraint gsc_page_metrics_page_nonempty check (btrim(page) <> '') not valid;
alter table public.gsc_page_metrics validate constraint gsc_page_metrics_page_nonempty;
alter table public.gsc_query_page_metrics add constraint gsc_query_page_metrics_dims_nonempty check (btrim(query) <> '' and btrim(page) <> '') not valid;
alter table public.gsc_query_page_metrics validate constraint gsc_query_page_metrics_dims_nonempty;
alter table public.gsc_query_metrics_staging add constraint gsc_query_metrics_staging_query_nonempty check (btrim(query) <> '');
alter table public.gsc_page_metrics_staging add constraint gsc_page_metrics_staging_page_nonempty check (btrim(page) <> '');
alter table public.gsc_query_page_metrics_staging add constraint gsc_query_page_metrics_staging_dims_nonempty check (btrim(query) <> '' and btrim(page) <> '');

create or replace function public.queue_gsc_sync(
  p_user_id uuid, p_property_id uuid, p_connection_id uuid,
  p_start_date date, p_end_date date, p_cooldown_seconds integer, p_max_attempts integer
) returns table(job_id uuid, outcome text, cooldown_until timestamptz)
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_job public.gsc_sync_jobs%rowtype; v_last timestamptz; v_type text;
begin
  if p_start_date > p_end_date or p_cooldown_seconds < 0 or p_max_attempts < 1 then
    raise exception 'invalid sync queue parameters';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_property_id::text, 0));
  select * into v_job from public.gsc_sync_jobs
    where search_console_property_id = p_property_id
      and status in ('queued','running','publishing','retry_wait')
    order by created_at desc limit 1;
  if found then return query select v_job.id, 'existing'::text, null::timestamptz; return; end if;
  select max(created_at) into v_last from public.gsc_sync_jobs where search_console_property_id = p_property_id;
  if v_last is not null and v_last + make_interval(secs => p_cooldown_seconds) > now() then
    return query select null::uuid, 'cooldown'::text, v_last + make_interval(secs => p_cooldown_seconds); return;
  end if;
  v_type := case when exists(select 1 from public.gsc_sync_jobs where search_console_property_id=p_property_id and status='succeeded') then 'manual' else 'initial' end;
  insert into public.gsc_sync_jobs(user_id, search_console_property_id, google_connection_id,
    sync_type, status, requested_start_date, requested_end_date, max_attempts, next_attempt_at)
  values(p_user_id,p_property_id,p_connection_id,v_type,'queued',p_start_date,p_end_date,p_max_attempts,now())
  returning id into job_id;
  insert into public.gsc_sync_job_datasets(sync_job_id,dataset)
    select job_id, unnest(array['daily','query','page','query_page']);
  outcome := 'queued'; cooldown_until := null; return next;
end $$;

create or replace function public.claim_gsc_sync_job(p_lease_owner text, p_lease_seconds integer)
returns setof public.gsc_sync_jobs language plpgsql security definer set search_path=public,pg_temp as $$
declare v_id uuid;
begin
  if btrim(coalesce(p_lease_owner,''))='' or p_lease_seconds < 10 then raise exception 'invalid lease parameters'; end if;
  -- Expired work is resumed from its durable dataset cursor.
  update public.gsc_sync_jobs set status=case when attempt_count>=max_attempts then 'failed' else 'retry_wait' end,
    completed_at=case when attempt_count>=max_attempts then now() else completed_at end,
    lease_owner=null, lease_expires_at=null, next_attempt_at=now(), retryable=attempt_count<max_attempts,
    failure_category='lease_expired', error_code='lease_expired',
    error_message='The worker lease expired before completion.',
    current_stage=case when attempt_count>=max_attempts then 'failed' else 'retry_wait' end
  where status in ('running','publishing') and lease_expires_at < now();
  select id into v_id from public.gsc_sync_jobs
    where status in ('queued','retry_wait') and next_attempt_at <= now() and attempt_count < max_attempts
    order by next_attempt_at, created_at for update skip locked limit 1;
  if v_id is null then return; end if;
  update public.gsc_sync_jobs set status='running', lease_owner=p_lease_owner,
    lease_expires_at=now()+make_interval(secs=>p_lease_seconds), heartbeat_at=now(),
    attempt_count=case when current_stage='continuing' then attempt_count else attempt_count+1 end,
    started_at=coalesce(started_at,now()), retryable=false,
    current_stage='fetching'
  where id=v_id returning id into v_id;
  return query select * from public.gsc_sync_jobs where id=v_id;
end $$;

create or replace function public.renew_gsc_sync_lease(p_job_id uuid,p_lease_owner text,p_lease_seconds integer)
returns boolean language sql security definer set search_path=public,pg_temp as $$
  with u as (update public.gsc_sync_jobs set heartbeat_at=now(),lease_expires_at=now()+make_interval(secs=>p_lease_seconds)
    where id=p_job_id and lease_owner=p_lease_owner and status in ('running','publishing') and lease_expires_at>now() returning 1)
  select exists(select 1 from u);
$$;

create or replace function public.stage_gsc_dataset_page(
  p_job_id uuid,p_lease_owner text,p_dataset text,p_rows jsonb,p_next_start_row integer,p_complete boolean
) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare j public.gsc_sync_jobs%rowtype; v_count integer; v_cursor integer;
begin
  select * into j from public.gsc_sync_jobs where id=p_job_id for update;
  if not found or j.status <> 'running' or j.lease_owner<>p_lease_owner or j.lease_expires_at<=now() then raise exception 'lease lost'; end if;
  if p_dataset not in ('daily','query','page','query_page') or p_next_start_row<0 or jsonb_typeof(p_rows)<>'array' then raise exception 'invalid page'; end if;
  select count(*) into v_count from jsonb_array_elements(p_rows);
  select next_start_row into v_cursor from public.gsc_sync_job_datasets
    where sync_job_id=p_job_id and dataset=p_dataset for update;
  if v_cursor is null or p_next_start_row <> v_cursor + v_count then raise exception 'invalid durable cursor'; end if;
  if exists(select 1 from jsonb_array_elements(p_rows) r
    where (r->>'metric_date')::date not between j.requested_start_date and j.requested_end_date) then
    raise exception 'metric date outside requested range';
  end if;
  if p_dataset='daily' then
    insert into public.gsc_daily_metrics_staging(sync_job_id,user_id,search_console_property_id,metric_date,search_type,clicks,impressions,ctr,position)
    select p_job_id,j.user_id,j.search_console_property_id,x.metric_date,x.search_type,x.clicks,x.impressions,x.ctr,x.position
    from jsonb_to_recordset(p_rows) x(metric_date date,search_type text,clicks numeric,impressions numeric,ctr numeric,position numeric)
    on conflict (sync_job_id,search_console_property_id,metric_date,search_type) do update set clicks=excluded.clicks,impressions=excluded.impressions,ctr=excluded.ctr,position=excluded.position;
  elsif p_dataset='query' then
    insert into public.gsc_query_metrics_staging(sync_job_id,user_id,search_console_property_id,metric_date,query,search_type,clicks,impressions,ctr,position)
    select p_job_id,j.user_id,j.search_console_property_id,x.metric_date,x.query,x.search_type,x.clicks,x.impressions,x.ctr,x.position
    from jsonb_to_recordset(p_rows) x(metric_date date,query text,search_type text,clicks numeric,impressions numeric,ctr numeric,position numeric)
    on conflict (sync_job_id,search_console_property_id,metric_date,query,search_type) do update set clicks=excluded.clicks,impressions=excluded.impressions,ctr=excluded.ctr,position=excluded.position;
  elsif p_dataset='page' then
    insert into public.gsc_page_metrics_staging(sync_job_id,user_id,search_console_property_id,metric_date,page,search_type,clicks,impressions,ctr,position)
    select p_job_id,j.user_id,j.search_console_property_id,x.metric_date,x.page,x.search_type,x.clicks,x.impressions,x.ctr,x.position
    from jsonb_to_recordset(p_rows) x(metric_date date,page text,search_type text,clicks numeric,impressions numeric,ctr numeric,position numeric)
    on conflict (sync_job_id,search_console_property_id,metric_date,page,search_type) do update set clicks=excluded.clicks,impressions=excluded.impressions,ctr=excluded.ctr,position=excluded.position;
  else
    insert into public.gsc_query_page_metrics_staging(sync_job_id,user_id,search_console_property_id,metric_date,query,page,search_type,clicks,impressions,ctr,position)
    select p_job_id,j.user_id,j.search_console_property_id,x.metric_date,x.query,x.page,x.search_type,x.clicks,x.impressions,x.ctr,x.position
    from jsonb_to_recordset(p_rows) x(metric_date date,query text,page text,search_type text,clicks numeric,impressions numeric,ctr numeric,position numeric)
    on conflict (sync_job_id,search_console_property_id,metric_date,query,page,search_type) do update set clicks=excluded.clicks,impressions=excluded.impressions,ctr=excluded.ctr,position=excluded.position;
  end if;
  update public.gsc_sync_job_datasets set status=case when p_complete then 'completed' else 'running' end,
    started_at=coalesce(started_at,now()),completed_at=case when p_complete then now() else null end,
    next_start_row=p_next_start_row,pages_fetched=pages_fetched+1,
    fetched_row_count=fetched_row_count+v_count,staged_row_count=staged_row_count+v_count,last_error=null
  where sync_job_id=p_job_id and dataset=p_dataset;
  update public.gsc_sync_jobs set current_dataset=p_dataset,current_start_row=p_next_start_row,
    pages_processed=pages_processed+1,rows_processed=rows_processed+v_count,heartbeat_at=now()
  where id=p_job_id;
end $$;

create or replace function public.schedule_gsc_sync_retry(p_job_id uuid,p_lease_owner text,p_category text,p_message text,p_next_attempt_at timestamptz)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  update public.gsc_sync_jobs set status=case when attempt_count>=max_attempts then 'failed' else 'retry_wait' end,
    completed_at=case when attempt_count>=max_attempts then now() else null end,
    error_code=p_category,error_message=p_message,failure_category=p_category,retryable=attempt_count<max_attempts,
    next_attempt_at=p_next_attempt_at,lease_owner=null,lease_expires_at=null,current_stage=case when attempt_count>=max_attempts then 'failed' else 'retry_wait' end
  where id=p_job_id and lease_owner=p_lease_owner and status in ('running','publishing');
  if not found then raise exception 'lease lost'; end if;
end $$;

create or replace function public.yield_gsc_sync_job(p_job_id uuid,p_lease_owner text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  update public.gsc_sync_jobs set status='queued',next_attempt_at=now(),lease_owner=null,
    lease_expires_at=null,current_stage='continuing'
  where id=p_job_id and lease_owner=p_lease_owner and status='running';
  if not found then raise exception 'lease lost'; end if;
end $$;

create or replace function public.fail_gsc_sync_job(p_job_id uuid,p_lease_owner text,p_category text,p_message text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  update public.gsc_sync_jobs set status='failed',completed_at=now(),error_code=p_category,error_message=p_message,
    failure_category=p_category,retryable=false,lease_owner=null,lease_expires_at=null,current_stage='failed'
  where id=p_job_id and lease_owner=p_lease_owner and status in ('running','publishing');
  if not found then raise exception 'lease lost'; end if;
end $$;

create or replace function public.begin_gsc_publication(p_job_id uuid,p_lease_owner text)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if (select count(*) from public.gsc_sync_job_datasets where sync_job_id=p_job_id and status='completed') <> 4 then
    raise exception 'all datasets are required';
  end if;
  update public.gsc_sync_jobs set status='publishing',current_stage='publishing',heartbeat_at=now()
  where id=p_job_id and lease_owner=p_lease_owner and status='running' and lease_expires_at>now();
  if not found then raise exception 'lease lost'; end if;
end $$;

create or replace function public.publish_gsc_sync(p_job_id uuid,p_lease_owner text)
returns public.gsc_sync_jobs language plpgsql security definer set search_path=public,pg_temp as $$
declare j public.gsc_sync_jobs%rowtype; n integer;
begin
  select * into j from public.gsc_sync_jobs where id=p_job_id for update;
  if not found then raise exception 'job not found'; end if;
  if j.status='succeeded' and j.published_at is not null then return j; end if;
  if j.status not in ('running','publishing') or j.lease_owner<>p_lease_owner or j.lease_expires_at<=now() then raise exception 'lease lost'; end if;
  select count(*) into n from public.gsc_sync_job_datasets where sync_job_id=p_job_id and status='completed';
  if n<>4 then raise exception 'all datasets are required'; end if;
  update public.gsc_sync_jobs set status='publishing',current_stage='publishing' where id=p_job_id;
  delete from public.gsc_daily_metrics where search_console_property_id=j.search_console_property_id and search_type='web' and metric_date between j.requested_start_date and j.requested_end_date;
  delete from public.gsc_query_metrics where search_console_property_id=j.search_console_property_id and search_type='web' and metric_date between j.requested_start_date and j.requested_end_date;
  delete from public.gsc_page_metrics where search_console_property_id=j.search_console_property_id and search_type='web' and metric_date between j.requested_start_date and j.requested_end_date;
  delete from public.gsc_query_page_metrics where search_console_property_id=j.search_console_property_id and search_type='web' and metric_date between j.requested_start_date and j.requested_end_date;
  insert into public.gsc_daily_metrics(user_id,search_console_property_id,metric_date,search_type,clicks,impressions,ctr,position)
    select user_id,search_console_property_id,metric_date,search_type,clicks,impressions,ctr,position from public.gsc_daily_metrics_staging where sync_job_id=p_job_id;
  insert into public.gsc_query_metrics(user_id,search_console_property_id,metric_date,query,search_type,clicks,impressions,ctr,position)
    select user_id,search_console_property_id,metric_date,query,search_type,clicks,impressions,ctr,position from public.gsc_query_metrics_staging where sync_job_id=p_job_id;
  insert into public.gsc_page_metrics(user_id,search_console_property_id,metric_date,page,search_type,clicks,impressions,ctr,position)
    select user_id,search_console_property_id,metric_date,page,search_type,clicks,impressions,ctr,position from public.gsc_page_metrics_staging where sync_job_id=p_job_id;
  insert into public.gsc_query_page_metrics(user_id,search_console_property_id,metric_date,query,page,search_type,clicks,impressions,ctr,position)
    select user_id,search_console_property_id,metric_date,query,page,search_type,clicks,impressions,ctr,position from public.gsc_query_page_metrics_staging where sync_job_id=p_job_id;
  select count(*) into j.daily_rows from public.gsc_daily_metrics_staging where sync_job_id=p_job_id;
  select count(*) into j.query_rows from public.gsc_query_metrics_staging where sync_job_id=p_job_id;
  select count(*) into j.page_rows from public.gsc_page_metrics_staging where sync_job_id=p_job_id;
  select count(*) into j.query_page_rows from public.gsc_query_page_metrics_staging where sync_job_id=p_job_id;
  update public.gsc_sync_jobs set status='succeeded',current_stage='succeeded',actual_start_date=requested_start_date,
    actual_end_date=requested_end_date,daily_rows=j.daily_rows,query_rows=j.query_rows,page_rows=j.page_rows,
    query_page_rows=j.query_page_rows,rows_processed=j.daily_rows+j.query_rows+j.page_rows+j.query_page_rows,
    completed_at=now(),published_at=now(),lease_owner=null,lease_expires_at=null,retryable=false,error_code=null,error_message=null
  where id=p_job_id returning * into j;
  delete from public.gsc_daily_metrics_staging where sync_job_id=p_job_id;
  delete from public.gsc_query_metrics_staging where sync_job_id=p_job_id;
  delete from public.gsc_page_metrics_staging where sync_job_id=p_job_id;
  delete from public.gsc_query_page_metrics_staging where sync_job_id=p_job_id;
  return j;
end $$;

revoke all on function public.queue_gsc_sync(uuid,uuid,uuid,date,date,integer,integer) from public,anon,authenticated;
revoke all on function public.claim_gsc_sync_job(text,integer) from public,anon,authenticated;
revoke all on function public.renew_gsc_sync_lease(uuid,text,integer) from public,anon,authenticated;
revoke all on function public.stage_gsc_dataset_page(uuid,text,text,jsonb,integer,boolean) from public,anon,authenticated;
revoke all on function public.schedule_gsc_sync_retry(uuid,text,text,text,timestamptz) from public,anon,authenticated;
revoke all on function public.yield_gsc_sync_job(uuid,text) from public,anon,authenticated;
revoke all on function public.fail_gsc_sync_job(uuid,text,text,text) from public,anon,authenticated;
revoke all on function public.begin_gsc_publication(uuid,text) from public,anon,authenticated;
revoke all on function public.publish_gsc_sync(uuid,text) from public,anon,authenticated;
grant execute on function public.queue_gsc_sync(uuid,uuid,uuid,date,date,integer,integer) to service_role;
grant execute on function public.claim_gsc_sync_job(text,integer) to service_role;
grant execute on function public.renew_gsc_sync_lease(uuid,text,integer) to service_role;
grant execute on function public.stage_gsc_dataset_page(uuid,text,text,jsonb,integer,boolean) to service_role;
grant execute on function public.schedule_gsc_sync_retry(uuid,text,text,text,timestamptz) to service_role;
grant execute on function public.yield_gsc_sync_job(uuid,text) to service_role;
grant execute on function public.fail_gsc_sync_job(uuid,text,text,text) to service_role;
grant execute on function public.begin_gsc_publication(uuid,text) to service_role;
grant execute on function public.publish_gsc_sync(uuid,text) to service_role;
