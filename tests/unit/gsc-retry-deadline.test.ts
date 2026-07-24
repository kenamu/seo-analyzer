import { describe, expect, it, vi } from "vitest";
import {
  fetchWithRetryDeadline,
  RetryBudgetExhaustedError,
  RetryLaterError,
  type RetryDeadlineOptions,
} from "@/lib/gsc/retry-deadline";

const transient = { response: { status: 503 } };

function harness(overrides: Partial<RetryDeadlineOptions> = {}) {
  let now = 0;
  const sleep = vi.fn(async (milliseconds: number) => {
    now += milliseconds;
  });
  const renewLease = vi.fn(async () => undefined);
  const options: RetryDeadlineOptions = {
    deadlineMs: 10_000,
    leaseDurationMs: 20_000,
    leaseSafetyMs: 1_000,
    shutdownMarginMs: 1_000,
    maxRequestTimeoutMs: 10_000,
    minRequestTimeoutMs: 1_000,
    maxAttempts: 3,
    renewLease,
    isTransient: (error) => error === transient,
    parseRetryAfter: () => undefined,
    monotonicNow: () => now,
    wallNow: () => 1_000_000 + now,
    sleep,
    random: () => 0,
    ...overrides,
  };
  return {
    options,
    sleep,
    renewLease,
    advance: (milliseconds: number) => {
      now += milliseconds;
    },
  };
}

describe("Google retry deadlines", () => {
  it("does not start a second attempt when backoff leaves no useful request budget", async () => {
    const clock = harness({ deadlineMs: 5_000 });
    const request = vi.fn(async () => {
      clock.advance(2_500);
      throw transient;
    });

    await expect(fetchWithRetryDeadline(request, clock.options))
      .rejects.toBeInstanceOf(RetryBudgetExhaustedError);
    expect(request).toHaveBeenCalledOnce();
    expect(clock.sleep).not.toHaveBeenCalled();
  });

  it("recomputes a smaller timeout for the second attempt", async () => {
    const clock = harness();
    const timeouts: number[] = [];
    const request = vi.fn(async (timeoutMs: number) => {
      timeouts.push(timeoutMs);
      if (timeouts.length === 1) {
        clock.advance(2_000);
        throw transient;
      }
      return "ok";
    });

    await expect(fetchWithRetryDeadline(request, clock.options)).resolves.toBe("ok");
    expect(timeouts).toEqual([9_000, 6_000]);
    expect(clock.renewLease).toHaveBeenCalledTimes(2);
  });

  it("does not sleep when Retry-After cannot fit in the invocation", async () => {
    const retryAfterError = { response: { status: 429 } };
    const clock = harness({
      isTransient: (error) => error === retryAfterError,
      parseRetryAfter: () => 30,
    });
    const request = vi.fn(async () => {
      throw retryAfterError;
    });

    await expect(fetchWithRetryDeadline(request, clock.options))
      .rejects.toMatchObject({ retryAfterSeconds: 30 } satisfies Partial<RetryLaterError>);
    expect(request).toHaveBeenCalledOnce();
    expect(clock.sleep).not.toHaveBeenCalled();
  });

  it("stops before the execution deadline across repeated retries", async () => {
    const clock = harness({ deadlineMs: 7_000, maxAttempts: 5 });
    const request = vi.fn(async () => {
      clock.advance(500);
      throw transient;
    });

    await expect(fetchWithRetryDeadline(request, clock.options))
      .rejects.toBeInstanceOf(RetryBudgetExhaustedError);
    expect(request).toHaveBeenCalledTimes(3);
    expect(clock.sleep).toHaveBeenCalledTimes(2);
  });

  it("checks the authoritative lease before every attempt", async () => {
    const clock = harness();
    clock.renewLease
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("Worker lease was lost."));
    const request = vi.fn(async () => {
      throw transient;
    });

    await expect(fetchWithRetryDeadline(request, clock.options))
      .rejects.toThrow("Worker lease was lost.");
    expect(request).toHaveBeenCalledOnce();
    expect(clock.renewLease).toHaveBeenCalledTimes(2);
  });
});
