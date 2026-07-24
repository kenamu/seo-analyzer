/**
 * Aggregate CTR/position math. Never average the stored per-row ctr/position
 * columns directly -- these are the only place aggregation happens.
 */

/** total_clicks / total_impressions; 0 when impressions is 0 (not NaN/Infinity). */
export function aggregateCtr(totalClicks: number, totalImpressions: number): number {
  if (totalImpressions === 0) return 0;
  return totalClicks / totalImpressions;
}

/** sum(position * impressions) / sum(impressions); 0 when impressions is 0. */
export function weightedPosition(rows: { position: number; impressions: number }[]): number {
  let weightedSum = 0;
  let totalImpressions = 0;
  for (const row of rows) {
    weightedSum += row.position * row.impressions;
    totalImpressions += row.impressions;
  }
  return totalImpressions === 0 ? 0 : weightedSum / totalImpressions;
}

export type PercentChangeResult = {
  /** null when previous is 0/null/undefined -- not a meaningful percentage (not Infinity). */
  percentChange: number | null;
  /** Always available, even when percentChange is null. */
  absoluteChange: number | null;
};

/**
 * (current - previous) / previous * 100, with previous === 0 (or either input
 * missing) yielding a null percentChange -- absoluteChange is always returned
 * when both inputs are present.
 */
export function percentChange(
  current: number | null | undefined,
  previous: number | null | undefined,
): PercentChangeResult {
  if (current == null || previous == null) {
    return { percentChange: null, absoluteChange: null };
  }

  const absoluteChange = current - previous;

  if (previous === 0) {
    return { percentChange: null, absoluteChange };
  }

  return { percentChange: (absoluteChange / previous) * 100, absoluteChange };
}
