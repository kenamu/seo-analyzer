import { describe, expect, it } from "vitest";
import { searchAnalyticsResponseSchema, validateRowShape, type SearchAnalyticsRow } from "@/lib/gsc/schemas";
import { transformDailyRow, transformPageRow, transformQueryPageRow, transformQueryRow } from "@/lib/gsc/transform";

const CONTEXT = { userId: "user-1", propertyId: "property-1", searchType: "web" };
const row = (keys: string[], overrides: Partial<SearchAnalyticsRow> = {}): SearchAnalyticsRow => ({ keys, clicks: 1, impressions: 10, ctr: 0.1, position: 5, ...overrides });

describe("strict Search Analytics validation", () => {
  it("accepts valid rows and empty responses", () => {
    expect(searchAnalyticsResponseSchema.safeParse({ rows: [row(["2026-01-01"])] }).success).toBe(true);
    expect(searchAnalyticsResponseSchema.safeParse({}).success).toBe(true);
  });
  it.each([
    { rows: "oops" },
    { rows: [{ keys: ["2026-01-01"], clicks: 1, impressions: 2, ctr: 2, position: 1 }] },
    { rows: [{ keys: ["2026-01-01"], clicks: Number.NaN, impressions: 2, ctr: 0.5, position: 1 }] },
    { rows: [{ keys: ["2026-01-01"], clicks: 1, impressions: 2, ctr: 0.5, position: 1, unexpected: true }] },
    { rows: [{ keys: ["2026-01-01"], impressions: 2, ctr: 0.5, position: 1 }] },
  ])("rejects malformed payload %#", (payload) => expect(searchAnalyticsResponseSchema.safeParse(payload).success).toBe(false));
});

describe("validateRowShape", () => {
  it("accepts exact dimensions", () => expect(validateRowShape(row(["2026-01-01", "shoes"]), "query").valid).toBe(true));
  it("rejects wrong dimension count", () => expect(validateRowShape(row(["2026-01-01", "extra"]), "daily").valid).toBe(false));
  it("rejects impossible dates", () => expect(validateRowShape(row(["2026-02-31"]), "daily").valid).toBe(false));
  it("rejects empty dimensions", () => expect(validateRowShape(row(["2026-01-01", " "]), "query").valid).toBe(false));
});

describe("transforms", () => {
  it("maps every dataset without coercion", () => {
    expect(transformDailyRow(row(["2026-01-01"]), CONTEXT).clicks).toBe(1);
    expect(transformQueryRow(row(["2026-01-01", "shoes"]), CONTEXT).query).toBe("shoes");
    expect(transformPageRow(row(["2026-01-01", "/a"]), CONTEXT).page).toBe("/a");
    expect(transformQueryPageRow(row(["2026-01-01", "shoes", "/a"]), CONTEXT)).toMatchObject({ query: "shoes", page: "/a" });
  });
});
