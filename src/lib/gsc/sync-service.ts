import "server-only";
import { env } from "@/lib/env.server";
import { resolveSyncTarget } from "@/lib/gsc/property-resolver";
import { computeSyncWindow } from "@/lib/gsc/date-window";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getJobById, type SyncJobRow } from "@/lib/gsc/sync-jobs-repo";
import { MissingScopeError, NoActiveConnectionError, NoSelectedPropertyError } from "@/lib/gsc/error-classification";

export type QueueSyncResult = {
  job: SyncJobRow | null;
  outcome: "queued" | "existing" | "cooldown";
  cooldownUntil: string | null;
};

/** Queue-only user path. No Google request or metric write occurs here. */
export async function queueSync(userId: string): Promise<QueueSyncResult> {
  const target = await resolveSyncTarget(userId);
  if (!target) throw new NoSelectedPropertyError("No Search Console property is selected.");
  if (target.connectionStatus !== "connected") throw new NoActiveConnectionError("No active Google connection was found.");
  if (!target.hasRequiredScope) throw new MissingScopeError("Search Console scope is missing.");

  const window = computeSyncWindow(new Date(), env.GSC_DATA_DELAY_DAYS);
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc("queue_gsc_sync", {
    p_user_id: userId,
    p_property_id: target.propertyId,
    p_connection_id: target.googleConnectionId,
    p_start_date: window.fullRangeStart,
    p_end_date: window.fullRangeEnd,
    p_cooldown_seconds: env.GSC_SYNC_COOLDOWN_SECONDS,
    p_max_attempts: env.GSC_SYNC_MAX_ATTEMPTS,
  });
  const result = data?.[0];
  if (error || !result) throw new Error("Failed to queue the Search Console sync.");
  if (result.outcome === "cooldown") return { job: null, outcome: "cooldown", cooldownUntil: result.cooldown_until };
  if (!result.job_id) throw new Error("Queued sync did not return a job identifier.");
  const job = await getJobById(result.job_id);
  if (!job) throw new Error("Queued sync job could not be loaded.");
  return { job, outcome: result.outcome === "existing" ? "existing" : "queued", cooldownUntil: null };
}
