import { describe, expect, it } from "vitest";
import { isTransientGoogleError, parseRetryAfter } from "@/lib/gsc/worker-service";

describe("worker Google retry policy", () => {
  it.each([429, 500, 502, 503])("retries HTTP %s", (status) => {
    expect(isTransientGoogleError({ response: { status } })).toBe(true);
  });
  it.each([401, 403, 404])("does not retry permanent HTTP %s", (status) => {
    expect(isTransientGoogleError({ response: { status } })).toBe(false);
  });
  it("retries temporary network failures", () => {
    expect(isTransientGoogleError({ code: "ETIMEDOUT" })).toBe(true);
    expect(isTransientGoogleError({ code: "EAI_AGAIN" })).toBe(true);
    expect(isTransientGoogleError({ code: "ERR_CANCELED" })).toBe(true);
  });
  it("honors numeric and HTTP-date Retry-After values", () => {
    expect(parseRetryAfter({ response: { headers: { get: () => "120" } } })).toBe(120);
    const now = Date.parse("2026-01-01T00:00:00Z");
    expect(parseRetryAfter({ response: { headers: { get: () => "Thu, 01 Jan 2026 00:01:00 GMT" } } }, now)).toBe(60);
  });
  it("ignores negative and malformed Retry-After values", () => {
    expect(parseRetryAfter({ response: { headers: { get: () => "-1" } } })).toBeUndefined();
    expect(parseRetryAfter({ response: { headers: { get: () => "later" } } })).toBeUndefined();
  });
});
