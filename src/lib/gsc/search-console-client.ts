import "server-only";
import { google, type searchconsole_v1 } from "googleapis";
import { searchAnalyticsResponseSchema, type SearchAnalyticsRow } from "@/lib/gsc/schemas";

/** Same OAuth2Client-construction gotcha as lib/google/client.ts: must come from the top-level googleapis package, never a directly imported google-auth-library OAuth2Client. */
export function createSearchConsoleQueryClient(accessToken: string) {
  const auth = new google.auth.OAuth2();
  auth.setCredentials({ access_token: accessToken });
  return google.searchconsole({ version: "v1", auth });
}

export type FetchPageFn = (startRow: number) => Promise<unknown>;

/**
 * Loops startRow += rowLimit until a page returns fewer than rowLimit rows,
 * validating every page's shape with Zod as it arrives. Takes a plain
 * callback (not the googleapis client directly) so pagination termination is
 * unit-testable against canned responses with no network/auth involved.
 */
export async function fetchAllPages(
  fetchPage: FetchPageFn,
  rowLimit: number,
): Promise<SearchAnalyticsRow[]> {
  const allRows: SearchAnalyticsRow[] = [];
  let startRow = 0;

  for (;;) {
    const raw = await fetchPage(startRow);
    const parsed = searchAnalyticsResponseSchema.safeParse(raw);
    if (!parsed.success) {
      throw new Error(`Malformed Search Console response: ${parsed.error.message}`);
    }

    const rows = parsed.data.rows ?? [];
    allRows.push(...rows);

    if (rows.length < rowLimit) break;
    startRow += rowLimit;
  }

  return allRows;
}

export function queryFetchPage(
  client: searchconsole_v1.Searchconsole,
  siteUrl: string,
  params: { startDate: string; endDate: string; dimensions: string[]; rowLimit: number },
): (startRow: number, timeoutMs: number) => Promise<unknown> {
  return async (startRow: number, timeoutMs: number) => {
    // A controller and timer belong to exactly one attempt. Reusing either
    // would make a later retry inherit the prior attempt's aborted state.
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const { data } = await client.searchanalytics.query({
        siteUrl,
        requestBody: {
          startDate: params.startDate,
          endDate: params.endDate,
          dimensions: params.dimensions,
          searchType: "web",
          rowLimit: params.rowLimit,
          startRow,
          dataState: "final",
        },
      }, { signal: controller.signal, timeout: timeoutMs });
      return data;
    } finally {
      clearTimeout(timeout);
    }
  };
}
