import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import type { Database } from "@/lib/supabase/database.types";

type DailyMetricInsert = Database["public"]["Tables"]["gsc_daily_metrics"]["Insert"];
type QueryMetricInsert = Database["public"]["Tables"]["gsc_query_metrics"]["Insert"];
type PageMetricInsert = Database["public"]["Tables"]["gsc_page_metrics"]["Insert"];
type QueryPageMetricInsert = Database["public"]["Tables"]["gsc_query_page_metrics"]["Insert"];

export type DailyMetricRow = Database["public"]["Tables"]["gsc_daily_metrics"]["Row"];

/**
 * Each upsert targets the exact unique constraint declared in its migration
 * (0011-0014), making every batch idempotent: a retried or re-run sync
 * overwrites the same rows instead of duplicating them.
 */
export async function upsertDailyMetrics(rows: DailyMetricInsert[]): Promise<void> {
  if (rows.length === 0) return;
  const supabase = createServiceRoleClient();
  const { error } = await supabase
    .from("gsc_daily_metrics")
    .upsert(rows, { onConflict: "search_console_property_id,metric_date,search_type" });
  if (error) throw new Error("Failed to upsert daily metrics.");
}

export async function upsertQueryMetrics(rows: QueryMetricInsert[]): Promise<void> {
  if (rows.length === 0) return;
  const supabase = createServiceRoleClient();
  const { error } = await supabase
    .from("gsc_query_metrics")
    .upsert(rows, { onConflict: "search_console_property_id,metric_date,query,search_type" });
  if (error) throw new Error("Failed to upsert query metrics.");
}

export async function upsertPageMetrics(rows: PageMetricInsert[]): Promise<void> {
  if (rows.length === 0) return;
  const supabase = createServiceRoleClient();
  const { error } = await supabase
    .from("gsc_page_metrics")
    .upsert(rows, { onConflict: "search_console_property_id,metric_date,page,search_type" });
  if (error) throw new Error("Failed to upsert page metrics.");
}

export async function upsertQueryPageMetrics(rows: QueryPageMetricInsert[]): Promise<void> {
  if (rows.length === 0) return;
  const supabase = createServiceRoleClient();
  const { error } = await supabase
    .from("gsc_query_page_metrics")
    .upsert(rows, {
      onConflict: "search_console_property_id,metric_date,query,page,search_type",
    });
  if (error) throw new Error("Failed to upsert query-page metrics.");
}

/** Full 56-day window in one query; callers split current/comparison via computeSyncWindow. */
export async function listDailyMetricsInRange(
  propertyId: string,
  range: { startDate: string; endDate: string },
): Promise<DailyMetricRow[]> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase
    .from("gsc_daily_metrics")
    .select("*")
    .eq("search_console_property_id", propertyId)
    .gte("metric_date", range.startDate)
    .lte("metric_date", range.endDate)
    .order("metric_date", { ascending: true });
  if (error) throw new Error("Failed to load daily metrics.");
  return data ?? [];
}
