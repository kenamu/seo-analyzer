export class RetryLaterError extends Error {
  constructor(
    readonly causeError: unknown,
    readonly retryAfterSeconds?: number,
  ) {
    super("Retry later");
  }
}

export class RetryBudgetExhaustedError extends RetryLaterError {
  constructor(causeError: unknown) {
    super(causeError);
    this.name = "RetryBudgetExhaustedError";
  }
}

type RetryDependencies = {
  monotonicNow?: () => number;
  wallNow?: () => number;
  sleep?: (milliseconds: number) => Promise<void>;
  random?: () => number;
};

export type RetryDeadlineOptions = RetryDependencies & {
  deadlineMs: number;
  leaseDurationMs: number;
  leaseSafetyMs: number;
  shutdownMarginMs: number;
  maxRequestTimeoutMs: number;
  minRequestTimeoutMs: number;
  maxAttempts: number;
  renewLease: () => Promise<void>;
  isTransient: (error: unknown) => boolean;
  parseRetryAfter: (error: unknown, now: number) => number | undefined;
  onRetrySkipped?: (reason: "insufficient_budget" | "provider_delay") => void;
};

/**
 * Runs bounded provider retries. Execution budgets use a monotonic clock.
 * Each successful renewal establishes a fresh lease-duration window, while
 * PostgreSQL remains authoritative because renewLease conditionally succeeds
 * only for the current owner of an unexpired lease.
 */
export async function fetchWithRetryDeadline<T>(
  fetchAttempt: (timeoutMs: number) => Promise<T>,
  options: RetryDeadlineOptions,
): Promise<T> {
  const monotonicNow = options.monotonicNow ?? performance.now.bind(performance);
  const wallNow = options.wallNow ?? Date.now;
  const sleep = options.sleep ?? ((milliseconds) => new Promise<void>((resolve) => {
    setTimeout(resolve, milliseconds);
  }));
  const random = options.random ?? Math.random;
  let lastError: unknown;

  for (let attempt = 0; attempt < options.maxAttempts; attempt += 1) {
    const renewalStartedAt = monotonicNow();
    await options.renewLease();
    // The database renewal happens sometime after this conservative lower
    // bound. Starting the lease window before the RPC avoids overestimating
    // usable lease time by the round-trip latency.
    const leaseDeadlineMs = renewalStartedAt + options.leaseDurationMs;
    const requestTimeoutMs = availableRequestTimeout(monotonicNow(), leaseDeadlineMs, options);

    if (requestTimeoutMs < options.minRequestTimeoutMs) {
      options.onRetrySkipped?.("insufficient_budget");
      throw new RetryBudgetExhaustedError(lastError);
    }

    try {
      return await fetchAttempt(requestTimeoutMs);
    } catch (error) {
      if (!options.isTransient(error)) throw error;
      lastError = error;
      if (attempt + 1 >= options.maxAttempts) {
        throw new RetryLaterError(error, options.parseRetryAfter(error, wallNow()));
      }

      const providerDelaySeconds = options.parseRetryAfter(error, wallNow());
      if (providerDelaySeconds !== undefined && providerDelaySeconds > 2) {
        options.onRetrySkipped?.("provider_delay");
        throw new RetryLaterError(error, providerDelaySeconds);
      }

      const delayMs = Math.min(
        2_000,
        (providerDelaySeconds ?? 2 ** attempt) * 1_000 + Math.floor(random() * 250),
      );
      const availableAfterDelay = availableRequestTimeout(
        monotonicNow() + delayMs,
        leaseDeadlineMs,
        options,
      );
      if (availableAfterDelay < options.minRequestTimeoutMs) {
        options.onRetrySkipped?.("insufficient_budget");
        throw new RetryBudgetExhaustedError(error);
      }
      await sleep(delayMs);
    }
  }

  throw new RetryLaterError(lastError);
}

function availableRequestTimeout(
  now: number,
  leaseDeadlineMs: number,
  options: RetryDeadlineOptions,
): number {
  return Math.floor(Math.min(
    options.maxRequestTimeoutMs,
    options.deadlineMs - now - options.shutdownMarginMs,
    leaseDeadlineMs - now - options.leaseSafetyMs,
  ));
}
