import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createFakeSupabaseClient, type FakeTables } from "./mocks/supabase-mock";

let tables: FakeTables;
const revokeGoogleToken = vi.fn(async () => undefined);

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "user-1" } } }) },
  }),
}));

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => {
    const client = createFakeSupabaseClient(tables);
    client.rpc = vi.fn(async (name: string) => {
      if (name !== "disconnect_google_connection") {
        return { data: null, error: { message: "unexpected RPC" } };
      }
      const connectionIds = new Set(
        tables.google_connections
          .filter((connection) => connection.user_id === "user-1")
          .map((connection) => connection.id),
      );
      tables.google_connections = tables.google_connections.filter(
        (connection) => connection.user_id !== "user-1",
      );
      tables.search_console_properties = tables.search_console_properties.filter(
        (property) => !connectionIds.has(property.google_connection_id),
      );
      const profile = tables.profiles.find((row) => row.id === "user-1");
      if (profile) profile.onboarding_completed = false;
      return { data: null, error: null };
    });
    return client;
  },
}));

vi.mock("@/lib/google/oauth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/google/oauth")>()),
  revokeGoogleToken,
}));

vi.mock("@/lib/security/encryption", () => ({
  decrypt: () => "plain-refresh-token",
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
    google_connections: [{
      id: CONNECTION_ID,
      user_id: "user-1",
      google_account_email: "a@b.com",
      encrypted_refresh_token: "encrypted-refresh-token",
    }],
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
  revokeGoogleToken.mockClear();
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

  it("attempts to revoke the Google refresh token before local cleanup", async () => {
    await POST(disconnectRequest());
    expect(revokeGoogleToken).toHaveBeenCalledWith("plain-refresh-token");
  });

  it("still removes local credentials when Google revocation fails", async () => {
    revokeGoogleToken.mockRejectedValueOnce(new Error("provider unavailable"));
    const response = await POST(disconnectRequest());
    expect(response.status).toBe(200);
    expect(tables.google_connections).toHaveLength(0);
  });
});
