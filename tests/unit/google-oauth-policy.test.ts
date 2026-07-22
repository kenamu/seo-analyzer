import { describe, expect, it } from "vitest";
import type { TokenPayload } from "google-auth-library";
import {
  extractVerifiedGoogleIdentity,
  hasSearchConsoleReadonlyScope,
  SEARCH_CONSOLE_READONLY_SCOPE,
} from "@/lib/google/oauth";
import {
  chooseRefreshToken,
  GoogleRefreshTokenPolicyError,
} from "@/lib/google/connection-policy";

describe("Google OAuth scope validation", () => {
  it("accepts the Search Console readonly scope in a multi-scope grant", () => {
    expect(hasSearchConsoleReadonlyScope(`openid email ${SEARCH_CONSOLE_READONLY_SCOPE}`)).toBe(true);
  });

  it("rejects partial consent without Search Console readonly access", () => {
    expect(hasSearchConsoleReadonlyScope("openid email profile")).toBe(false);
    expect(hasSearchConsoleReadonlyScope(undefined)).toBe(false);
  });
});

describe("verified Google identity", () => {
  it("returns immutable subject and verified email", () => {
    expect(
      extractVerifiedGoogleIdentity({
        sub: "google-subject-1",
        email: "owner@example.com",
        email_verified: true,
      } as TokenPayload),
    ).toEqual({ subject: "google-subject-1", email: "owner@example.com" });
  });

  it("rejects an unverified email claim", () => {
    expect(() =>
      extractVerifiedGoogleIdentity({
        sub: "google-subject-1",
        email: "owner@example.com",
        email_verified: false,
      } as TokenPayload),
    ).toThrow("verified email");
  });
});

describe("refresh-token identity policy", () => {
  it("preserves an existing refresh token only for the same Google subject", () => {
    expect(
      chooseRefreshToken(undefined, "subject-1", {
        googleSubject: "subject-1",
        encryptedRefreshToken: "encrypted-old-token",
      }),
    ).toEqual({ kind: "preserved", encryptedRefreshToken: "encrypted-old-token" });
  });

  it("rejects a different account when Google omits a refresh token", () => {
    expect(() =>
      chooseRefreshToken(undefined, "subject-2", {
        googleSubject: "subject-1",
        encryptedRefreshToken: "encrypted-old-token",
      }),
    ).toThrowError(
      expect.objectContaining<Partial<GoogleRefreshTokenPolicyError>>({
        code: "refresh_token_account_mismatch",
      }),
    );
  });

  it("uses a newly issued refresh token for a different account", () => {
    expect(
      chooseRefreshToken("new-token", "subject-2", {
        googleSubject: "subject-1",
        encryptedRefreshToken: "encrypted-old-token",
      }),
    ).toEqual({ kind: "new", refreshToken: "new-token" });
  });
});
