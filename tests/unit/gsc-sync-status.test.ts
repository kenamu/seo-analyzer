import { describe, expect, it } from "vitest";
import { buildSyncStatus, type SyncJobRow } from "@/lib/gsc/sync-jobs-repo";

function job(overrides: Partial<SyncJobRow>): SyncJobRow {
  return {
    id: "job-1",
    user_id: "user-1",
    search_console_property_id: "property-1",
    google_connection_id: "connection-1",
    sync_type: "manual",
    status: "succeeded",
    requested_start_date: "2026-01-01",
    requested_end_date: "2026-02-25",
    actual_start_date: "2026-01-01",
    actual_end_date: "2026-02-25",
    rows_processed: 0,
    daily_rows: 0,
    query_rows: 0,
    page_rows: 0,
    query_page_rows: 0,
    error_code: null,
    error_message: null,
    started_at: null,
    completed_at: null,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    lease_owner: null,
    lease_expires_at: null,
    heartbeat_at: null,
    attempt_count: 0,
    max_attempts: 5,
    next_attempt_at: "2026-01-01T00:00:00Z",
    current_dataset: null,
    current_start_row: 0,
    current_stage: "queued",
    pages_processed: 0,
    published_at: null,
    failure_category: null,
    retryable: false,
    ...overrides,
  };
}

describe("buildSyncStatus", () => {
  it("requires an initial import only when there is no history at all", () => {
    expect(buildSyncStatus(null, null, null).initialImportRequired).toBe(true);
  });

  it("does not require an initial import when a job is active", () => {
    expect(buildSyncStatus(job({ status: "running" }), null, null).initialImportRequired).toBe(
      false,
    );
  });

  it("does not require an initial import once a sync has succeeded", () => {
    expect(buildSyncStatus(null, job({ status: "succeeded" }), null).initialImportRequired).toBe(
      false,
    );
  });

  /**
   * Regression: a property whose only sync ever attempted has failed (never
   * succeeded, nothing active) must show "last sync failed" with a retry
   * action, not the first-time "Import data" prompt.
   */
  it("does not require an initial import when the only history is a failure", () => {
    const status = buildSyncStatus(null, null, job({ status: "failed" }));
    expect(status.initialImportRequired).toBe(false);
    expect(status.lastFailed?.status).toBe("failed");
    expect(status.active).toBeNull();
    expect(status.lastSucceeded).toBeNull();
  });
});
