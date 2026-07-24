import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabaseClient, type FakeTables } from "./mocks/supabase-mock";
import { computeSyncWindow } from "@/lib/gsc/date-window";
import { env } from "@/lib/env.server";

let tables: FakeTables;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "user-1" } } }) },
  }),
}));

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => createFakeSupabaseClient(tables),
}));

vi.mock("@/lib/gsc/property-resolver", () => ({
  resolveSyncTarget: vi.fn(async () => ({
    propertyId: "property-1",
    siteUrl: "sc-domain:example.com",
    googleConnectionId: "connection-1",
    connectionStatus: "connected",
    hasRequiredScope: true,
  })),
}));

const { GET: getOverview } = await import("@/app/api/gsc/overview/route");

// Computed the same way the route computes it, so seeded rows land in the
// exact current/comparison windows the route will query.
const window = computeSyncWindow(new Date(), env.GSC_DATA_DELAY_DAYS);

function metricRow(date: string, clicks: number, impressions: number, position: number) {
  return {
    id: crypto.randomUUID(),
    user_id: "user-1",
    search_console_property_id: "property-1",
    metric_date: date,
    search_type: "web",
    clicks,
    impressions,
    ctr: impressions === 0 ? 0 : clicks / impressions,
    position,
  };
}

beforeEach(() => {
  tables = {
    gsc_daily_metrics: [
      metricRow(window.currentPeriodStart, 100, 1000, 5),
      metricRow(window.currentPeriodEnd, 50, 500, 3),
      metricRow(window.comparisonPeriodStart, 40, 800, 8),
      metricRow(window.comparisonPeriodEnd, 60, 600, 6),
    ],
  };
});

describe("GET /api/gsc/overview aggregation", () => {
  it("computes CTR as sum(clicks)/sum(impressions), never an average of per-row ctr", async () => {
    const body = await (await getOverview()).json();

    expect(body.clicks.current).toBe(150);
    expect(body.impressions.current).toBe(1500);
    expect(body.ctr.current).toBeCloseTo(0.1);
  });

  it("computes a weighted-average position, never a naive average", async () => {
    const body = await (await getOverview()).json();

    // (5*1000 + 3*500) / (1000+500) = 6500/1500
    expect(body.position.current).toBeCloseTo(6500 / 1500, 4);
  });

  it("computes percent change against the comparison period", async () => {
    const body = await (await getOverview()).json();

    expect(body.clicks.previous).toBe(100);
    expect(body.clicks.absoluteChange).toBe(50);
    expect(body.clicks.percentChange).toBeCloseTo(50);
  });

  it("returns absoluteChange but a null percentChange when the comparison period is zero", async () => {
    tables.gsc_daily_metrics = [metricRow(window.currentPeriodStart, 10, 100, 2)];
    const body = await (await getOverview()).json();

    expect(body.clicks.previous).toBe(0);
    expect(body.clicks.percentChange).toBeNull();
    expect(body.clicks.absoluteChange).toBe(10);
  });
});
