import { describe, expect, it } from "vitest";
import { aggregateCtr, percentChange, weightedPosition } from "@/lib/gsc/calculations";

describe("aggregateCtr", () => {
  it("computes total clicks divided by total impressions", () => {
    expect(aggregateCtr(50, 1000)).toBeCloseTo(0.05);
  });

  it("returns 0 when impressions is 0, not NaN/Infinity", () => {
    expect(aggregateCtr(0, 0)).toBe(0);
    expect(aggregateCtr(5, 0)).toBe(0);
  });

  it("never averages per-row CTR values -- only sums feed this function", () => {
    // Two rows with wildly different CTRs; the correct aggregate is
    // total-clicks/total-impressions, not the mean of the two row CTRs (0.5).
    // clicks=1,impressions=100 (ctr .01) and clicks=99,impressions=100 (ctr .99)
    expect(aggregateCtr(1 + 99, 100 + 100)).toBeCloseTo(0.5);
  });
});

describe("weightedPosition", () => {
  it("computes sum(position*impressions)/sum(impressions)", () => {
    const rows = [
      { position: 1, impressions: 100 },
      { position: 10, impressions: 900 },
    ];
    // (1*100 + 10*900) / 1000 = 9100/1000 = 9.1
    expect(weightedPosition(rows)).toBeCloseTo(9.1);
  });

  it("returns 0 for an empty set", () => {
    expect(weightedPosition([])).toBe(0);
  });

  it("returns 0 when total impressions is 0", () => {
    expect(weightedPosition([{ position: 5, impressions: 0 }])).toBe(0);
  });

  it("is not the same as a naive average of per-row positions", () => {
    const rows = [
      { position: 1, impressions: 1000 },
      { position: 100, impressions: 1 },
    ];
    const naiveAverage = (1 + 100) / 2;
    expect(weightedPosition(rows)).not.toBeCloseTo(naiveAverage);
    expect(weightedPosition(rows)).toBeLessThan(2);
  });
});

describe("percentChange", () => {
  it("computes standard percentage change", () => {
    const result = percentChange(150, 100);
    expect(result.percentChange).toBeCloseTo(50);
    expect(result.absoluteChange).toBe(50);
  });

  it("computes a negative percentage change", () => {
    const result = percentChange(50, 100);
    expect(result.percentChange).toBeCloseTo(-50);
    expect(result.absoluteChange).toBe(-50);
  });

  it("returns null percentChange when previous is 0, but keeps absoluteChange", () => {
    const result = percentChange(10, 0);
    expect(result.percentChange).toBeNull();
    expect(result.absoluteChange).toBe(10);
  });

  it("returns 0 absoluteChange and null percentChange when both are 0", () => {
    const result = percentChange(0, 0);
    expect(result.percentChange).toBeNull();
    expect(result.absoluteChange).toBe(0);
  });

  it("returns nulls entirely when either input is null", () => {
    expect(percentChange(null, 100)).toEqual({ percentChange: null, absoluteChange: null });
    expect(percentChange(100, null)).toEqual({ percentChange: null, absoluteChange: null });
  });

  it("returns nulls entirely when either input is undefined", () => {
    expect(percentChange(undefined, 100)).toEqual({ percentChange: null, absoluteChange: null });
  });
});
