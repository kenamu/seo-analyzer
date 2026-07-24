import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { env } from "@/lib/env.server";
import { resolveSyncTarget } from "@/lib/gsc/property-resolver";
import { computeSyncWindow } from "@/lib/gsc/date-window";
import { getPageReport } from "@/lib/gsc/reports-repo";
import { REPORT_DEFAULT_DIRECTION, REPORT_PAGE_SIZE } from "@/lib/gsc/report-defaults";
import { PagesExplorer } from "@/components/dashboard/pages-explorer";
import type { PageRowDTO } from "@/types/gsc";

const DEFAULT_SORT = "clicks";

export const metadata: Metadata = { title: "Pages · SEO Analyzer" };

export default async function PagesPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const target = await resolveSyncTarget(userId);
  let initialRows: PageRowDTO[] = [];
  let initialTotalCount = 0;

  if (target) {
    const window = computeSyncWindow(new Date(), env.GSC_DATA_DELAY_DAYS);
    const report = await getPageReport({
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
        <h1 className="text-2xl font-semibold tracking-tight">Pages</h1>
        <p className="text-muted-foreground">
          Landing pages for the current 28-day period, ranked by clicks.
        </p>
      </div>

      <PagesExplorer initialRows={initialRows} initialTotalCount={initialTotalCount} />
    </div>
  );
}
