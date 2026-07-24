import { describe, expect, it, vi } from "vitest";
import type { searchconsole_v1 } from "googleapis";
import { queryFetchPage } from "@/lib/gsc/search-console-client";

describe("Search Console request abort isolation", () => {
  it("creates a fresh abort signal for every retry attempt", async () => {
    const signals: AbortSignal[] = [];
    const query = vi.fn(async (_request, options?: { signal?: AbortSignal }) => {
      if (options?.signal) signals.push(options.signal);
      return { data: { rows: [] } };
    });
    const client = {
      searchanalytics: { query },
    } as unknown as searchconsole_v1.Searchconsole;
    const fetchPage = queryFetchPage(client, "sc-domain:example.com", {
      startDate: "2026-01-01",
      endDate: "2026-02-25",
      dimensions: ["date"],
      rowLimit: 5_000,
    });

    await fetchPage(0, 1_000);
    await fetchPage(0, 500);

    expect(signals).toHaveLength(2);
    expect(signals[0]).not.toBe(signals[1]);
    expect(signals[0]?.aborted).toBe(false);
    expect(signals[1]?.aborted).toBe(false);
  });
});
