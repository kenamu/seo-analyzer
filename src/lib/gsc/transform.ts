import type { SearchAnalyticsRow } from "@/lib/gsc/schemas";

export type MetricContext = {
  userId: string;
  propertyId: string;
  searchType: string;
};

type BaseMetricRow = {
  user_id: string;
  search_console_property_id: string;
  metric_date: string;
  search_type: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};

function baseRow(row: SearchAnalyticsRow, context: MetricContext): BaseMetricRow {
  return {
    user_id: context.userId,
    search_console_property_id: context.propertyId,
    metric_date: row.keys[0],
    search_type: context.searchType,
    clicks: row.clicks,
    impressions: row.impressions,
    ctr: row.ctr,
    position: row.position,
  };
}

/** dimensions: [date] */
export function transformDailyRow(row: SearchAnalyticsRow, context: MetricContext): BaseMetricRow {
  return baseRow(row, context);
}

/** dimensions: [date, query] */
export function transformQueryRow(
  row: SearchAnalyticsRow,
  context: MetricContext,
): BaseMetricRow & { query: string } {
  return { ...baseRow(row, context), query: row.keys[1] };
}

/** dimensions: [date, page] */
export function transformPageRow(
  row: SearchAnalyticsRow,
  context: MetricContext,
): BaseMetricRow & { page: string } {
  return { ...baseRow(row, context), page: row.keys[1] };
}

/** dimensions: [date, query, page] */
export function transformQueryPageRow(
  row: SearchAnalyticsRow,
  context: MetricContext,
): BaseMetricRow & { query: string; page: string } {
  return { ...baseRow(row, context), query: row.keys[1], page: row.keys[2] };
}
