import { z } from "zod";

/**
 * Validates the raw shape Google's searchanalytics.query returns -- before
 * any row reaches transform.ts. An empty/missing `rows` array parses
 * successfully (both optional), so a zero-row response is a valid parse: a
 * property with no activity in the window is a successful, empty import, not
 * an error.
 */
export const searchAnalyticsRowSchema = z.object({
  keys: z.array(z.string()),
  clicks: z.number().finite().nonnegative(),
  impressions: z.number().finite().nonnegative(),
  ctr: z.number().finite().min(0).max(1),
  position: z.number().finite().nonnegative(),
}).strict();

export const searchAnalyticsResponseSchema = z.object({
  rows: z.array(searchAnalyticsRowSchema).optional(),
  responseAggregationType: z.string().optional(),
}).strict();

export type SearchAnalyticsRow = z.infer<typeof searchAnalyticsRowSchema>;
export type SearchAnalyticsResponse = z.infer<typeof searchAnalyticsResponseSchema>;

export const DIMENSION_SETS = {
  daily: ["date"],
  query: ["date", "query"],
  page: ["date", "page"],
  queryPage: ["date", "query", "page"],
} as const;

export type DatasetKind = keyof typeof DIMENSION_SETS;

/**
 * Rejects a row rather than silently persisting invalid data: every row must
 * carry a valid `keys[0]` date and non-negative clicks/impressions once
 * defaulted. Dimension count must match the requested dimension set exactly
 * (a mismatched keys length means Google's response doesn't match what we
 * asked for -- never guess which key is which).
 */
export function validateRowShape(
  row: SearchAnalyticsRow,
  dataset: DatasetKind,
): { valid: true } | { valid: false; reason: string } {
  const expectedDimensions = DIMENSION_SETS[dataset].length;
  const keys = row.keys;

  if (keys.length !== expectedDimensions) {
    return {
      valid: false,
      reason: `expected ${expectedDimensions} dimension keys for ${dataset}, got ${keys.length}`,
    };
  }

  const dateKey = keys[0];
  const parsedDate = new Date(`${dateKey}T00:00:00Z`);
  if (!dateKey || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) ||
      Number.isNaN(parsedDate.getTime()) || parsedDate.toISOString().slice(0, 10) !== dateKey) {
    return { valid: false, reason: `invalid date dimension: ${String(dateKey)}` };
  }

  if (keys.slice(1).some((key) => key.trim().length === 0)) {
    return { valid: false, reason: "empty query or page dimension" };
  }

  return { valid: true };
}
