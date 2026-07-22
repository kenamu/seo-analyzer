import "server-only";

/**
 * In-memory sliding-window rate limiter. Correct on a single Node process;
 * NOT correctness-guaranteed across multiple concurrent serverless instances
 * (each has its own memory, and resets on cold start). Documented Phase-1
 * limitation — see PHASE-1-CHECKLIST.md. Good enough to blunt casual abuse
 * of auth and OAuth-start endpoints without adding an external dependency.
 */
const buckets = new Map<string, number[]>();

const MAX_BUCKETS = 5000;

export function checkRateLimit(
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number },
): { allowed: boolean; retryAfterMs: number } {
  // Playwright runs repeated auth flows against one loopback address. This
  // explicit non-production test mode keeps those flows isolated without
  // creating any production bypass path.
  if (process.env.NODE_ENV !== "production" && process.env.E2E_TEST_MODE === "1") {
    return { allowed: true, retryAfterMs: 0 };
  }

  const now = Date.now();
  const windowStart = now - windowMs;

  const existing = buckets.get(key) ?? [];
  const recent = existing.filter((timestamp) => timestamp > windowStart);

  if (recent.length >= limit) {
    const retryAfterMs = recent[0] + windowMs - now;
    buckets.set(key, recent);
    return { allowed: false, retryAfterMs: Math.max(retryAfterMs, 0) };
  }

  recent.push(now);
  buckets.set(key, recent);

  if (buckets.size > MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey !== undefined) buckets.delete(oldestKey);
  }

  return { allowed: true, retryAfterMs: 0 };
}
