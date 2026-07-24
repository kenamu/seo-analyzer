import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { logServerError } from "@/lib/security/logger";
import { env } from "@/lib/env.server";
import { resolveSyncTarget } from "@/lib/gsc/property-resolver";
import { computeSyncWindow } from "@/lib/gsc/date-window";
import { getQueryReport } from "@/lib/gsc/reports-repo";
import { reportQuerySchema } from "@/lib/validation/gsc";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (!userId) {
    return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  }

  const validated = reportQuerySchema.safeParse(
    Object.fromEntries(request.nextUrl.searchParams),
  );
  if (!validated.success) {
    return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  }

  try {
    const target = await resolveSyncTarget(userId);
    if (!target) {
      return NextResponse.json({ error: "no_selected_property" }, { status: 404 });
    }

    const window = computeSyncWindow(new Date(), env.GSC_DATA_DELAY_DAYS);
    const report = await getQueryReport({
      userId,
      propertyId: target.propertyId,
      startDate: window.currentPeriodStart,
      endDate: window.currentPeriodEnd,
      search: validated.data.search,
      sort: validated.data.sort,
      direction: validated.data.direction,
      page: validated.data.page,
      pageSize: validated.data.pageSize,
    });

    return NextResponse.json(report);
  } catch (error) {
    logServerError("gsc_queries_failed", error, { userId });
    return NextResponse.json({ error: "failed_to_load_queries" }, { status: 500 });
  }
}
