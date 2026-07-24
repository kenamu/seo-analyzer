-- Final Phase 2 upgrade hardening. Migration 0019 normalizes legacy jobs before
-- this migration adds state relationships used by the durable worker.

create index gsc_sync_jobs_expired_lease_idx
  on public.gsc_sync_jobs (lease_expires_at)
  where status in ('running', 'publishing');

alter table public.gsc_sync_jobs
  add constraint gsc_sync_jobs_attempt_bounds check (attempt_count <= max_attempts) not valid,
  add constraint gsc_sync_jobs_lease_state check (
    (
      status in ('running', 'publishing')
      and lease_owner is not null
      and btrim(lease_owner) <> ''
      and lease_expires_at is not null
      and heartbeat_at is not null
    )
    or
    (
      status not in ('running', 'publishing')
      and lease_owner is null
      and lease_expires_at is null
    )
  ) not valid,
  add constraint gsc_sync_jobs_publication_state check (
    (status = 'succeeded' and published_at is not null)
    or (status <> 'succeeded' and published_at is null)
  ) not valid;

alter table public.gsc_sync_jobs validate constraint gsc_sync_jobs_attempt_bounds;
alter table public.gsc_sync_jobs validate constraint gsc_sync_jobs_lease_state;
alter table public.gsc_sync_jobs validate constraint gsc_sync_jobs_publication_state;

alter table public.gsc_sync_job_datasets
  add constraint gsc_sync_job_datasets_timestamps check (
    (status = 'pending' and started_at is null and completed_at is null)
    or (status = 'running' and started_at is not null and completed_at is null)
    or (status = 'completed' and started_at is not null and completed_at is not null)
  ) not valid;
alter table public.gsc_sync_job_datasets
  validate constraint gsc_sync_job_datasets_timestamps;

create or replace function public.gsc_worker_health()
returns table(
  queued_count bigint,
  retry_wait_count bigint,
  stale_count bigint,
  oldest_queued_age_seconds bigint,
  oldest_retry_age_seconds bigint,
  oldest_running_heartbeat_age_seconds bigint
)
language sql
security definer
set search_path = public, pg_temp
as $$
  select
    count(*) filter (where status = 'queued'),
    count(*) filter (where status = 'retry_wait'),
    count(*) filter (
      where status in ('running', 'publishing')
        and (lease_expires_at is null or lease_expires_at <= now())
    ),
    coalesce(extract(epoch from now() - min(created_at) filter (where status = 'queued'))::bigint, 0),
    coalesce(extract(epoch from now() - min(next_attempt_at) filter (where status = 'retry_wait'))::bigint, 0),
    coalesce(extract(epoch from now() - min(heartbeat_at) filter (where status in ('running', 'publishing')))::bigint, 0)
  from public.gsc_sync_jobs
  where status in ('queued', 'retry_wait', 'running', 'publishing');
$$;

revoke all on function public.gsc_worker_health() from public, anon, authenticated;
grant execute on function public.gsc_worker_health() to service_role;
