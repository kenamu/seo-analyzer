import { NextResponse } from "next/server";
import { isAuthorizedWorkerRequest } from "@/lib/gsc/worker-auth";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { logServerError } from "@/lib/security/logger";

export async function GET(request: Request) {
  if (!isAuthorizedWorkerRequest(request)) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const supabase = createServiceRoleClient();
    const { data, error } = await supabase.rpc("gsc_worker_health");
    if (error || !data?.[0]) throw new Error("Failed to load worker health.");
    return NextResponse.json({
      queuedCount: data[0].queued_count,
      retryWaitCount: data[0].retry_wait_count,
      staleCount: data[0].stale_count,
      oldestQueuedAgeSeconds: data[0].oldest_queued_age_seconds,
      oldestRetryAgeSeconds: data[0].oldest_retry_age_seconds,
      oldestRunningHeartbeatAgeSeconds: data[0].oldest_running_heartbeat_age_seconds,
    });
  } catch (error) {
    logServerError("gsc_worker_health_failed", error);
    return NextResponse.json({ error: "worker_health_failed" }, { status: 500 });
  }
}
