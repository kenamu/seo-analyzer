import "server-only";
import { randomUUID } from "node:crypto";
import { env } from "@/lib/env.server";
import { createServiceRoleClient } from "@/lib/supabase/service-role";
import { getValidAccessToken } from "@/lib/google/tokens";
import { createSearchConsoleQueryClient, queryFetchPage } from "@/lib/gsc/search-console-client";
import { DIMENSION_SETS, validateRowShape, type DatasetKind, type SearchAnalyticsRow } from "@/lib/gsc/schemas";
import { transformDailyRow, transformPageRow, transformQueryPageRow, transformQueryRow, type MetricContext } from "@/lib/gsc/transform";
import { classifySyncError } from "@/lib/gsc/error-classification";
import { logServerError } from "@/lib/security/logger";
import { getGscRuntimeConfig } from "@/lib/gsc/runtime-config";
import {
  fetchWithRetryDeadline,
  RetryBudgetExhaustedError,
  RetryLaterError,
} from "@/lib/gsc/retry-deadline";
import type { Database, Json } from "@/lib/supabase/database.types";

const GOOGLE_PAGE_SIZE = 5_000;
const MIN_GOOGLE_REQUEST_MS = 1_000;
const WORKER_SHUTDOWN_MARGIN_MS = 5_000;
const DATASETS: { db: string; kind: DatasetKind }[] = [
  { db: "daily", kind: "daily" }, { db: "query", kind: "query" },
  { db: "page", kind: "page" }, { db: "query_page", kind: "queryPage" },
];
type Job = Database["public"]["Tables"]["gsc_sync_jobs"]["Row"];

export type WorkerResult = { outcome: "idle" | "progress" | "succeeded" | "retry_wait" | "failed" | "lease_lost"; jobId?: string; pagesProcessed: number; status?: string };

class LeaseLostError extends Error {
  constructor() {
    super("Worker lease was lost.");
  }
}

function transientStatus(error: unknown): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const response = (error as { response?: { status?: number } }).response;
  return response?.status;
}

export function parseRetryAfter(error: unknown, now = Date.now()): number | undefined {
  if (!error || typeof error !== "object") return undefined;
  const headers = (error as { response?: { headers?: { get?: (key: string) => string | null } } }).response?.headers;
  const raw = headers?.get?.("retry-after");
  if (!raw) return undefined;
  const seconds = Number(raw);
  if (Number.isFinite(seconds)) return seconds >= 0 ? seconds : undefined;
  const date = Date.parse(raw);
  return Number.isNaN(date) ? undefined : Math.max(0, Math.ceil((date - now) / 1000));
}

export function isTransientGoogleError(error: unknown): boolean {
  const status = transientStatus(error);
  if (status === 429 || (status !== undefined && status >= 500 && status <= 599)) return true;
  const code = error && typeof error === "object" ? (error as { code?: unknown }).code : undefined;
  return typeof code === "string"
    && /^(ETIMEDOUT|ECONNRESET|ENOTFOUND|ECONNABORTED|EAI_AGAIN|ERR_CANCELED|ABORT_ERR)$/.test(code);
}

function transformRows(rows: SearchAnalyticsRow[], kind: DatasetKind, context: MetricContext): Record<string, unknown>[] {
  if (kind === "daily") return rows.map((row) => transformDailyRow(row, context));
  if (kind === "query") return rows.map((row) => transformQueryRow(row, context));
  if (kind === "page") return rows.map((row) => transformPageRow(row, context));
  return rows.map((row) => transformQueryPageRow(row, context));
}

async function scheduleRetry(job: Job, owner: string, error: unknown) {
  const classification = classifySyncError(error instanceof RetryLaterError ? error.causeError : error);
  const exponent = Math.max(0, job.attempt_count - 1);
  const suggested = error instanceof RetryLaterError ? error.retryAfterSeconds : undefined;
  const delay = Math.min(env.GSC_SYNC_RETRY_MAX_SECONDS, Math.max(suggested ?? 0, env.GSC_SYNC_RETRY_BASE_SECONDS * 2 ** exponent));
  const jittered = Math.min(env.GSC_SYNC_RETRY_MAX_SECONDS, delay + Math.floor(Math.random() * Math.max(1, delay / 4)));
  const supabase = createServiceRoleClient();
  const { error: rpcError } = await supabase.rpc("schedule_gsc_sync_retry", {
    p_job_id: job.id, p_lease_owner: owner, p_category: classification.code,
    p_message: classification.message, p_next_attempt_at: new Date(Date.now() + jittered * 1000).toISOString(),
  });
  if (rpcError) {
    if (isLeaseLostRpcError(rpcError)) throw new LeaseLostError();
    throw new Error("Failed to schedule sync retry.");
  }
}

async function renewLease(jobId: string, owner: string, leaseSeconds: number): Promise<void> {
  const supabase = createServiceRoleClient();
  const { data, error } = await supabase.rpc("renew_gsc_sync_lease", {
    p_job_id: jobId,
    p_lease_owner: owner,
    p_lease_seconds: leaseSeconds,
  });
  if (error || !data) throw new LeaseLostError();
}

function isLeaseLostRpcError(error: { message?: string } | null): boolean {
  return Boolean(error?.message && /lease lost/i.test(error.message));
}

function logLeaseLost(jobId: string, operation: string) {
  logServerError("gsc_worker_lease_lost", new LeaseLostError(), {
    jobId,
    operation,
    classification: "lease_lost",
  });
}

function leaseLostResult(jobId: string, pagesProcessed: number, operation: string): WorkerResult {
  logLeaseLost(jobId, operation);
  return { outcome: "lease_lost", jobId, pagesProcessed, status: "lease_lost" };
}

export async function runWorkerInvocation(): Promise<WorkerResult> {
  const runtime = getGscRuntimeConfig();
  const owner = randomUUID();
  const deadline = performance.now() + runtime.maxRunSeconds * 1000;
  const supabase = createServiceRoleClient();
  const { data: claimed, error: claimError } = await supabase.rpc("claim_gsc_sync_job", {
    p_lease_owner: owner, p_lease_seconds: runtime.leaseSeconds,
  });
  if (claimError) throw new Error("Failed to claim a sync job.");
  const job = claimed?.[0];
  if (!job) return { outcome: "idle", pagesProcessed: 0 };

  try {
    const [{ data: property, error: propertyError }, { data: progress, error: progressError }] = await Promise.all([
      supabase.from("search_console_properties").select("site_url").eq("id", job.search_console_property_id).eq("user_id", job.user_id).eq("google_connection_id", job.google_connection_id).maybeSingle(),
      supabase.from("gsc_sync_job_datasets").select("*").eq("sync_job_id", job.id).order("dataset", { ascending: true }),
    ]);
    if (propertyError || !property || progressError) throw new Error("Failed to load durable sync state.");
    const accessToken = await getValidAccessToken(job.user_id);
    const client = createSearchConsoleQueryClient(accessToken);
    const context: MetricContext = { userId: job.user_id, propertyId: job.search_console_property_id, searchType: "web" };
    let pagesProcessed = 0;

    for (const dataset of DATASETS) {
      const cursor = progress?.find((row) => row.dataset === dataset.db);
      if (!cursor || cursor.status === "completed") continue;
      while (pagesProcessed < runtime.maxPagesPerRun && performance.now() < deadline) {
        const fetchPage = queryFetchPage(client, property.site_url, {
          startDate: job.requested_start_date, endDate: job.requested_end_date,
          dimensions: [...DIMENSION_SETS[dataset.kind]], rowLimit: GOOGLE_PAGE_SIZE,
        });
        const raw = await fetchWithRetryDeadline(
          (timeoutMs) => fetchPage(cursor.next_start_row, timeoutMs),
          {
            deadlineMs: deadline,
            leaseDurationMs: runtime.leaseSeconds * 1_000,
            leaseSafetyMs: runtime.publicationSafetySeconds * 1_000,
            shutdownMarginMs: WORKER_SHUTDOWN_MARGIN_MS,
            maxRequestTimeoutMs: runtime.heartbeatSeconds * 1_000,
            minRequestTimeoutMs: MIN_GOOGLE_REQUEST_MS,
            maxAttempts: 3,
            renewLease: () => renewLease(job.id, owner, runtime.leaseSeconds),
            isTransient: isTransientGoogleError,
            parseRetryAfter,
            onRetrySkipped: (reason) => {
              logServerError("gsc_worker_retry_skipped", new Error("Retry skipped due to safe budget."), {
                jobId: job.id,
                reason,
              });
            },
          },
        );
        const { searchAnalyticsResponseSchema } = await import("@/lib/gsc/schemas");
        const parsed = searchAnalyticsResponseSchema.safeParse(raw);
        if (!parsed.success) throw new Error("Malformed Search Console response.");
        const rows = parsed.data.rows ?? [];
        for (const row of rows) {
          const shape = validateRowShape(row, dataset.kind);
          if (!shape.valid || row.keys[0] < job.requested_start_date || row.keys[0] > job.requested_end_date) {
            throw new Error("Malformed Search Console response.");
          }
        }
        const complete = rows.length < GOOGLE_PAGE_SIZE;
        const nextStartRow = cursor.next_start_row + rows.length;
        const staged = transformRows(rows, dataset.kind, context) as Json;
        const { error: stageError } = await supabase.rpc("stage_gsc_dataset_page", {
          p_job_id: job.id, p_lease_owner: owner, p_dataset: dataset.db,
          p_rows: staged, p_next_start_row: nextStartRow, p_complete: complete,
        });
        if (stageError) {
          if (isLeaseLostRpcError(stageError)) throw new LeaseLostError();
          throw new Error("Failed to stage Search Console data.");
        }
        cursor.next_start_row = nextStartRow;
        cursor.status = complete ? "completed" : "running";
        pagesProcessed += 1;
        await renewLease(job.id, owner, runtime.leaseSeconds);
        if (complete) break;
      }
      if (cursor.status !== "completed" || pagesProcessed >= runtime.maxPagesPerRun || performance.now() >= deadline - WORKER_SHUTDOWN_MARGIN_MS) {
        const { error: yieldError } = await supabase.rpc("yield_gsc_sync_job", { p_job_id: job.id, p_lease_owner: owner });
        if (yieldError) {
          if (isLeaseLostRpcError(yieldError)) return leaseLostResult(job.id, pagesProcessed, "yield");
          throw new Error("Failed to checkpoint the sync job.");
        }
        return { outcome: "progress", jobId: job.id, pagesProcessed, status: "queued" };
      }
    }

    if (performance.now() >= deadline - WORKER_SHUTDOWN_MARGIN_MS) {
      const { error: yieldError } = await supabase.rpc("yield_gsc_sync_job", {
        p_job_id: job.id,
        p_lease_owner: owner,
      });
      if (yieldError) {
        if (isLeaseLostRpcError(yieldError)) return leaseLostResult(job.id, pagesProcessed, "pre_publication_yield");
        throw new Error("Failed to checkpoint the sync job.");
      }
      return { outcome: "progress", jobId: job.id, pagesProcessed, status: "queued" };
    }

    // Renewal here guarantees the full configured lease is available before
    // the publication transaction begins. Runtime validation requires that
    // lease to exceed the run budget and publication safety margin.
    await renewLease(job.id, owner, runtime.leaseSeconds);
    const { error: beginPublishError } = await supabase.rpc("begin_gsc_publication", { p_job_id: job.id, p_lease_owner: owner });
    if (beginPublishError) {
      if (isLeaseLostRpcError(beginPublishError)) return leaseLostResult(job.id, pagesProcessed, "begin_publication");
      throw new Error("Failed to begin Search Console publication.");
    }
    const { data: published, error: publishError } = await supabase.rpc("publish_gsc_sync", { p_job_id: job.id, p_lease_owner: owner });
    if (publishError || !published) {
      if (isLeaseLostRpcError(publishError)) return leaseLostResult(job.id, pagesProcessed, "publication");
      throw new Error("Failed to publish the Search Console snapshot.");
    }
    return { outcome: "succeeded", jobId: job.id, pagesProcessed, status: published.status };
  } catch (error) {
    if (error instanceof LeaseLostError) {
      return leaseLostResult(job.id, 0, "processing");
    }
    if (error instanceof RetryBudgetExhaustedError && error.causeError === undefined) {
      const { error: yieldError } = await supabase.rpc("yield_gsc_sync_job", {
        p_job_id: job.id,
        p_lease_owner: owner,
      });
      if (yieldError) {
        if (isLeaseLostRpcError(yieldError)) return leaseLostResult(job.id, 0, "retry_budget_yield");
        throw new Error("Failed to checkpoint the sync job.");
      }
      return { outcome: "progress", jobId: job.id, pagesProcessed: 0, status: "queued" };
    }
    const safeClassification = classifySyncError(error instanceof RetryLaterError ? error.causeError : error);
    logServerError("gsc_worker_job_failed", new Error(safeClassification.message), { jobId: job.id });
    if (isTransientGoogleError(error instanceof RetryLaterError ? error.causeError : error)) {
      try {
        await scheduleRetry(job, owner, error);
      } catch (scheduleError) {
        if (scheduleError instanceof LeaseLostError) return leaseLostResult(job.id, 0, "schedule_retry");
        throw scheduleError;
      }
      return { outcome: "retry_wait", jobId: job.id, pagesProcessed: 0, status: "retry_wait" };
    }
    const classification = classifySyncError(error);
    const { error: failError } = await supabase.rpc("fail_gsc_sync_job", {
      p_job_id: job.id, p_lease_owner: owner, p_category: classification.code, p_message: classification.message,
    });
    if (failError) {
      if (isLeaseLostRpcError(failError)) return leaseLostResult(job.id, 0, "mark_failed");
      throw new Error("Failed to persist terminal sync failure.");
    }
    return { outcome: "failed", jobId: job.id, pagesProcessed: 0, status: "failed" };
  }
}
