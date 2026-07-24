import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logServerError } from "@/lib/security/logger";
import { resolveSyncTarget } from "@/lib/gsc/property-resolver";
import { buildSyncStatus, getActiveJob, getLastJobByStatus } from "@/lib/gsc/sync-jobs-repo";
import type { SyncStatusDTO } from "@/types/gsc";

export async function GET() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (!userId) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  try {
    const target = await resolveSyncTarget(userId);
    if (!target) {
      const status: SyncStatusDTO = {
        active: null,
        lastSucceeded: null,
        lastFailed: null,
        initialImportRequired: true,
      };
      return NextResponse.json(status);
    }

    const [active, lastSucceeded, lastFailed] = await Promise.all([
      getActiveJob(target.propertyId),
      getLastJobByStatus(target.propertyId, "succeeded"),
      getLastJobByStatus(target.propertyId, "failed"),
    ]);

    return NextResponse.json(buildSyncStatus(active, lastSucceeded, lastFailed));
  } catch (error) {
    logServerError("gsc_sync_status_failed", error, { userId });
    return NextResponse.json({ error: "failed_to_load_sync_status" }, { status: 500 });
  }
}
