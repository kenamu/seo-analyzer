# Phase 2 small-property smoke test

Run this only in staging with a low-volume Search Console property.

1. Back up staging, run `npm run preflight:phase2` with a server-side database URL, save the output, and stop for any blocking finding. Apply migrations 0001 through 0021 only after migration-history verification and confirm the populated-upgrade database test passes.
2. Configure all Supabase, Google OAuth, encryption, worker, and runtime variables. For Vercel Cron, configure `CRON_SECRET` and confirm the project plan supports one-minute schedules.
3. Connect the low-volume Google account with Search Console readonly consent and select one property.
4. From the dashboard, queue the initial sync and confirm the API returns HTTP 202.
5. Confirm `gsc_sync_jobs.status` becomes `queued`.
6. Observe the scheduler or invoke one iteration:
   `curl -H "Authorization: Bearer $GSC_WORKER_SECRET" "$STAGING_URL/api/internal/gsc-worker"`.
7. Confirm the job becomes `running`, with a recent heartbeat and unexpired lease.
8. Repeat worker iterations and verify each `gsc_sync_job_datasets.next_start_row` advances only after its staged page exists.
9. Verify `daily`, `query`, `page`, and `query_page` all become `completed`.
10. Observe `publishing`; confirm staging is never returned by reporting APIs.
11. Confirm the job becomes `succeeded`, has `published_at`, releases its lease, and records exact dataset counts.
12. Verify dashboard clicks, impressions, CTR, and weighted position.
13. Verify current 28 days versus the preceding 28 days, including a previous-zero case if available.
14. Verify the trend chart contains the expected dates and values.
15. Verify top-query server-side search, sorting, and pagination.
16. Verify top-page server-side search, sorting, pagination, and full URL accessibility.
17. Queue a second sync after the configured cooldown and run it to success.
18. Confirm production unique keys contain no duplicates and totals did not inflate.
19. With a deterministic staging fixture, omit one previously returned row from the second snapshot.
20. Confirm that row remains visible until publication and is removed afterward while out-of-range rows remain.
21. Force a deterministic 429 or temporary 5xx response.
22. Confirm `retry_wait`, a future `next_attempt_at`, released lease, and later recovery.
23. Force a permanent failure and confirm the previous successful dashboard metrics remain visible.
24. Log out and confirm navigation reaches `/login` and Supabase auth cookies are gone.
25. Reload `/dashboard`; confirm it redirects to `/login`. Open a fresh browser context and confirm it is also unauthenticated.
26. In a controlled database fixture, claim a running job and expire its lease before yield; confirm the former owner receives `lease lost` and cannot change status, lease, retry, or cursor fields.
27. Invoke stale recovery or claim with a replacement worker and confirm the durable cursor resumes unchanged.
28. Expire a lease while a deterministic provider request returns 429 or 5xx; confirm the old worker reports `lease_lost` and cannot write `retry_wait` or `failed`.
29. Confirm the replacement worker or stale recovery can subsequently claim the job.
30. Constrain the deterministic worker execution budget so the first provider attempt fits but its retry delay plus minimum request does not.
31. Confirm `gsc_worker_retry_skipped` is logged and no provider request begins after the safe deadline.
32. Repeat with a shorter-but-valid second attempt and confirm its request timeout is smaller than the first attempt's timeout.

Operationally, check `GET /api/internal/gsc-worker/health` during the run. No queued job should remain older than five minutes and no heartbeat should age beyond its lease.
