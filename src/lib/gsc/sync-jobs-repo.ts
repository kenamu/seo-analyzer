import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { Database } from "@/lib/supabase/database.types";
import type { SyncJobDTO, SyncJobStatus, SyncStatusDTO } from "@/types/gsc";

export type SyncJobRow = Database["public"]["Tables"]["gsc_sync_jobs"]["Row"];

const ACTIVE_STATUSES = ["queued", "running", "publishing", "retry_wait"] as const;

export function toSyncJobDTO(job: SyncJobRow): SyncJobDTO {
  return {
    id: job.id,
    status: job.status as SyncJobStatus,
    syncType: job.sync_type,
    requestedStartDate: job.requested_start_date,
    requestedEndDate: job.requested_end_date,
    actualStartDate: job.actual_start_date,
    actualEndDate: job.actual_end_date,
    rowsProcessed: job.rows_processed,
    dailyRows: job.daily_rows,
    queryRows: job.query_rows,
    pageRows: job.page_rows,
    queryPageRows: job.query_page_rows,
    errorCode: job.error_code,
    errorMessage: job.error_message,
    startedAt: job.started_at,
    completedAt: job.completed_at,
    createdAt: job.created_at,
    currentDataset: job.current_dataset,
    currentStartRow: job.current_start_row,
    currentStage: job.current_stage,
    pagesProcessed: job.pages_processed,
    heartbeatAt: job.heartbeat_at,
    nextAttemptAt: job.next_attempt_at,
    attemptCount: job.attempt_count,
    maxAttempts: job.max_attempts,
    publishedAt: job.published_at,
    retryable: job.retryable,
  };
}

/**
 * Every function here throws on a Supabase error instead of returning
 * {data, error} -- matching the Phase 1 remediation convention (repos throw,
 * routes catch and classify) so a swallowed error can never silently persist
 * a partial job state.
 */

export async function getJobById(jobId: string): Promise<SyncJobRow | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("gsc_sync_jobs")
    .select("*")
    .eq("id", jobId)
    .maybeSingle();
  if (error) throw new Error("Failed to load the sync job.");
  return data;
}

export async function getActiveJob(propertyId: string): Promise<SyncJobRow | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("gsc_sync_jobs")
    .select("*")
    .eq("search_console_property_id", propertyId)
    .in("status", ACTIVE_STATUSES)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Failed to load the active sync job.");
  return data;
}

export async function getLastJobByStatus(
  propertyId: string,
  status: "succeeded" | "failed",
): Promise<SyncJobRow | null> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("gsc_sync_jobs")
    .select("*")
    .eq("search_console_property_id", propertyId)
    .eq("status", status)
    .order("completed_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new Error("Failed to load the sync job.");
  return data;
}

/**
 * Shared by GET /api/gsc/sync-status and the dashboard Server Component so
 * "initial import required" is defined exactly once: it's only true when
 * there is no history at all (no active, succeeded, or failed job) --
 * a property whose only sync ever failed must show "last sync failed" with
 * a retry action, never the first-time "Import data" prompt.
 */
export function buildSyncStatus(
  active: SyncJobRow | null,
  lastSucceeded: SyncJobRow | null,
  lastFailed: SyncJobRow | null,
): SyncStatusDTO {
  return {
    active: active ? toSyncJobDTO(active) : null,
    lastSucceeded: lastSucceeded ? toSyncJobDTO(lastSucceeded) : null,
    lastFailed: lastFailed ? toSyncJobDTO(lastFailed) : null,
    initialImportRequired: !active && !lastSucceeded && !lastFailed,
  };
}

export async function listSyncHistory(
  propertyId: string,
  params: { page: number; pageSize: number },
): Promise<{ jobs: SyncJobRow[]; total: number }> {
  const supabase = createServiceRoleClient();
  const from = (params.page - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  const { data, error, count } = await supabase
    .from("gsc_sync_jobs")
    .select("*", { count: "exact" })
    .eq("search_console_property_id", propertyId)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (error) throw new Error("Failed to load sync history.");
  return { jobs: data ?? [], total: count ?? 0 };
}
