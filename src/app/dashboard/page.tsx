import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getConnectionSummary } from "@/lib/google/connection-repo";
import { listUserProperties } from "@/lib/google/properties-repo";
import { getCsrfToken } from "@/lib/security/csrf";
import { IntegrationsPanel } from "@/components/dashboard/integrations-panel";
import { SyncStatusBanner } from "@/components/dashboard/sync-status-banner";
import { MetricCard } from "@/components/dashboard/metric-card";
import { PerformanceChart } from "@/components/dashboard/performance-chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { env } from "@/lib/env.server";
import { resolveSyncTarget } from "@/lib/gsc/property-resolver";
import { computeSyncWindow } from "@/lib/gsc/date-window";
import { buildSyncStatus, getActiveJob, getLastJobByStatus } from "@/lib/gsc/sync-jobs-repo";
import { listDailyMetricsInRange } from "@/lib/gsc/metrics-repo";
import { buildOverview, buildTrends } from "@/lib/gsc/overview-service";
import type { SyncStatusDTO } from "@/types/gsc";

export const metadata: Metadata = { title: "Dashboard · SEO Analyzer" };

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("onboarding_completed")
    .eq("id", userId)
    .single();

  if (!profile?.onboarding_completed) redirect("/onboarding/connect-google");

  const [connection, propertiesResult, csrfToken, syncTarget] = await Promise.all([
    getConnectionSummary(userId),
    listUserProperties(supabase, userId),
    getCsrfToken(),
    resolveSyncTarget(userId),
  ]);
  const selectedProperty = propertiesResult.find((property) => property.is_selected);

  let syncStatus: SyncStatusDTO = {
    active: null,
    lastSucceeded: null,
    lastFailed: null,
    initialImportRequired: true,
  };
  let overview: ReturnType<typeof buildOverview> | null = null;
  let trends: ReturnType<typeof buildTrends> | null = null;

  if (syncTarget) {
    const [activeJob, lastSucceededJob, lastFailedJob] = await Promise.all([
      getActiveJob(syncTarget.propertyId),
      getLastJobByStatus(syncTarget.propertyId, "succeeded"),
      getLastJobByStatus(syncTarget.propertyId, "failed"),
    ]);

    syncStatus = buildSyncStatus(activeJob, lastSucceededJob, lastFailedJob);

    if (lastSucceededJob) {
      const window = computeSyncWindow(new Date(), env.GSC_DATA_DELAY_DAYS);
      const rows = await listDailyMetricsInRange(syncTarget.propertyId, {
        startDate: window.fullRangeStart,
        endDate: window.fullRangeEnd,
      });
      overview = buildOverview(rows, window);
      trends = buildTrends(rows, window);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
        <p className="text-muted-foreground">Your connected Search Console property.</p>
      </div>

      <IntegrationsPanel
        connection={connection}
        selectedProperty={selectedProperty}
        csrfToken={csrfToken}
      />

      <Card>
        <CardHeader>
          <CardTitle>Performance</CardTitle>
          <CardDescription>
            {selectedProperty
              ? `Search Console data for ${selectedProperty.site_url}.`
              : "Select a property to see performance data."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {!syncTarget ? (
            <p className="text-sm text-muted-foreground">
              Once you select a Search Console property, you can import and view its performance
              data here.
            </p>
          ) : (
            <>
              <SyncStatusBanner initialStatus={syncStatus} csrfToken={csrfToken} />

              {overview && trends && (
                <>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <MetricCard label="Clicks" format="number" comparison={overview.clicks} />
                    <MetricCard
                      label="Impressions"
                      format="number"
                      comparison={overview.impressions}
                    />
                    <MetricCard label="Average CTR" format="percent" comparison={overview.ctr} />
                    <MetricCard
                      label="Average position"
                      format="position"
                      comparison={overview.position}
                      lowerIsBetter
                    />
                  </div>

                  <PerformanceChart
                    points={trends.points}
                    currentPeriodStart={trends.currentPeriodStart}
                  />
                </>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
