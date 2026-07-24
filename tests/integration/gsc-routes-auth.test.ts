import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

let claims: { sub: string } | null = null;
let csrfOk = false;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims } }) },
  }),
}));

vi.mock("@/lib/security/csrf", () => ({
  verifyCsrfProtectedRequest: async () => csrfOk,
}));

vi.mock("@/lib/gsc/property-resolver", () => ({
  resolveSyncTarget: vi.fn(async () => null),
}));

vi.mock("@/lib/gsc/sync-service", () => ({
  runSync: vi.fn(async () => {
    throw new Error("runSync should not be called in an auth/CSRF test");
  }),
}));

const { GET: getSyncStatus } = await import("@/app/api/gsc/sync-status/route");
const { POST: postSync } = await import("@/app/api/gsc/sync/route");
const { GET: getOverview } = await import("@/app/api/gsc/overview/route");
const { GET: getTrends } = await import("@/app/api/gsc/trends/route");
const { GET: getQueries } = await import("@/app/api/gsc/queries/route");
const { GET: getPages } = await import("@/app/api/gsc/pages/route");

function getRequest(path: string) {
  return new NextRequest(`http://localhost:3000${path}`);
}

function postRequest(path: string) {
  return new NextRequest(`http://localhost:3000${path}`, { method: "POST" });
}

beforeEach(() => {
  claims = null;
  csrfOk = false;
});

describe("every /api/gsc/* route rejects unauthenticated requests", () => {
  it("GET /api/gsc/sync-status -> 401", async () => {
    expect((await getSyncStatus()).status).toBe(401);
  });

  it("POST /api/gsc/sync -> 401 (checked before CSRF)", async () => {
    const response = await postSync(postRequest("/api/gsc/sync"));
    expect(response.status).toBe(401);
  });

  it("GET /api/gsc/overview -> 401", async () => {
    expect((await getOverview()).status).toBe(401);
  });

  it("GET /api/gsc/trends -> 401", async () => {
    expect((await getTrends()).status).toBe(401);
  });

  it("GET /api/gsc/queries -> 401", async () => {
    const response = await getQueries(getRequest("/api/gsc/queries"));
    expect(response.status).toBe(401);
  });

  it("GET /api/gsc/pages -> 401", async () => {
    const response = await getPages(getRequest("/api/gsc/pages"));
    expect(response.status).toBe(401);
  });
});

describe("POST /api/gsc/sync requires CSRF protection", () => {
  it("returns 403 when the CSRF check fails, even for an authenticated user", async () => {
    claims = { sub: "user-1" };
    csrfOk = false;
    const response = await postSync(postRequest("/api/gsc/sync"));
    expect(response.status).toBe(403);
  });
});

describe("GET /api/gsc/queries and /pages validate query params", () => {
  it("rejects an out-of-range page size", async () => {
    claims = { sub: "user-1" };
    const response = await getQueries(getRequest("/api/gsc/queries?pageSize=1000"));
    expect(response.status).toBe(400);
  });

  it("rejects an invalid sort field", async () => {
    claims = { sub: "user-1" };
    const response = await getPages(getRequest("/api/gsc/pages?sort=not-a-field"));
    expect(response.status).toBe(400);
  });
});
