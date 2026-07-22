import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { createFakeSupabaseClient, type FakeTables } from "./mocks/supabase-mock";

let tables: FakeTables;

// Mimics the select_search_console_property() Postgres function (see
// supabase/migrations/0006_functions.sql): clear any other selected property
// for the user, then select the target -- raising if it isn't owned by them.
// This lets the test verify the "only one selected property" invariant the
// route depends on, without a live database.
const rpcMock = vi.fn(async (_name: string, rawArgs: Record<string, unknown>) => {
  const args = rawArgs as { p_user_id: string; p_property_id: string };
  const owned = tables.search_console_properties.find(
    (p) => p.id === args.p_property_id && p.user_id === args.p_user_id,
  );
  if (!owned) {
    return { data: null, error: { message: "property not found or not owned by user" } };
  }
  for (const property of tables.search_console_properties) {
    if (property.user_id === args.p_user_id) property.is_selected = false;
  }
  owned.is_selected = true;
  const profile = tables.profiles.find((row) => row.id === args.p_user_id);
  if (profile) profile.onboarding_completed = true;
  return { data: null, error: null };
});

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

const PROPERTY_A = "11111111-1111-4111-8111-111111111111";
const PROPERTY_B = "22222222-2222-4222-8222-222222222222";

beforeEach(() => {
  tables = {
    profiles: [{ id: "user-1", onboarding_completed: false }],
    search_console_properties: [
      { id: PROPERTY_A, user_id: "user-1", site_url: "sc-domain:a.com", is_selected: true },
      { id: PROPERTY_B, user_id: "user-1", site_url: "sc-domain:b.com", is_selected: false },
    ],
  };
  rpcMock.mockClear();
});

describe("POST /api/google/properties (selection clears previous)", () => {
  it("has exactly one property selected initially", () => {
    const selected = tables.search_console_properties.filter((p) => p.is_selected);
    expect(selected).toHaveLength(1);
    expect(selected[0].id).toBe(PROPERTY_A);
  });

  it("selecting a new property deselects the previously selected one", async () => {
    const response = await POST(postRequest(PROPERTY_B));
    expect(response.status).toBe(200);

    const selected = tables.search_console_properties.filter((p) => p.is_selected);
    expect(selected).toHaveLength(1);
    expect(selected[0].id).toBe(PROPERTY_B);
    expect(tables.profiles[0].onboarding_completed).toBe(true);
  });

  it("never leaves two properties selected across repeated selection calls", async () => {
    await POST(postRequest(PROPERTY_B));
    await POST(postRequest(PROPERTY_A));
    await POST(postRequest(PROPERTY_B));

    const selected = tables.search_console_properties.filter((p) => p.is_selected);
    expect(selected).toHaveLength(1);
  });
});
