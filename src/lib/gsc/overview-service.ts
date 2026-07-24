import type { SyncWindow } from "@/lib/gsc/date-window";
import { enumerateDates } from "@/lib/gsc/date-window";
import { aggregateCtr, percentChange, weightedPosition } from "@/lib/gsc/calculations";
import type { DailyMetricRow } from "@/lib/gsc/metrics-repo";
import type { OverviewDTO, TrendPointDTO, TrendsDTO } from "@/types/gsc";

function sumField(rows: DailyMetricRow[], field: "clicks" | "impressions"): number {
  return rows.reduce((total, row) => total + row[field], 0);
}

/**
 * Shared by GET /api/gsc/overview and the dashboard Server Component so the
 * aggregation math (never averaging stored ctr/position) is defined exactly
 * once for both call sites.
 */
export function buildOverview(rows: DailyMetricRow[], window: SyncWindow): OverviewDTO {
  const currentRows = rows.filter(
    (row) => row.metric_date >= window.currentPeriodStart && row.metric_date <= window.currentPeriodEnd,
  );
  const comparisonRows = rows.filter(
    (row) =>
      row.metric_date >= window.comparisonPeriodStart && row.metric_date <= window.comparisonPeriodEnd,
  );

  const currentClicks = sumField(currentRows, "clicks");
  const currentImpressions = sumField(currentRows, "impressions");
  const comparisonClicks = sumField(comparisonRows, "clicks");
  const comparisonImpressions = sumField(comparisonRows, "impressions");
  const currentCtr = aggregateCtr(currentClicks, currentImpressions);
  const comparisonCtr = aggregateCtr(comparisonClicks, comparisonImpressions);
  const currentPosition = weightedPosition(currentRows);
  const comparisonPosition = weightedPosition(comparisonRows);

  return {
    clicks: {
      current: currentClicks,
      previous: comparisonClicks,
      ...percentChange(currentClicks, comparisonClicks),
    },
    impressions: {
      current: currentImpressions,
      previous: comparisonImpressions,
      ...percentChange(currentImpressions, comparisonImpressions),
    },
    ctr: {
      current: currentCtr,
      previous: comparisonCtr,
      ...percentChange(currentCtr, comparisonCtr),
    },
    position: {
      current: currentPosition,
      previous: comparisonPosition,
      ...percentChange(currentPosition, comparisonPosition),
    },
    currentPeriod: { start: window.currentPeriodStart, end: window.currentPeriodEnd },
    comparisonPeriod: { start: window.comparisonPeriodStart, end: window.comparisonPeriodEnd },
  };
}

/** GSC omits zero-activity days entirely -- fills every date in the window explicitly. */
export function buildTrends(rows: DailyMetricRow[], window: SyncWindow): TrendsDTO {
  const byDate = new Map(rows.map((row) => [row.metric_date, row]));
  const points: TrendPointDTO[] = enumerateDates(window.fullRangeStart, window.fullRangeEnd).map(
    (date) => {
      const row = byDate.get(date);
      return {
        date,
        clicks: row?.clicks ?? 0,
        impressions: row?.impressions ?? 0,
        ctr: row?.ctr ?? 0,
        position: row?.position ?? 0,
      };
    },
  );

  return {
    points,
    currentPeriodStart: window.currentPeriodStart,
    currentPeriodEnd: window.currentPeriodEnd,
    comparisonPeriodStart: window.comparisonPeriodStart,
    comparisonPeriodEnd: window.comparisonPeriodEnd,
  };
}
