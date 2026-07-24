"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { SyncStatusDTO } from "@/types/gsc";

const POLL_INTERVAL_MS = 3000;
const MAX_RETRY_POLL_INTERVAL_MS = 60_000;

function formatDateTime(value: string | null): string {
  if (!value) return "Never";
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function SyncStatusBanner({
  initialStatus,
  csrfToken,
}: {
  initialStatus: SyncStatusDTO;
  csrfToken: string;
}) {
  const [status, setStatus] = useState(initialStatus);
  const [isTriggering, setIsTriggering] = useState(false);
  const [triggerError, setTriggerError] = useState<string | null>(null);
  const router = useRouter();
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isActive = status.active !== null;

  const pollStatus = useCallback(async () => {
    try {
      const response = await fetch("/api/gsc/sync-status");
      if (!response.ok) return;
      const next = (await response.json()) as SyncStatusDTO;
      setStatus(next);
      if (!next.active) router.refresh();
    } catch {
      // A later poll can recover from a transient browser/network failure.
    }
  }, [router]);

  useEffect(() => {
    if (!isActive) return;
    const retryDelay = status.active?.status === "retry_wait" && status.active.nextAttemptAt
      ? Math.max(POLL_INTERVAL_MS, new Date(status.active.nextAttemptAt).getTime() - Date.now())
      : POLL_INTERVAL_MS;
    pollTimer.current = setTimeout(
      pollStatus,
      Math.min(retryDelay, MAX_RETRY_POLL_INTERVAL_MS),
    );
    return () => {
      if (pollTimer.current) clearTimeout(pollTimer.current);
    };
  }, [isActive, pollStatus, status.active?.nextAttemptAt, status.active?.status, status]);

  async function handleTrigger() {
    setIsTriggering(true);
    setTriggerError(null);
    try {
      const response = await fetch("/api/gsc/sync", {
        method: "POST",
        headers: { "x-csrf-token": csrfToken },
      });
      const body = await response.json();
      if (!response.ok) {
        setTriggerError(body.message ?? "Something went wrong starting the sync.");
        return;
      }

      // The user request only queues durable work. Non-terminal states remain
      // active until a trusted worker publishes or permanently fails the job.
      const job = body.job as SyncStatusDTO["active"];
      if (job && ["queued", "running", "publishing", "retry_wait"].includes(job.status)) {
        setStatus((prev) => ({ ...prev, active: job, initialImportRequired: false }));
      } else if (job?.status === "succeeded") {
        setStatus((prev) => ({
          ...prev,
          active: null,
          lastSucceeded: job,
          initialImportRequired: false,
        }));
        router.refresh();
      } else if (job?.status === "failed") {
        setStatus((prev) => ({ ...prev, active: null, lastFailed: job, initialImportRequired: false }));
      }
    } catch {
      setTriggerError("Something went wrong starting the sync.");
    } finally {
      setIsTriggering(false);
    }
  }

  if (isActive) {
    const job = status.active!;
    const totalRows = job.dailyRows + job.queryRows + job.pageRows + job.queryPageRows;
    const stateMessage = job.status === "queued"
      ? "Queued for import…"
      : job.status === "publishing"
        ? "Publishing the completed snapshot…"
        : job.status === "retry_wait"
          ? `Retrying after ${formatDateTime(job.nextAttemptAt)}…`
          : `Importing ${job.currentDataset ?? "Search Console"} data…`;
    return (
      <Alert>
        <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
          <span>{stateMessage} {Math.max(totalRows, job.rowsProcessed).toLocaleString()} rows staged so far.</span>
          <Button disabled size="sm" variant="secondary">
            Syncing…
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  if (status.initialImportRequired) {
    return (
      <div className="space-y-2">
        <Alert>
          <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
            <span>No Search Console data has been imported yet.</span>
            <Button size="sm" onClick={handleTrigger} disabled={isTriggering}>
              {isTriggering ? "Starting…" : "Import data"}
            </Button>
          </AlertDescription>
        </Alert>
        {triggerError && (
          <Alert variant="destructive">
            <AlertDescription>{triggerError}</AlertDescription>
          </Alert>
        )}
      </div>
    );
  }

  const lastFailedIsMostRecent =
    status.lastFailed &&
    (!status.lastSucceeded ||
      (status.lastFailed.completedAt ?? "") > (status.lastSucceeded.completedAt ?? ""));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        {lastFailedIsMostRecent ? (
          <span className="text-destructive">
            Last sync failed: {status.lastFailed?.errorMessage}
          </span>
        ) : (
          <span className="text-muted-foreground">
            Last synced {formatDateTime(status.lastSucceeded?.completedAt ?? null)}
          </span>
        )}
        <Button size="sm" variant="outline" onClick={handleTrigger} disabled={isTriggering}>
          {isTriggering ? "Starting…" : lastFailedIsMostRecent ? "Retry sync" : "Refresh data"}
        </Button>
      </div>
      {triggerError && (
        <Alert variant="destructive">
          <AlertDescription>{triggerError}</AlertDescription>
        </Alert>
      )}
    </div>
  );
}
