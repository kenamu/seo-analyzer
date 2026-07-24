import { describe, expect, it } from "vitest";
import { computeSyncWindow, enumerateDates } from "@/lib/gsc/date-window";

describe("computeSyncWindow", () => {
  it("computes the latest import date as today minus the delay", () => {
    const window = computeSyncWindow(new Date("2026-07-22T15:00:00Z"), 3);
    expect(window.latestImportDate).toBe("2026-07-19");
  });

  it("computes a 56-day full range ending at the latest import date", () => {
    const window = computeSyncWindow(new Date("2026-07-22T00:00:00Z"), 3);
    expect(window.fullRangeEnd).toBe("2026-07-19");
    expect(window.fullRangeStart).toBe("2026-05-25");
    expect(enumerateDates(window.fullRangeStart, window.fullRangeEnd)).toHaveLength(56);
  });

  it("splits the range into a 28-day current period and a 28-day comparison period", () => {
    const window = computeSyncWindow(new Date("2026-07-22T00:00:00Z"), 3);

    expect(window.currentPeriodEnd).toBe("2026-07-19");
    expect(window.currentPeriodStart).toBe("2026-06-22");
    expect(enumerateDates(window.currentPeriodStart, window.currentPeriodEnd)).toHaveLength(28);

    expect(window.comparisonPeriodEnd).toBe("2026-06-21");
    expect(window.comparisonPeriodStart).toBe("2026-05-25");
    expect(enumerateDates(window.comparisonPeriodStart, window.comparisonPeriodEnd)).toHaveLength(
      28,
    );
  });

  it("the comparison period immediately precedes the current period with no gap or overlap", () => {
    const window = computeSyncWindow(new Date("2026-07-22T00:00:00Z"), 3);
    const dayAfterComparison = new Date(`${window.comparisonPeriodEnd}T00:00:00Z`);
    dayAfterComparison.setUTCDate(dayAfterComparison.getUTCDate() + 1);
    expect(dayAfterComparison.toISOString().slice(0, 10)).toBe(window.currentPeriodStart);
  });

  it("handles a delay of 0 (today is the latest import date)", () => {
    const window = computeSyncWindow(new Date("2026-07-22T00:00:00Z"), 0);
    expect(window.latestImportDate).toBe("2026-07-22");
  });

  it("handles a month boundary correctly", () => {
    const window = computeSyncWindow(new Date("2026-03-02T00:00:00Z"), 3);
    expect(window.latestImportDate).toBe("2026-02-27");
  });

  it("handles a leap-year February boundary correctly", () => {
    // 2028 is a leap year; pick "today" far enough past Feb 29 that the
    // 56-day lookback range actually spans it.
    const window = computeSyncWindow(new Date("2028-04-01T00:00:00Z"), 3);
    expect(window.latestImportDate).toBe("2028-03-29");
    expect(enumerateDates(window.fullRangeStart, window.fullRangeEnd)).toContain("2028-02-29");
  });

  it("handles a year boundary correctly", () => {
    const window = computeSyncWindow(new Date("2027-01-02T00:00:00Z"), 3);
    expect(window.latestImportDate).toBe("2026-12-30");
  });

  it("is deterministic and doesn't depend on the system clock", () => {
    const first = computeSyncWindow(new Date("2026-07-22T00:00:00Z"), 3);
    const second = computeSyncWindow(new Date("2026-07-22T23:59:59Z"), 3);
    expect(first).toEqual(second);
  });
});

describe("enumerateDates", () => {
  it("includes both endpoints", () => {
    expect(enumerateDates("2026-01-01", "2026-01-03")).toEqual([
      "2026-01-01",
      "2026-01-02",
      "2026-01-03",
    ]);
  });

  it("returns a single date when start equals end", () => {
    expect(enumerateDates("2026-01-01", "2026-01-01")).toEqual(["2026-01-01"]);
  });
});
