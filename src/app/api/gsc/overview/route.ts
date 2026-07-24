import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logServerError } from "@/lib/security/logger";
import { env } from "@/lib/env.server";
import { resolveSyncTarget } from "@/lib/gsc/property-resolver";
import { computeSyncWindow } from "@/lib/gsc/date-window";
import { listDailyMetricsInRange } from "@/lib/gsc/metrics-repo";
import { buildOverview } from "@/lib/gsc/overview-service";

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
      return NextResponse.json({ error: "no_selected_property" }, { status: 404 });
    }

    const window = computeSyncWindow(new Date(), env.GSC_DATA_DELAY_DAYS);
    const rows = await listDailyMetricsInRange(target.propertyId, {
      startDate: window.fullRangeStart,
      endDate: window.fullRangeEnd,
    });

    return NextResponse.json(buildOverview(rows, window));
  } catch (error) {
    logServerError("gsc_overview_failed", error, { userId });
    return NextResponse.json({ error: "failed_to_load_overview" }, { status: 500 });
  }
}
