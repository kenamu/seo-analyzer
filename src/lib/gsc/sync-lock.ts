import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/service-role";

const UNIQUE_VIOLATION = "23505";

export type SyncLockResult =
  | { outcome: "started"; jobId: string }
  | { outcome: "already_active"; jobId: string; status: "queued" | "running" };

/**
 * Starting a job is a single INSERT; the partial unique index
 * gsc_sync_jobs_one_active_per_property (see migration 0010) rejects a
 * second concurrent attempt outright with a unique-violation, so there is no
 * read-then-write gap to race -- no advisory lock or stored procedure
 * needed, matching Phase 1's preference for plain constraints wherever a
 * single statement suffices.
 */
export async function startOrReturnActiveJob(params: {
  userId: string;
  propertyId: string;
  googleConnectionId: string;
  syncType: "initial" | "manual";
  requestedStartDate: string;
  requestedEndDate: string;
}): Promise<SyncLockResult> {
  const supabase = createServiceRoleClient();

  const { data: inserted, error } = await supabase
    .from("gsc_sync_jobs")
    .insert({
      user_id: params.userId,
      search_console_property_id: params.propertyId,
      google_connection_id: params.googleConnectionId,
      sync_type: params.syncType,
      status: "queued",
      requested_start_date: params.requestedStartDate,
      requested_end_date: params.requestedEndDate,
      rows_processed: 0,
      daily_rows: 0,
      query_rows: 0,
      page_rows: 0,
      query_page_rows: 0,
    })
    .select("id")
    .single();

  if (!error && inserted) {
    return { outcome: "started", jobId: inserted.id };
  }

  if (error?.code !== UNIQUE_VIOLATION) {
    throw new Error("Failed to create sync job.");
  }

  const { data: active, error: lookupError } = await supabase
    .from("gsc_sync_jobs")
    .select("id, status")
    .eq("search_console_property_id", params.propertyId)
    .in("status", ["queued", "running"])
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lookupError || !active) {
    throw new Error("Failed to load the active sync job.");
  }

  return {
    outcome: "already_active",
    jobId: active.id,
    status: active.status as "queued" | "running",
  };
}
