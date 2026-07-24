import { beforeEach, describe, expect, it, vi } from "vitest";

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const rpcMock = vi.fn(async (name: string, args: Record<string, unknown>) => ({
  data: [{ query: "shoes", page: "/a", clicks: 1, impressions: 10, ctr: 0.1, position: 2, total_count: 1 }],
  error: null as unknown,
}));

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({ rpc: rpcMock }),
}));

const { getQueryReport, getPageReport } = await import("@/lib/gsc/reports-repo");

const BASE_PARAMS = {
  userId: "user-1",
  propertyId: "property-1",
  startDate: "2026-01-01",
  endDate: "2026-01-28",
  search: "",
  sort: "clicks",
  direction: "desc" as const,
  page: 1,
  pageSize: 25,
};

beforeEach(() => {
  rpcMock.mockClear();
});

/**
 * Regression coverage for a real bug: report-page-level constants that were
 * (indirectly) undefined at the call site silently dropped p_direction and
 * p_page_size from the RPC payload, which PostgREST then reported as a
 * generic "function not found" 404 instead of a helpful validation error.
 * Asserting every arg is defined here catches that class of bug at the
 * repo boundary regardless of what upstream caller introduces it.
 */
describe("getQueryReport / getPageReport RPC argument mapping", () => {
  it("sends every gsc_query_report parameter, none undefined", async () => {
    await getQueryReport(BASE_PARAMS);

    expect(rpcMock).toHaveBeenCalledTimes(1);
    const [name, args] = rpcMock.mock.calls[0];
    expect(name).toBe("gsc_query_report");
    expect(args).toEqual({
      p_user_id: "user-1",
      p_property_id: "property-1",
      p_start_date: "2026-01-01",
      p_end_date: "2026-01-28",
      p_search: "",
      p_sort: "clicks",
      p_direction: "desc",
      p_page: 1,
      p_page_size: 25,
    });
    for (const [key, value] of Object.entries(args as Record<string, unknown>)) {
      expect(value, `${key} must not be undefined`).not.toBeUndefined();
    }
  });

  it("sends every gsc_page_report parameter, none undefined", async () => {
    await getPageReport(BASE_PARAMS);

    expect(rpcMock).toHaveBeenCalledTimes(1);
    const [name, args] = rpcMock.mock.calls[0];
    expect(name).toBe("gsc_page_report");
    for (const [key, value] of Object.entries(args as Record<string, unknown>)) {
      expect(value, `${key} must not be undefined`).not.toBeUndefined();
    }
  });
});
