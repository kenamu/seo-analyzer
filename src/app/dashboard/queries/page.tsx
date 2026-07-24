import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env.server";
import { resolveSyncTarget } from "@/lib/gsc/property-resolver";
import { computeSyncWindow } from "@/lib/gsc/date-window";
import { getQueryReport } from "@/lib/gsc/reports-repo";
import { REPORT_DEFAULT_DIRECTION, REPORT_PAGE_SIZE } from "@/lib/gsc/report-defaults";
import { QueriesExplorer } from "@/components/dashboard/queries-explorer";
import type { QueryRowDTO } from "@/types/gsc";

const DEFAULT_SORT = "clicks";

export const metadata: Metadata = { title: "Queries · SEO Analyzer" };

export default async function QueriesPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const target = await resolveSyncTarget(userId);
  let initialRows: QueryRowDTO[] = [];
  let initialTotalCount = 0;

  if (target) {
    const window = computeSyncWindow(new Date(), env.GSC_DATA_DELAY_DAYS);
    const report = await getQueryReport({
      userId,
      propertyId: target.propertyId,
      startDate: window.currentPeriodStart,
      endDate: window.currentPeriodEnd,
      search: "",
      sort: DEFAULT_SORT,
      direction: REPORT_DEFAULT_DIRECTION,
      page: 1,
      pageSize: REPORT_PAGE_SIZE,
    });
    initialRows = report.rows;
    initialTotalCount = report.totalCount;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Queries</h1>
        <p className="text-muted-foreground">
          Search queries for the current 28-day period, ranked by clicks.
        </p>
      </div>

      <QueriesExplorer initialRows={initialRows} initialTotalCount={initialTotalCount} />
    </div>
  );
}
