import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createFakeSupabaseClient, type FakeTables } from "./mocks/supabase-mock";

let tables: FakeTables;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "user-1" } } }) },
  }),
}));

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => createFakeSupabaseClient(tables),
}));

vi.mock("@/lib/security/csrf", () => ({
  verifyCsrfProtectedRequest: async () => true,
}));

const { POST } = await import("@/app/api/google/disconnect/route");

function disconnectRequest() {
  return new NextRequest("http://localhost:3000/api/google/disconnect", { method: "POST" });
}

const CONNECTION_ID = "conn-1";

beforeEach(() => {
  tables = {
    profiles: [{ id: "user-1", onboarding_completed: true }],
    google_connections: [{ id: CONNECTION_ID, user_id: "user-1", google_account_email: "a@b.com" }],
    // Simulates the on delete cascade FK from search_console_properties to
    // google_connections: this fake doesn't enforce real FK cascades, so the
    // route's own delete-by-user_id call must remove these directly. The
    // real cascade behavior is enforced by Postgres (see
    // supabase/migrations/0003_search_console_properties.sql) and was
    // verified against the live project during development.
    search_console_properties: [
      { id: "prop-1", user_id: "user-1", google_connection_id: CONNECTION_ID },
      { id: "prop-2", user_id: "user-1", google_connection_id: CONNECTION_ID },
    ],
  };
});

describe("POST /api/google/disconnect", () => {
  it("removes the user's google_connections row", async () => {
    const response = await POST(disconnectRequest());
    expect(response.status).toBe(200);
    expect(tables.google_connections.find((c) => c.user_id === "user-1")).toBeUndefined();
  });

  it("resets onboarding_completed to false", async () => {
    await POST(disconnectRequest());
    const profile = tables.profiles.find((p) => p.id === "user-1");
    expect(profile?.onboarding_completed).toBe(false);
  });

  it("does not delete the user's profile row (account itself)", async () => {
    await POST(disconnectRequest());
    expect(tables.profiles.find((p) => p.id === "user-1")).toBeDefined();
  });
});
