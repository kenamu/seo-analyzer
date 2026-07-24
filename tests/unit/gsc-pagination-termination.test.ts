import { describe, expect, it } from "vitest";
import { fetchAllPages } from "@/lib/gsc/search-console-client";

function page(rows: { keys: string[]; clicks: number; impressions: number; ctr?: number; position?: number }[]) {
  return { rows: rows.map((row) => ({ ctr: 0, position: 0, ...row })), responseAggregationType: "byPage" };
}

describe("fetchAllPages", () => {
  it("stops after a single page when it returns fewer rows than the limit", async () => {
    const response = page([{ keys: ["2026-01-01"], clicks: 1, impressions: 10 }]);
    let calls = 0;
    const rows = await fetchAllPages(async () => {
      calls += 1;
      return response;
    }, 25_000);

    expect(calls).toBe(1);
    expect(rows).toHaveLength(1);
  });

  it("keeps paginating while a page returns exactly the row limit", async () => {
    const fullPage = page(
      Array.from({ length: 3 }, (_, i) => ({
        keys: [`2026-01-0${i + 1}`],
        clicks: 1,
        impressions: 1,
      })),
    );
    const lastPage = page([{ keys: ["2026-01-04"], clicks: 1, impressions: 1 }]);

    const startRows: number[] = [];
    const rows = await fetchAllPages(async (startRow) => {
      startRows.push(startRow);
      return startRows.length <= 2 ? fullPage : lastPage;
    }, 3);

    expect(startRows).toEqual([0, 3, 6]);
    expect(rows).toHaveLength(7); // 3 + 3 + 1
  });

  it("stops immediately on an empty first page (successful zero-row import)", async () => {
    const rows = await fetchAllPages(async () => page([]), 25_000);
    expect(rows).toEqual([]);
  });

  it("throws on a malformed response instead of silently persisting it", async () => {
    await expect(fetchAllPages(async () => ({ rows: "not-an-array" }), 25_000)).rejects.toThrow();
  });

  it("advances startRow by exactly the row limit each page", async () => {
    const startRows: number[] = [];
    await fetchAllPages(async (startRow) => {
      startRows.push(startRow);
      return startRows.length === 1
        ? page(Array.from({ length: 25_000 }, () => ({ keys: ["2026-01-01"], clicks: 0, impressions: 0 })))
        : page([]);
    }, 25_000);

    expect(startRows).toEqual([0, 25_000]);
  });
});
