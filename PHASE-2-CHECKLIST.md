# Phase 2 Checklist

## Product goal — user can...

- [x] Trigger a Search Console data import from the dashboard (`POST /api/gsc/sync`)
- [x] See the import's progress and outcome without reloading (`GET /api/gsc/sync-status`, polled while active)
- [x] View clicks/impressions/CTR/average position for the current 28 days vs. the previous 28 (`/dashboard`)
- [x] See a 56-day trend chart with the current-period boundary marked (`PerformanceChart`)
- [x] Browse every query for the current period, searchable, sortable, paginated (`/dashboard/queries`)
- [x] Browse every landing page for the current period, same controls, full URL on hover (`/dashboard/pages`)
- [x] Review every past sync attempt, success or failure (`/dashboard/settings/sync-history`)
- [x] Retry a sync after a failure, with a sanitized (never raw-provider) error message

## Architecture

- [x] `POST /api/gsc/sync` performs queueing only; durable bounded orchestration lives in `lib/gsc/worker-service.ts` and is invoked independently through the authenticated internal worker route
- [x] Modular by responsibility: `search-console-client.ts` (Google API), `date-window.ts` (pure date math), `calculations.ts` (pure aggregation), `schemas.ts`/`transform.ts` (validation + row mapping), `batching.ts`, `sync-lock.ts`, `sync-jobs-repo.ts`, `metrics-repo.ts`, `reports-repo.ts`, `property-resolver.ts`, `error-classification.ts`, `overview-service.ts`
- [x] Overview/trends aggregation logic (`buildOverview`/`buildTrends`) and sync-status computation (`buildSyncStatus`) each defined exactly once and shared between the API routes and the dashboard Server Component — no duplicated business logic between call sites
- [x] `query_page` dataset imported and stored (`gsc_query_page_metrics`) but intentionally not surfaced anywhere in the Phase 2 UI, per spec

## Database

- [x] `search_console_properties` gets a `unique (id, user_id)` (0009) so every downstream table's composite FK can bind to it
- [x] `gsc_sync_jobs` (0010): composite FKs to both `search_console_properties(id,user_id)` and `google_connections(id,user_id)`; partial unique index (`gsc_sync_jobs_one_active_per_property`) allows at most one `queued`/`running` job per property — enforced by Postgres itself, not application code
- [x] Four metrics tables (0011–0014): `gsc_daily_metrics`, `gsc_query_metrics`, `gsc_page_metrics`, `gsc_query_page_metrics` — same composite-FK ownership pattern, unique constraint matching the real upsert conflict target
- [x] RLS (0015): owner-read-only on all five new tables; `insert`/`update`/`delete` revoked from `authenticated`/`anon` — ingestion is service-role only
- [x] `gsc_query_report` / `gsc_page_report` (0016): `security definer` SQL functions, execute granted only to `service_role`, filter by `user_id` **and** `property_id` together (ownership by construction), whitelisted `ORDER BY` via repeated `CASE WHEN` branches (no dynamic SQL / no injection surface)
- [x] Covering indexes added for every new composite FK (0017), after `get_advisors` flagged them
- [x] Real disposable-Postgres security tests (`tests/database/phase2_gsc_security.sql`, run via Docker): cross-owner composite-FK rejection on all 5 tables, RLS owner-read + write-lockdown, partial-unique-index locking behavior, upsert idempotency (re-import updates in place, never duplicates), and cascade delete from `google_connections` down through every `gsc_*` table

## Sync engine

- [x] Date window: `GSC_DATA_DELAY_DAYS` (default 3) → `latestImportDate = today - delay`; 56-day total range = 28-day current + 28-day comparison period; all arithmetic in UTC calendar days (no local-timezone drift)
- [x] Pagination: `startRow += rowLimit` until a page returns fewer rows than requested; max `rowLimit` 25,000; every page validated against the raw Google response schema before any row is trusted
- [x] Idempotent, retry-safe snapshot staging uses job-scoped uniqueness; final publication transactionally replaces the requested range so stale rows are removed without exposing partial data
- [x] Locking: database-backed enqueue cooldown plus `FOR UPDATE SKIP LOCKED` worker claims, renewable leases, durable cursors, and automatic expired-lease recovery
- [x] Error classification (`error-classification.ts`): no selected property, no active connection, missing scope, Google 401/403/429/5xx, network timeout, malformed response, generic fallback — all mapped to a sanitized `{code, message}`, never the raw provider error
- [x] Never persists or logs access/refresh tokens, authorization codes, ID tokens, or raw provider responses — only `error.message` via `logServerError`

## API routes

- [x] `POST /api/gsc/sync` — auth + CSRF required; property always resolved server-side (`resolveSyncTarget`), never trusts a client-supplied ID; pre-job failures (no property/connection/scope) map to distinct HTTP statuses; post-job failures return 200 with `job.status === "failed"`
- [x] `GET /api/gsc/sync-status` — no CSRF (GET); returns active/last-succeeded/last-failed job + `initialImportRequired`
- [x] `GET /api/gsc/overview`, `GET /api/gsc/trends` — current-vs-comparison aggregation and the full 56-day series (missing days filled with zeros, since GSC omits zero-activity days entirely)
- [x] `GET /api/gsc/queries`, `GET /api/gsc/pages` — Zod-validated `{page, pageSize ≤ 100, sort, direction, search}`, default `sort=clicks, direction=desc`

## Dashboard UI

- [x] Three explicit states: no-data-with-Import-button, syncing-with-disabled-button, loaded-with-Refresh-button — driven by `SyncStatusBanner`
- [x] Metric cards never use naive green-for-up/red-for-down: direction color is computed against an explicit `lowerIsBetter` flag, so a falling average position (an improvement) renders green, not red
- [x] 56-day trend chart (Recharts via the shadcn `chart` primitive) with dual Y-axes (clicks/impressions) and a dashed reference line marking the current-period boundary
- [x] Shared `DataTable`/`ReportExplorer` shell: loading/empty/error states, debounced search-as-you-type, sortable columns, pagination — every reload triggered from an actual event handler (click or debounce timer), never a `useEffect` watching state, to stay compliant with `react-hooks/set-state-in-effect`
- [x] Page URLs truncated visually with the full URL in a `title` attribute (native tooltip)
- [x] Sync history page: full paginated list of every job, status badge, date range, row count, timestamps, and the sanitized error message for failures

## Known Phase 2 limitations (by design, not oversights)

- **External scheduler required**: the durable worker endpoint is implemented, but production invocation frequency is deployment configuration and no cron schedule is committed.
- **`query_page` dataset has no dedicated UI**: imported and stored for future analysis, per spec, but there is no `/api/gsc/query-pages` route or page this phase.
- **No CSP nonce, no key rotation, no font localization**: carried over from Phase 1's explicitly non-blocking list; unchanged in Phase 2.

## Bugs found and fixed during this build (live browser + Playwright verification)

- **`initialImportRequired` didn't account for a failed-only history**: a property whose only sync ever attempted had failed (never succeeded) incorrectly showed the first-time "Import data" prompt instead of "last sync failed" + retry. Root-caused via a Playwright e2e test, fixed by consolidating the computation into one shared `buildSyncStatus()` helper (previously duplicated and independently wrong in two places), with a dedicated unit test covering exactly this case.
- **`SyncStatusBanner` could get stuck showing "Syncing..." forever**: since a sync completes synchronously within the request, the job returned by `POST /api/gsc/sync` is almost always already terminal (`succeeded`/`failed`), not `queued`/`running` — the client was unconditionally storing it into `active`. Fixed to route a terminal job into `lastSucceeded`/`lastFailed` instead, only treating it as `active` in the genuine `alreadyActive` (concurrent sync) case.
- **RPC parameters silently dropped (`p_direction`, `p_page_size`)**: two Server Component pages imported shared constants from a Client Component (`"use client"` module) — plain, non-component exports come through as `undefined` across that boundary. PostgREST then reported a generic "function not found" 404 instead of the real cause. Fixed by moving the shared constants into a plain module (`lib/gsc/report-defaults.ts`) with no client boundary, plus a regression test asserting every RPC argument is defined.
- **Functions passed across the Server→Client boundary**: column definitions (containing `render` closures) were defined in a Server Component and passed as a prop to a Client Component — not valid in the RSC model, caught only at runtime (the production build's static analysis did not flag it). Fixed by moving each report's column definitions into small dedicated Client Component wrappers (`QueriesExplorer`, `PagesExplorer`) that only accept serializable props from their Server Component parents.
- **PostgREST schema-cache staleness after migration 0016**: `gsc_query_report`/`gsc_page_report` returned 404 from PostgREST despite being correct, granted, and directly callable via SQL — resolved by re-running `create or replace function` to force a fresh schema-reload event; not a code defect, but confirms the ordinary `NOTIFY pgrst, 'reload schema'` path isn't always sufficient after an edit-and-reapply migration cycle.

## Test results (this session)

- **Vitest** (`npm test`): 149/149 passing — pure date/calculation/batching/schema/transform units, sync-lock race handling, full sync-service orchestration (happy path, idempotent re-run, failure classification, empty import), RPC-argument mapping regression, `buildSyncStatus` regression, route-level auth/CSRF/validation, overview aggregation math.
- **Real database security tests** (`npm run test:db`, Docker + every real migration): phase 1 and phase 2 suites both pass — composite-FK ownership across all 5 GSC tables, RLS lockdown, partial-unique sync-job locking, upsert idempotency, cascade deletes.
- **Playwright** (`npm run test:e2e`): all 9 new GSC specs (empty dashboard, sync flow, sync failure, queries table ×2, pages table ×2, plus the shared suite) pass individually; a pre-existing, external Supabase Auth Admin API flake (`unrecognized JWT kid`, intermittent JWKS issue) occasionally fails whichever spec happens to call the shared `ensureTestUser()` fixture at that moment — unrelated to any Phase 2 code, and reproducible against specs untouched by this work too.
- `npm run lint` and `npm run typecheck`: clean.
- `npm run build`: clean, all 6 new API routes and 4 new pages registered correctly.

## Manual verification against real credentials (completed 2026-07-22)

- [x] Dashboard's no-data → Import → sanitized-failure flow verified against a real (fixture) Google connection with intentionally-invalid encrypted tokens: the sync fails safely with a sanitized `sync_failed` message, no raw error leaked, and — critically — **zero orphaned job rows**, confirming failures before job creation never leave partial state
- [x] Loaded dashboard state (metric cards + chart) verified against real seeded `gsc_daily_metrics` rows in the live dev Supabase project, including the "lower is better" green-for-decreasing-position color logic
- [x] Queries/Pages report pages and Sync History page all verified against real seeded data in the live dev Supabase project, including search-as-you-type and column sorting
- [x] Confirmed the chart-appears-empty issue seen in one screenshot was a screenshot/viewport artifact, not a rendering bug, by inspecting the live SVG path data directly and reproducing cleanly on a production build (`next build && next start`)
