# Phase 2 durable Search Console sync operations

## Architecture

`POST /api/gsc/sync` authenticates the Supabase session, verifies CSRF, resolves the selected property server-side, and calls `queue_gsc_sync`. It never calls Google. The database function serializes requests per property, returns an existing active job, enforces the cooldown, or creates one queued job plus four dataset cursors.

`GET` and `POST /api/internal/gsc-worker` are the independent worker entry points. They claim one eligible job using `FOR UPDATE SKIP LOCKED`, process at most the configured page/time budget, checkpoint each Google page transactionally into job-scoped staging, and yield the job for a later invocation. No promise, timer, process memory, or response lifetime is used as a queue.

Job states are `queued`, `running`, `publishing`, `retry_wait`, `succeeded`, `failed`, and `cancelled`. The partial unique index treats the first four as active and permits only one active job per property.

## Leases, cursors, retries, and recovery

A claim assigns an opaque worker UUID, lease expiry, heartbeat, and increments `attempt_count`. Every worker-owned database mutation requires the matching job ID and lease owner, an allowed mutable state, and a non-null lease later than PostgreSQL `clock_timestamp()`. This includes renewal, staging/cursor progress, yield, retry, failure, and publication transitions. Database time is authoritative for mutation authorization; an application clock is never sufficient. Once a lease expires, that worker stops without changing or clearing the job, and stale recovery owns the next transition. The sanitized worker outcome is `lease_lost`.

Runtime configuration is rejected unless heartbeat is no more than one third of the lease and the maximum run leaves at least 30 seconds of lease margin. Defaults are a 120-second lease, 30-second heartbeat/request bound, and 45-second run. Elapsed execution budgets use the monotonic application clock. Before every Google attempt the worker conditionally renews the database lease, recomputes the remaining run and lease budgets, and creates a fresh request controller with a timeout equal to the smallest safe budget. That timeout can shrink between attempts. Backoff, jitter, and `Retry-After` are considered before sleeping; no retry begins unless both the delay and a useful request fit before the shutdown and lease margins.

Expired running/publishing leases are concurrency-safely moved to `retry_wait` by the next claim operation and resume at the persisted cursor. Jobs at `max_attempts` become failed and release the property lock. Google 429, selected 5xx, timeouts, resets, DNS and temporary connection failures receive bounded in-request retries with jitter and `Retry-After`; exhaustion schedules a durable exponential-backoff retry only if that database mutation still owns an unexpired lease. A lease that expires during a provider request prevents the old worker from yielding, retrying, or recording failure. Authentication, authorization, scope, and malformed-data failures are terminal only when the current worker can persist that transition under a valid lease.

## Snapshot publication and retention

Incomplete data is written only to service-role staging tables keyed by job. Browser roles have no staging access. After all four cursors are complete, `publish_gsc_sync` locks the job and validates its owner and unexpired lease inside the same transaction. That transaction-start lease check authorizes the atomic delete/insert/publication unit; recovery cannot acquire the locked row until it commits or rolls back. It deletes production rows only for the property/requested range/`web` search type, inserts all staged datasets, records exact counts and boundaries, marks the job succeeded, and releases the lease. Failed jobs never change the prior production snapshot. Successful publication removes stale rows absent from Google. Staged metric rows are deleted immediately after successful publication; failed-job staging remains until the job is deleted for diagnosis/resume.

## Worker authentication and invocation

Set `GSC_WORKER_SECRET` to at least 32 random characters. Invoke one local or staging iteration with either supported method:

```bash
curl -X POST https://YOUR_DEPLOYMENT/api/internal/gsc-worker \
  -H "Authorization: Bearer $GSC_WORKER_SECRET"

curl https://YOUR_DEPLOYMENT/api/internal/gsc-worker \
  -H "Authorization: Bearer $GSC_WORKER_SECRET"
```

The route uses a constant-time digest comparison, has no browser-session path, returns only sanitized job ID/outcome/page count/status, and never returns lease ownership or credentials.

`vercel.json` invokes the GET route every minute. In Vercel, set `CRON_SECRET` to at least 32 random characters; Vercel sends it as `Authorization: Bearer …`. The route accepts either `CRON_SECRET` (native cron) or `GSC_WORKER_SECRET` (manual/external invocation) using constant-time digest comparison. Do not put either value in a URL. Once-per-minute cron requires Vercel Pro or Enterprise as of July 2026; Hobby supports only daily cron and is not suitable for this worker model.

## Environment

- `GSC_WORKER_SECRET`: required in production; minimum 32 characters.
- `CRON_SECRET`: required when native Vercel Cron is enabled; minimum 32 characters.
- `GSC_SYNC_LEASE_SECONDS`: lease duration, default 120.
- `GSC_SYNC_HEARTBEAT_SECONDS`: operational heartbeat target, default 30.
- `GSC_SYNC_MAX_ATTEMPTS`: claim attempts before terminal failure, default 5.
- `GSC_SYNC_RETRY_BASE_SECONDS`: exponential retry base, default 30.
- `GSC_SYNC_RETRY_MAX_SECONDS`: retry cap, default 1800.
- `GSC_SYNC_MAX_PAGES_PER_RUN`: bounded pages per invocation, default 2.
- `GSC_SYNC_MAX_RUN_SECONDS`: worker time budget, default 45.
- `GSC_SYNC_COOLDOWN_SECONDS`: database-backed user request cooldown, default 300.

All are server-only and validated at startup. Never prefix them with `NEXT_PUBLIC_`. `GSC_WORKER_SECRET` has no default. `CRON_SECRET` is optional to the application only so external POST schedulers remain possible, but it is operationally required by the committed Vercel cron.

## Migration 0019–0021 compatibility

Migration 0019 was corrected before its first commit because a later migration cannot repair rows if 0019 fails during validation. Its populated-upgrade policy is:

- existing production metrics are never deleted;
- legacy `succeeded` jobs remain succeeded, retain counts, receive `completed_at`/`published_at` from existing timestamps, and need no staging or cursor rows;
- legacy `failed` jobs remain terminal and receive compatible completion metadata;
- legacy `queued` or `running` request-bound jobs are not resumable because they have no durable cursors/staging, so they become terminal `failed` jobs with `legacy_job_not_resumable`;
- leases are cleared and old active jobs no longer block a new durable queue request.

Migration 0020 adds lease/state/timestamp checks, an expired-lease index, and the service-role-only worker health function. Migration 0021 replaces worker transition functions so yield, durable retry, permanent failure, renewal, and publication entry all reject an expired lease using database time. It preserves function signatures, safe `search_path`, service-role-only grants, and calling-code compatibility. `npm run test:db` separately builds a populated migration-0018 database, applies 0019–0021, and proves metrics/reporting and ownership survive.

## Runbook

Inspect `/dashboard/settings/sync-history` or query `gsc_sync_jobs` and `gsc_sync_job_datasets` with a service-role/admin connection. Do not expose lease fields to users. A queued or retry-wait job becomes eligible at `next_attempt_at`. A running job with an expired lease is recovered automatically on the next worker invocation. To retry a terminal failed job, use the dashboard after the cooldown; this creates a new job while retaining old production data. Do not manually change cursors unless the associated staging rows and Google pagination semantics have been verified together.

To inspect queue health without exposing tenant details, call `GET /api/internal/gsc-worker/health` with a worker bearer secret. It returns aggregate queued/retrying/stale counts and oldest ages. Alert when the oldest queued job exceeds five minutes, a running heartbeat is older than the configured lease, stale count is nonzero, retry count grows for 15 minutes, or worker authorization failures repeat. Worker and health responses never include tenant IDs, leases, credentials, or provider bodies.

Structured server logs use `gsc_worker_lease_lost` for rejected expired-owner operations and `gsc_worker_retry_skipped` for provider delays or remaining budgets that cannot accommodate another useful request. Alert on sustained growth in either event. These records contain only the job ID, safe operation/reason classification, and timestamp; the lease-owner value and provider response are never logged. Stale recoveries remain visible through the aggregate stale count and `lease_expired` job failure category.

To process a local queue, start the app, queue through the dashboard, and repeat the curl command until the status is terminal. Inspect dataset cursors after each call. A `retry_wait` row becomes eligible at `next_attempt_at`; do not manually advance it. Stale jobs recover on the next worker claim. Confirm publication using `published_at`, exact row counters, and the dashboard; stale rows in the imported date range disappear only after success.

## Rollback, recovery, and limits

Schema migrations are forward-only; roll back application code only to a version that understands the migrated job states. A failed migration must be rolled forward after diagnosing the transaction—never delete production metric rows as repair. Failed refreshes leave the previous published snapshot visible.

The high-volume database test stages 3,056 rows across bounded commits and atomically publishes them in approximately a fraction of a second on disposable PostgreSQL; production latency must be monitored because hardware and query-page cardinality differ. The current publication transaction is not partitioned. Reassess database-native orchestration or partitioning when publication approaches the Vercel/database timeout, staging reaches hundreds of thousands of rows per property, or lock duration affects reporting. Failed-job staging follows job retention rather than a timed cleanup policy and should be purged by an operator only after the job is terminal and no longer needed for diagnosis.

Playwright uses a per-run port and a dedicated `.next-e2e` directory, does not reuse a development server or the developer-owned `.next` cache, and removes only that validated test directory at teardown. Logout coverage verifies cookie removal, protected-route denial after reload, and browser-context isolation.

The controlled staging procedure is in `docs/phase2-small-property-smoke-test.md`.
