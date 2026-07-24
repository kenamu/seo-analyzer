const MS_PER_DAY = 24 * 60 * 60 * 1000;

/** Truncates to a UTC calendar day, discarding any time-of-day component. */
function toUtcMidnight(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addUtcDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

function toDateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export type SyncWindow = {
  /** Latest date Google's data is considered complete for: today - delayDays. */
  latestImportDate: string;
  /** Full 56-day import range (current + comparison periods combined). */
  fullRangeStart: string;
  fullRangeEnd: string;
  /** Latest complete 28 days. */
  currentPeriodStart: string;
  currentPeriodEnd: string;
  /** The 28 days immediately preceding the current period. */
  comparisonPeriodStart: string;
  comparisonPeriodEnd: string;
};

const CURRENT_PERIOD_DAYS = 28;
const COMPARISON_PERIOD_DAYS = 28;
const TOTAL_RANGE_DAYS = CURRENT_PERIOD_DAYS + COMPARISON_PERIOD_DAYS; // 56

/**
 * Pure, deterministic: takes "today" as an explicit parameter rather than
 * calling `new Date()` internally, so callers (and tests) control the clock.
 * All arithmetic is done in UTC calendar days to avoid local-timezone
 * off-by-one bugs around DST/year boundaries.
 */
export function computeSyncWindow(today: Date, delayDays: number): SyncWindow {
  const todayUtc = toUtcMidnight(today);
  const latestImportDateUtc = addUtcDays(todayUtc, -delayDays);

  const currentPeriodEndUtc = latestImportDateUtc;
  const currentPeriodStartUtc = addUtcDays(currentPeriodEndUtc, -(CURRENT_PERIOD_DAYS - 1));

  const comparisonPeriodEndUtc = addUtcDays(currentPeriodStartUtc, -1);
  const comparisonPeriodStartUtc = addUtcDays(comparisonPeriodEndUtc, -(COMPARISON_PERIOD_DAYS - 1));

  const fullRangeEndUtc = latestImportDateUtc;
  const fullRangeStartUtc = addUtcDays(fullRangeEndUtc, -(TOTAL_RANGE_DAYS - 1));

  return {
    latestImportDate: toDateString(latestImportDateUtc),
    fullRangeStart: toDateString(fullRangeStartUtc),
    fullRangeEnd: toDateString(fullRangeEndUtc),
    currentPeriodStart: toDateString(currentPeriodStartUtc),
    currentPeriodEnd: toDateString(currentPeriodEndUtc),
    comparisonPeriodStart: toDateString(comparisonPeriodStartUtc),
    comparisonPeriodEnd: toDateString(comparisonPeriodEndUtc),
  };
}

/** All calendar dates (YYYY-MM-DD) from start to end, inclusive. */
export function enumerateDates(start: string, end: string): string[] {
  const dates: string[] = [];
  let cursor = toUtcMidnight(new Date(`${start}T00:00:00Z`));
  const endDate = toUtcMidnight(new Date(`${end}T00:00:00Z`));

  while (cursor.getTime() <= endDate.getTime()) {
    dates.push(toDateString(cursor));
    cursor = addUtcDays(cursor, 1);
  }

  return dates;
}
