-- A worker-owned transition is authorized only while its database lease is
-- still unexpired. PostgreSQL time is authoritative; application clocks are
-- used only for bounded execution decisions.

create or replace function public.renew_gsc_sync_lease(
  p_job_id uuid,
  p_lease_owner text,
  p_lease_seconds integer
)
returns boolean
language sql
security definer
set search_path = public, pg_temp
as $$
  with renewed as (
    update public.gsc_sync_jobs
    set heartbeat_at = clock_timestamp(),
        lease_expires_at = clock_timestamp() + make_interval(secs => p_lease_seconds)
    where id = p_job_id
      and lease_owner = p_lease_owner
      and status in ('running', 'publishing')
      and lease_expires_at is not null
      and lease_expires_at > clock_timestamp()
    returning 1
  )
  select exists(select 1 from renewed);
$$;

create or replace function public.schedule_gsc_sync_retry(
  p_job_id uuid,
  p_lease_owner text,
  p_category text,
  p_message text,
  p_next_attempt_at timestamptz
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.gsc_sync_jobs
  set status = case when attempt_count >= max_attempts then 'failed' else 'retry_wait' end,
      completed_at = case when attempt_count >= max_attempts then clock_timestamp() else null end,
      error_code = p_category,
      error_message = p_message,
      failure_category = p_category,
      retryable = attempt_count < max_attempts,
      next_attempt_at = p_next_attempt_at,
      lease_owner = null,
      lease_expires_at = null,
      current_stage = case when attempt_count >= max_attempts then 'failed' else 'retry_wait' end
  where id = p_job_id
    and lease_owner = p_lease_owner
    and status in ('running', 'publishing')
    and lease_expires_at is not null
    and lease_expires_at > clock_timestamp();

  if not found then
    raise exception 'lease lost';
  end if;
end
$$;

create or replace function public.yield_gsc_sync_job(
  p_job_id uuid,
  p_lease_owner text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.gsc_sync_jobs
  set status = 'queued',
      next_attempt_at = clock_timestamp(),
      lease_owner = null,
      lease_expires_at = null,
      current_stage = 'continuing'
  where id = p_job_id
    and lease_owner = p_lease_owner
    and status = 'running'
    and lease_expires_at is not null
    and lease_expires_at > clock_timestamp();

  if not found then
    raise exception 'lease lost';
  end if;
end
$$;

create or replace function public.fail_gsc_sync_job(
  p_job_id uuid,
  p_lease_owner text,
  p_category text,
  p_message text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.gsc_sync_jobs
  set status = 'failed',
      completed_at = clock_timestamp(),
      error_code = p_category,
      error_message = p_message,
      failure_category = p_category,
      retryable = false,
      lease_owner = null,
      lease_expires_at = null,
      current_stage = 'failed'
  where id = p_job_id
    and lease_owner = p_lease_owner
    and status in ('running', 'publishing')
    and lease_expires_at is not null
    and lease_expires_at > clock_timestamp();

  if not found then
    raise exception 'lease lost';
  end if;
end
$$;

create or replace function public.begin_gsc_publication(
  p_job_id uuid,
  p_lease_owner text
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if (
    select count(*)
    from public.gsc_sync_job_datasets
    where sync_job_id = p_job_id
      and status = 'completed'
  ) <> 4 then
    raise exception 'all datasets are required';
  end if;

  update public.gsc_sync_jobs
  set status = 'publishing',
      current_stage = 'publishing',
      heartbeat_at = clock_timestamp()
  where id = p_job_id
    and lease_owner = p_lease_owner
    and status = 'running'
    and lease_expires_at is not null
    and lease_expires_at > clock_timestamp();

  if not found then
    raise exception 'lease lost';
  end if;
end
$$;

comment on function public.renew_gsc_sync_lease(uuid, text, integer)
  is 'Renews only the current owner''s still-unexpired worker lease.';
comment on function public.schedule_gsc_sync_retry(uuid, text, text, text, timestamptz)
  is 'Schedules retry only while the calling worker owns a still-unexpired lease.';
comment on function public.yield_gsc_sync_job(uuid, text)
  is 'Yields only while the calling worker owns a still-unexpired lease.';
comment on function public.fail_gsc_sync_job(uuid, text, text, text)
  is 'Marks failure only while the calling worker owns a still-unexpired lease.';
comment on function public.begin_gsc_publication(uuid, text)
  is 'Begins publication only while the calling worker owns a still-unexpired lease.';

revoke all on function public.renew_gsc_sync_lease(uuid, text, integer) from public, anon, authenticated;
revoke all on function public.schedule_gsc_sync_retry(uuid, text, text, text, timestamptz) from public, anon, authenticated;
revoke all on function public.yield_gsc_sync_job(uuid, text) from public, anon, authenticated;
revoke all on function public.fail_gsc_sync_job(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.begin_gsc_publication(uuid, text) from public, anon, authenticated;

grant execute on function public.renew_gsc_sync_lease(uuid, text, integer) to service_role;
grant execute on function public.schedule_gsc_sync_retry(uuid, text, text, text, timestamptz) to service_role;
grant execute on function public.yield_gsc_sync_job(uuid, text) to service_role;
grant execute on function public.fail_gsc_sync_job(uuid, text, text, text) to service_role;
grant execute on function public.begin_gsc_publication(uuid, text) to service_role;
