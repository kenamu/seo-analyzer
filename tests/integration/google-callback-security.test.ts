import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { SEARCH_CONSOLE_READONLY_SCOPE } from "@/lib/google/oauth";

const mocks = vi.hoisted(() => ({
  exchangeCodeForTokens: vi.fn(),
  getVerifiedGoogleIdentityFromIdToken: vi.fn(),
  consumeOauthState: vi.fn(),
  maybeSingle: vi.fn(),
  rpc: vi.fn(),
  sitesList: vi.fn(),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "user-1" } } }) },
  }),
}));

vi.mock("@/lib/supabase/service-role", () => ({
  createServiceRoleClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: mocks.maybeSingle }),
      }),
    }),
    rpc: mocks.rpc,
  }),
}));

vi.mock("@/lib/google/state", () => ({ consumeOauthState: mocks.consumeOauthState }));

vi.mock("@/lib/google/oauth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/google/oauth")>()),
  exchangeCodeForTokens: mocks.exchangeCodeForTokens,
  getVerifiedGoogleIdentityFromIdToken: mocks.getVerifiedGoogleIdentityFromIdToken,
}));

vi.mock("@/lib/google/client", () => ({
  createSearchConsoleClient: () => ({ sites: { list: mocks.sitesList } }),
}));

vi.mock("@/lib/security/encryption", () => ({
  encrypt: (value: string) => `encrypted:${value}`,
}));

vi.mock("@/lib/security/logger", () => ({ logServerError: vi.fn() }));

const { GET } = await import("@/app/api/google/callback/route");

function callbackRequest(state = "valid-state") {
  return new NextRequest(
    `http://localhost:3000/api/google/callback?code=authorization-code&state=${state}`,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.consumeOauthState.mockResolvedValue({ userId: "user-1" });
  mocks.exchangeCodeForTokens.mockResolvedValue({
    access_token: "new-access-token",
    refresh_token: "new-refresh-token",
    id_token: "signed-id-token",
    scope: `openid email ${SEARCH_CONSOLE_READONLY_SCOPE}`,
    expiry_date: Date.now() + 3_600_000,
  });
  mocks.getVerifiedGoogleIdentityFromIdToken.mockResolvedValue({
    subject: "subject-1",
    email: "owner@example.com",
  });
  mocks.maybeSingle.mockResolvedValue({ data: null, error: null });
  mocks.sitesList.mockResolvedValue({ data: { siteEntry: [] } });
  mocks.rpc.mockResolvedValue({ data: "connection-1", error: null });
});

describe("Google OAuth callback security policy", () => {
  it("rejects partial consent and does not read or replace an existing connection", async () => {
    mocks.exchangeCodeForTokens.mockResolvedValue({
      access_token: "partial-access-token",
      refresh_token: "partial-refresh-token",
      id_token: "signed-id-token",
      scope: "openid email profile",
    });

    const response = await GET(callbackRequest());
    expect(response.headers.get("location")).toContain("error=missing_search_console_scope");
    expect(mocks.maybeSingle).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("rejects a refresh-token/account mismatch without replacing the connection", async () => {
    mocks.exchangeCodeForTokens.mockResolvedValue({
      access_token: "new-access-token",
      id_token: "signed-id-token",
      scope: SEARCH_CONSOLE_READONLY_SCOPE,
    });
    mocks.getVerifiedGoogleIdentityFromIdToken.mockResolvedValue({
      subject: "new-subject",
      email: "new@example.com",
    });
    mocks.maybeSingle.mockResolvedValue({
      data: {
        id: "connection-1",
        google_subject: "old-subject",
        encrypted_refresh_token: "encrypted-old-token",
      },
      error: null,
    });

    const response = await GET(callbackRequest());
    expect(response.headers.get("location")).toContain("error=refresh_token_account_mismatch");
    expect(mocks.sitesList).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });

  it("rejects callback state replay before a second code exchange", async () => {
    mocks.consumeOauthState
      .mockResolvedValueOnce({ userId: "user-1" })
      .mockResolvedValueOnce(null);

    const first = await GET(callbackRequest("single-use-state"));
    const replay = await GET(callbackRequest("single-use-state"));

    expect(first.headers.get("location")).toContain("/onboarding/select-property");
    expect(replay.headers.get("location")).toContain("error=state_invalid");
    expect(mocks.exchangeCodeForTokens).toHaveBeenCalledTimes(1);
  });
});
