import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { resolveSyncTarget } from "@/lib/gsc/property-resolver";
import { listSyncHistory, toSyncJobDTO } from "@/lib/gsc/sync-jobs-repo";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import type { SyncJobStatus } from "@/types/gsc";

export const metadata: Metadata = { title: "Sync history · SEO Analyzer" };

const PAGE_SIZE = 20;

const STATUS_VARIANT: Record<SyncJobStatus, "default" | "secondary" | "destructive"> = {
  succeeded: "default",
  failed: "destructive",
  running: "secondary",
  queued: "secondary",
  publishing: "secondary",
  retry_wait: "secondary",
  cancelled: "destructive",
};

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default async function SyncHistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  if (!userId) redirect("/login");

  const { page: pageParam } = await searchParams;
  const page = Math.max(1, Number.parseInt(pageParam ?? "1", 10) || 1);

  const target = await resolveSyncTarget(userId);

  const { jobs, total } = target
    ? await listSyncHistory(target.propertyId, { page, pageSize: PAGE_SIZE })
    : { jobs: [], total: 0 };
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const history = jobs.map(toSyncJobDTO);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sync history</h1>
        <p className="text-muted-foreground">Every Search Console import for the selected property.</p>
      </div>

      {!target ? (
        <p className="text-sm text-muted-foreground">Select a property to see its sync history.</p>
      ) : history.length === 0 ? (
        <p className="text-sm text-muted-foreground">No syncs have run yet for this property.</p>
      ) : (
        <>
          <div className="overflow-x-auto rounded-md border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/40 text-left text-xs font-medium text-muted-foreground">
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Type</th>
                  <th className="px-3 py-2">Date range</th>
                  <th className="px-3 py-2 text-right">Rows</th>
                  <th className="px-3 py-2">Started</th>
                  <th className="px-3 py-2">Completed</th>
                </tr>
              </thead>
              <tbody>
                {history.map((job) => (
                  <tr key={job.id} className="border-b align-top last:border-0">
                    <td className="px-3 py-2">
                      <Badge variant={STATUS_VARIANT[job.status]}>{job.status}</Badge>
                      {job.status === "failed" && job.errorMessage && (
                        <p className="mt-1 max-w-xs text-xs text-destructive">{job.errorMessage}</p>
                      )}
                    </td>
                    <td className="px-3 py-2">{job.syncType}</td>
                    <td className="px-3 py-2">
                      {job.actualStartDate ?? job.requestedStartDate} to{" "}
                      {job.actualEndDate ?? job.requestedEndDate}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {job.rowsProcessed.toLocaleString()}
                    </td>
                    <td className="px-3 py-2">{formatDateTime(job.startedAt)}</td>
                    <td className="px-3 py-2">{formatDateTime(job.completedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Link
                href={`/dashboard/settings/sync-history?page=${page - 1}`}
                aria-disabled={page <= 1}
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: page <= 1 ? "pointer-events-none opacity-50" : undefined,
                })}
              >
                Previous
              </Link>
              <Link
                href={`/dashboard/settings/sync-history?page=${page + 1}`}
                aria-disabled={page >= totalPages}
                className={buttonVariants({
                  variant: "outline",
                  size: "sm",
                  className: page >= totalPages ? "pointer-events-none opacity-50" : undefined,
                })}
              >
                Next
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
