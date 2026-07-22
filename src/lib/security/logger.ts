import "server-only";

/**
 * Structured, secret-free error logging. Only ever logs `error.message`
 * (a short description) — never the raw error object, which for HTTP client
 * errors (e.g. gaxios/googleapis) can embed the full request, including
 * bodies that contain the Google client secret or tokens.
 */
export function logServerError(event: string, error: unknown, context?: Record<string, unknown>) {
  const message = error instanceof Error ? error.message : "Unknown error";
  console.error(
    JSON.stringify({ level: "error", event, message, ...context, timestamp: new Date().toISOString() }),
  );
}
