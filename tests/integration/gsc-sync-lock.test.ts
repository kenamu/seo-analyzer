import { beforeEach, describe, expect, it, vi } from "vitest";

type JobRow = {
  id: string;
  search_console_property_id: string;
  status: string;
  created_at: string;
};

let jobs: JobRow[];

// Simulates the partial unique index gsc_sync_jobs_one_active_per_property
// (migration 0010: unique on search_console_property_id where status in
// ('queued','running')) so this test exercises the exact "insert; on
// unique-violation, fetch and return the existing active job" race-handling
// path in sync-lock.ts, without a real Postgres instance.
vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: (table: string) => {
      if (table !== "gsc_sync_jobs") throw new Error(`unexpected table: ${table}`);
      return {
        insert: (row: Record<string, unknown>) => ({
          select: () => ({
            single: async () => {
              const propertyId = row.search_console_property_id as string;
              const activeExists = jobs.some(
                (job) =>
                  job.search_console_property_id === propertyId &&
                  (job.status === "queued" || job.status === "running"),
              );
              if (activeExists) {
                return {
                  data: null,
                  error: { code: "23505", message: "duplicate key value violates unique constraint" },
                };
              }
              const inserted: JobRow = {
                id: crypto.randomUUID(),
                search_console_property_id: propertyId,
                status: "queued",
                created_at: new Date().toISOString(),
              };
              jobs.push(inserted);
              return { data: { id: inserted.id }, error: null };
            },
          }),
        }),
        select: () => ({
          eq: (_col: string, propertyId: string) => ({
            in: (_statusCol: string, statuses: string[]) => ({
              order: () => ({
                limit: () => ({
                  maybeSingle: async () => {
                    const match = jobs
                      .filter(
                        (job) =>
                          job.search_console_property_id === propertyId &&
                          statuses.includes(job.status),
                      )
                      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))[0];
                    return { data: match ?? null, error: null };
                  },
                }),
              }),
            }),
          }),
        }),
      };
    },
  }),
}));

const { startOrReturnActiveJob } = await import("@/lib/gsc/sync-lock");

const BASE_PARAMS = {
  userId: "user-1",
  propertyId: "property-1",
  googleConnectionId: "connection-1",
  syncType: "manual" as const,
  requestedStartDate: "2026-01-01",
  requestedEndDate: "2026-02-25",
};

beforeEach(() => {
  jobs = [];
});

describe("startOrReturnActiveJob", () => {
  it("starts a new job when no active job exists for the property", async () => {
    const result = await startOrReturnActiveJob(BASE_PARAMS);
    expect(result.outcome).toBe("started");
    expect(jobs).toHaveLength(1);
  });

  it("returns the existing active job instead of starting a second one (race-safe)", async () => {
    const first = await startOrReturnActiveJob(BASE_PARAMS);
    const second = await startOrReturnActiveJob({
      ...BASE_PARAMS,
      requestedStartDate: "2026-01-02",
    });

    expect(first.outcome).toBe("started");
    expect(second.outcome).toBe("already_active");
    if (first.outcome === "started" && second.outcome === "already_active") {
      expect(second.jobId).toBe(first.jobId);
    }
    // Never a second row for the same property while one is queued/running.
    expect(jobs).toHaveLength(1);
  });

  it("does not block a new job once the previous one has reached a terminal status", async () => {
    const first = await startOrReturnActiveJob(BASE_PARAMS);
    expect(first.outcome).toBe("started");
    jobs[0].status = "succeeded";

    const second = await startOrReturnActiveJob(BASE_PARAMS);
    expect(second.outcome).toBe("started");
    expect(jobs).toHaveLength(2);
  });

  it("does not conflate active jobs across different properties", async () => {
    const propertyA = await startOrReturnActiveJob(BASE_PARAMS);
    const propertyB = await startOrReturnActiveJob({ ...BASE_PARAMS, propertyId: "property-2" });

    expect(propertyA.outcome).toBe("started");
    expect(propertyB.outcome).toBe("started");
    expect(jobs).toHaveLength(2);
  });
});
