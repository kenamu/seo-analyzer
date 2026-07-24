import "server-only";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { logServerError } from "@/lib/security/logger";
import type { PageRowDTO, QueryRowDTO, ReportDTO } from "@/types/gsc";

export type ReportParams = {
  userId: string;
  propertyId: string;
  startDate: string;
  endDate: string;
  search: string;
  sort: string;
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
};

type QueryReportRow = {
  query: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  total_count: number;
};

type PageReportRow = {
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
  total_count: number;
};

function rpcArgs(params: ReportParams) {
  return {
    p_user_id: params.userId,
    p_property_id: params.propertyId,
    p_start_date: params.startDate,
    p_end_date: params.endDate,
    p_search: params.search,
    p_sort: params.sort,
    p_direction: params.direction,
    p_page: params.page,
    p_page_size: params.pageSize,
  };
}

export async function getQueryReport(params: ReportParams): Promise<ReportDTO<QueryRowDTO>> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc("gsc_query_report", rpcArgs(params));
  if (error) {
    logServerError("gsc_query_report_rpc_failed", error, { userId: params.userId });
    throw new Error("Failed to load the query report.");
  }

  const rows = (data ?? []) as QueryReportRow[];
  return {
    rows: rows.map((row) => ({
      query: row.query,
      clicks: row.clicks,
      impressions: row.impressions,
      ctr: row.ctr,
      position: row.position,
    })),
    page: params.page,
    pageSize: params.pageSize,
    totalCount: rows[0]?.total_count ?? 0,
  };
}

export async function getPageReport(params: ReportParams): Promise<ReportDTO<PageRowDTO>> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc("gsc_page_report", rpcArgs(params));
  if (error) {
    logServerError("gsc_page_report_rpc_failed", error, { userId: params.userId });
    throw new Error("Failed to load the page report.");
  }

  const rows = (data ?? []) as PageReportRow[];
  return {
    rows: rows.map((row) => ({
      page: row.page,
      clicks: row.clicks,
      impressions: row.impressions,
      ctr: row.ctr,
      position: row.position,
    })),
    page: params.page,
    pageSize: params.pageSize,
    totalCount: rows[0]?.total_count ?? 0,
  };
}
