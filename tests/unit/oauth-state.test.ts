import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabaseClient, type FakeTables } from "../integration/mocks/supabase-mock";

let tables: FakeTables;

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => createFakeSupabaseClient(tables),
}));

const { createOauthState, consumeOauthState } = await import("@/lib/google/state");

beforeEach(() => {
  tables = { oauth_states: [] };
});

describe("createOauthState", () => {
  it("issues a state bound to the given user with a future expiry", async () => {
    const state = await createOauthState("user-1");
    expect(typeof state).toBe("string");
    expect(state.length).toBeGreaterThan(20);

    const row = tables.oauth_states.find((r) => r.state === state);
    expect(row).toBeDefined();
    expect(row?.user_id).toBe("user-1");
    expect(new Date(row?.expires_at as string).getTime()).toBeGreaterThan(Date.now());
  });

  it("clears any previous states for the user before issuing a new one", async () => {
    await createOauthState("user-1");
    expect(tables.oauth_states).toHaveLength(1);

    await createOauthState("user-1");
    expect(tables.oauth_states).toHaveLength(1);
  });
});

describe("consumeOauthState", () => {
  it("returns the bound user_id for a valid, unconsumed, unexpired state", async () => {
    const state = await createOauthState("user-1");
    const result = await consumeOauthState(state);
    expect(result).toEqual({ userId: "user-1" });
  });

  it("is single-use: a second consume of the same state fails", async () => {
    const state = await createOauthState("user-1");
    const first = await consumeOauthState(state);
    const second = await consumeOauthState(state);

    expect(first).toEqual({ userId: "user-1" });
    expect(second).toBeNull();
  });

  it("rejects a state that doesn't exist", async () => {
    const result = await consumeOauthState("nonexistent-state");
    expect(result).toBeNull();
  });

  it("rejects an empty state", async () => {
    const result = await consumeOauthState("");
    expect(result).toBeNull();
  });

  it("rejects an expired state", async () => {
    const state = await createOauthState("user-1");
    const row = tables.oauth_states.find((r) => r.state === state);
    row!.expires_at = new Date(Date.now() - 1000).toISOString();

    const result = await consumeOauthState(state);
    expect(result).toBeNull();
  });
});
