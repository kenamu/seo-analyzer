import { describe, expect, it } from "vitest";
import { envSchema } from "@/lib/env.server";

function validEnv(overrides: Record<string, string | undefined> = {}) {
  return {
    NEXT_PUBLIC_SUPABASE_URL: "https://test-project.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-key",
    NEXT_PUBLIC_APP_URL: "http://localhost:3000",
    GOOGLE_OAUTH_CLIENT_ID: "client-id",
    GOOGLE_OAUTH_CLIENT_SECRET: "client-secret",
    GOOGLE_OAUTH_REDIRECT_URI: "http://localhost:3000/api/google/callback",
    GOOGLE_TOKEN_ENCRYPTION_KEY: Buffer.alloc(32, 1).toString("base64"),
    GSC_WORKER_SECRET: "test-worker-secret-with-at-least-32-characters",
    ...overrides,
  };
}

describe("envSchema", () => {
  it("accepts a fully valid environment", () => {
    expect(envSchema.safeParse(validEnv()).success).toBe(true);
  });

  it("rejects a missing required variable", () => {
    const { SUPABASE_SERVICE_ROLE_KEY, ...rest } = validEnv();
    void SUPABASE_SERVICE_ROLE_KEY;
    const result = envSchema.safeParse(rest);
    expect(result.success).toBe(false);
  });

  it("rejects a non-URL NEXT_PUBLIC_SUPABASE_URL", () => {
    const result = envSchema.safeParse(validEnv({ NEXT_PUBLIC_SUPABASE_URL: "not-a-url" }));
    expect(result.success).toBe(false);
  });

  it("rejects a non-URL GOOGLE_OAUTH_REDIRECT_URI", () => {
    const result = envSchema.safeParse(validEnv({ GOOGLE_OAUTH_REDIRECT_URI: "not-a-url" }));
    expect(result.success).toBe(false);
  });

  it("rejects an encryption key that isn't 32 bytes when decoded", () => {
    const result = envSchema.safeParse(
      validEnv({ GOOGLE_TOKEN_ENCRYPTION_KEY: Buffer.alloc(16, 1).toString("base64") }),
    );
    expect(result.success).toBe(false);
  });

  it("rejects an encryption key that isn't valid base64-decodable to 32 bytes", () => {
    const result = envSchema.safeParse(validEnv({ GOOGLE_TOKEN_ENCRYPTION_KEY: "short" }));
    expect(result.success).toBe(false);
  });

  it("rejects an empty string for a required non-URL field", () => {
    const result = envSchema.safeParse(validEnv({ GOOGLE_OAUTH_CLIENT_ID: "" }));
    expect(result.success).toBe(false);
  });

  it("rejects a missing worker secret", () => {
    const { GSC_WORKER_SECRET, ...rest } = validEnv();
    void GSC_WORKER_SECRET;
    expect(envSchema.safeParse(rest).success).toBe(false);
  });

  it.each([
    ["GSC_SYNC_LEASE_SECONDS", "89"],
    ["GSC_SYNC_LEASE_SECONDS", "3601"],
    ["GSC_SYNC_HEARTBEAT_SECONDS", "4"],
    ["GSC_SYNC_HEARTBEAT_SECONDS", "31"],
    ["GSC_SYNC_MAX_RUN_SECONDS", "4"],
    ["GSC_SYNC_MAX_RUN_SECONDS", "51"],
    ["GSC_SYNC_MAX_ATTEMPTS", "0"],
    ["GSC_SYNC_MAX_ATTEMPTS", "21"],
  ])("rejects out-of-range %s=%s", (name, value) => {
    expect(envSchema.safeParse(validEnv({ [name]: value })).success).toBe(false);
  });

  it("rejects malformed numeric settings", () => {
    expect(envSchema.safeParse(validEnv({ GSC_SYNC_LEASE_SECONDS: "not-a-number" })).success).toBe(false);
  });

  it("rejects a heartbeat that is too close to the lease duration", () => {
    expect(envSchema.safeParse(validEnv({
      GSC_SYNC_LEASE_SECONDS: "90",
      GSC_SYNC_HEARTBEAT_SECONDS: "31",
    })).success).toBe(false);
  });

  it("rejects a run duration without a 30-second lease margin", () => {
    expect(envSchema.safeParse(validEnv({
      GSC_SYNC_LEASE_SECONDS: "90",
      GSC_SYNC_MAX_RUN_SECONDS: "61",
    })).success).toBe(false);
  });

  it("rejects retry base values above the retry cap", () => {
    expect(envSchema.safeParse(validEnv({
      GSC_SYNC_RETRY_BASE_SECONDS: "60",
      GSC_SYNC_RETRY_MAX_SECONDS: "30",
    })).success).toBe(false);
  });

  it("accepts the documented runtime defaults", () => {
    expect(envSchema.safeParse(validEnv({
      GSC_SYNC_LEASE_SECONDS: "120",
      GSC_SYNC_HEARTBEAT_SECONDS: "30",
      GSC_SYNC_MAX_RUN_SECONDS: "45",
    })).success).toBe(true);
  });
});
