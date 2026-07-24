import { GoogleConnectionError } from "@/lib/google/tokens";

export class NoSelectedPropertyError extends Error {}
export class NoActiveConnectionError extends Error {}
export class MissingScopeError extends Error {}

export type SyncErrorClassification = { code: string; message: string };

/**
 * Never persist or log a raw provider response/message here -- only ever a
 * short, sanitized {code, message} pair. Duck-types the gaxios error shape
 * (`.response.status` / `.code`) rather than importing GaxiosError directly:
 * gaxios is only a transitive dependency of googleapis/google-auth-library,
 * not something this project depends on directly.
 */
export function classifySyncError(error: unknown): SyncErrorClassification {
  if (error instanceof GoogleConnectionError) {
    return {
      code: "reconnect_required",
      message: "Your Google connection needs to be reconnected. Please reconnect your account.",
    };
  }
  if (error instanceof NoSelectedPropertyError) {
    return {
      code: "no_selected_property",
      message: "No Search Console property is selected yet.",
    };
  }
  if (error instanceof NoActiveConnectionError) {
    return {
      code: "no_active_connection",
      message: "No active Google connection was found. Please reconnect your account.",
    };
  }
  if (error instanceof MissingScopeError) {
    return {
      code: "missing_scope",
      message:
        "Search Console read access was not granted. Please reconnect and allow Search Console access.",
    };
  }

  const status = extractHttpStatus(error);
  if (status === 401) {
    return {
      code: "google_unauthorized",
      message: "Google rejected the request as unauthorized. Please reconnect your account.",
    };
  }
  if (status === 403) {
    return {
      code: "google_forbidden",
      message: "Google denied access to this Search Console property.",
    };
  }
  if (status === 429) {
    return {
      code: "google_quota_exceeded",
      message: "Google's Search Console API rate limit was reached. Please try again shortly.",
    };
  }
  if (status && status >= 500) {
    return {
      code: "google_unavailable",
      message: "Google's Search Console API is temporarily unavailable. Please try again shortly.",
    };
  }

  if (isNetworkTimeout(error)) {
    return {
      code: "network_timeout",
      message: "The request to Google timed out. Please try again.",
    };
  }

  if (error instanceof Error && /malformed search console response/i.test(error.message)) {
    return {
      code: "malformed_response",
      message: "Google returned data in an unexpected format. Please try again.",
    };
  }

  return {
    code: "sync_failed",
    message: "Something went wrong during the sync. Please try again.",
  };
}

function extractHttpStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;

  const response = (error as { response?: { status?: unknown } }).response;
  if (response && typeof response.status === "number") return response.status;

  const code = (error as { code?: unknown }).code;
  if (typeof code === "number") return code;
  if (typeof code === "string" && /^\d{3}$/.test(code)) return Number(code);

  return undefined;
}

function isNetworkTimeout(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const code = (error as { code?: unknown }).code;
  if (typeof code === "string" && /^(ETIMEDOUT|ECONNRESET|ENOTFOUND|ECONNABORTED)$/.test(code)) {
    return true;
  }
  return error instanceof Error && /timeout/i.test(error.message);
}
