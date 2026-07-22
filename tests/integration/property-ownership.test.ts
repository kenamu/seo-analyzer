import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createFakeSupabaseClient, type FakeTables } from "./mocks/supabase-mock";

let tables: FakeTables;
const rpcMock = vi.fn();

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "user-1" } } }) },
  }),
}));

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => {
    const client = createFakeSupabaseClient(tables);
    client.rpc = rpcMock;
    return client;
  },
}));

vi.mock("@/lib/security/csrf", () => ({
  verifyCsrfProtectedRequest: async () => true,
}));

const { POST } = await import("@/app/api/google/properties/route");

function postRequest(propertyId: string) {
  return new NextRequest("http://localhost:3000/api/google/properties", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ propertyId }),
  });
}

beforeEach(() => {
  tables = { profiles: [{ id: "user-1", onboarding_completed: false }] };
  rpcMock.mockReset();
});

describe("POST /api/google/properties (ownership)", () => {
  it("returns 404 when the RPC reports the property isn't owned by this user", async () => {
    rpcMock.mockResolvedValueOnce({
      error: { message: "property not found or not owned by user" },
    });

    const response = await POST(postRequest("11111111-1111-4111-8111-111111111111"));
    expect(response.status).toBe(404);

    const body = await response.json();
    expect(body.error).toBe("property_not_found");
  });

  it("succeeds and completes onboarding when the RPC confirms ownership", async () => {
    rpcMock.mockResolvedValueOnce({ error: null });

    const response = await POST(postRequest("22222222-2222-4222-8222-222222222222"));
    expect(response.status).toBe(200);

    expect(rpcMock).toHaveBeenCalledWith("select_search_console_property", {
      p_user_id: "user-1",
      p_property_id: "22222222-2222-4222-8222-222222222222",
    });

    const profile = tables.profiles.find((p) => p.id === "user-1");
    expect(profile?.onboarding_completed).toBe(true);
  });

  it("rejects a non-UUID propertyId before ever calling the RPC", async () => {
    const response = await POST(postRequest("not-a-uuid"));
    expect(response.status).toBe(400);
    expect(rpcMock).not.toHaveBeenCalled();
  });
});
