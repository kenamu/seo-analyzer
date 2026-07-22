import { describe, expect, it } from "vitest";
import { getSafeNext } from "@/lib/security/redirect";

describe("getSafeNext", () => {
  it("returns the fallback when next is null or undefined", () => {
    expect(getSafeNext(null)).toBe("/dashboard");
    expect(getSafeNext(undefined)).toBe("/dashboard");
  });

  it("returns the fallback when next is empty", () => {
    expect(getSafeNext("")).toBe("/dashboard");
  });

  it("allows a same-app relative path", () => {
    expect(getSafeNext("/onboarding/select-property")).toBe("/onboarding/select-property");
  });

  it("preserves query strings on the relative path", () => {
    expect(getSafeNext("/dashboard?tab=settings")).toBe("/dashboard?tab=settings");
  });

  it("rejects a protocol-relative URL (//evil.com)", () => {
    expect(getSafeNext("//evil.com")).toBe("/dashboard");
  });

  it("rejects an absolute URL to another host", () => {
    expect(getSafeNext("https://evil.com/phish")).toBe("/dashboard");
  });

  it("rejects a path missing the leading slash", () => {
    expect(getSafeNext("dashboard")).toBe("/dashboard");
  });

  it("rejects a path containing a backslash", () => {
    expect(getSafeNext("/\\evil.com")).toBe("/dashboard");
  });

  it("respects a custom fallback", () => {
    expect(getSafeNext("https://evil.com", "/login")).toBe("/login");
  });
});
