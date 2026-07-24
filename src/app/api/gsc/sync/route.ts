import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { verifyCsrfProtectedRequest } from "@/lib/security/csrf";
import { logServerError } from "@/lib/security/logger";
import { queueSync } from "@/lib/gsc/sync-service";
import { toSyncJobDTO } from "@/lib/gsc/sync-jobs-repo";
import { classifySyncError } from "@/lib/gsc/error-classification";

const STATUS_BY_CODE: Record<string, number> = {
  no_selected_property: 404,
  no_active_connection: 409,
  missing_scope: 409,
  reconnect_required: 409,
};

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (!userId) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  if (!(await verifyCsrfProtectedRequest(request))) {
    return NextResponse.json({ error: "invalid_csrf" }, { status: 403 });
  }

  try {
    const result = await queueSync(userId);
    if (result.outcome === "cooldown") {
      return NextResponse.json({ error: "sync_cooldown", cooldownUntil: result.cooldownUntil }, { status: 429 });
    }
    return NextResponse.json(
      { job: toSyncJobDTO(result.job!), alreadyActive: result.outcome === "existing" },
      { status: result.outcome === "queued" ? 202 : 200 },
    );
  } catch (error) {
    const classification = classifySyncError(error);
    logServerError("gsc_sync_request_failed", error, { userId });
    return NextResponse.json(
      { error: classification.code, message: classification.message },
      { status: STATUS_BY_CODE[classification.code] ?? 500 },
    );
  }
}
