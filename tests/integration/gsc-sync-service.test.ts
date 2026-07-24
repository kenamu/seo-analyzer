import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabaseClient, type FakeTables } from "./mocks/supabase-mock";

let tables: FakeTables;
let rpcResult: { job_id: string | null; outcome: string; cooldown_until: string | null };
const target = { propertyId: "property-1", siteUrl: "sc-domain:example.com", googleConnectionId: "connection-1", connectionStatus: "connected", hasRequiredScope: true };

vi.mock("@/lib/gsc/property-resolver", () => ({ resolveSyncTarget: vi.fn(async () => target) }));
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => {
    const client = createFakeSupabaseClient(tables);
    client.rpc.mockResolvedValue({ data: [rpcResult], error: null });
    return client;
  },
}));

const { queueSync } = await import("@/lib/gsc/sync-service");

beforeEach(() => {
  rpcResult = { job_id: "job-1", outcome: "queued", cooldown_until: null };
  tables = { gsc_sync_jobs: [{ id: "job-1", status: "queued", user_id: "user-1" }] };
});

describe("queueSync", () => {
  it("queues work without calling Google or importing metrics", async () => {
    const result = await queueSync("user-1");
    expect(result.outcome).toBe("queued");
    expect(result.job?.id).toBe("job-1");
    expect(tables.gsc_daily_metrics).toBeUndefined();
  });

  it("returns the existing active job", async () => {
    rpcResult.outcome = "existing";
    expect((await queueSync("user-1")).outcome).toBe("existing");
  });

  it("returns a database-backed cooldown without a job", async () => {
    rpcResult = { job_id: null, outcome: "cooldown", cooldown_until: "2026-01-01T00:05:00Z" };
    const result = await queueSync("user-1");
    expect(result).toMatchObject({ outcome: "cooldown", job: null });
  });
});
