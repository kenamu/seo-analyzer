"use client";

import { ReportExplorer } from "@/components/dashboard/report-explorer";
import type { Column } from "@/components/dashboard/data-table";
import type { QueryRowDTO } from "@/types/gsc";

const columns: Column<QueryRowDTO>[] = [
  { key: "query", label: "Query", render: (row) => row.query },
  {
    key: "clicks",
    label: "Clicks",
    sortable: true,
    align: "right",
    render: (row) => row.clicks.toLocaleString(),
  },
  {
    key: "impressions",
    label: "Impressions",
    sortable: true,
    align: "right",
    render: (row) => row.impressions.toLocaleString(),
  },
  {
    key: "ctr",
    label: "CTR",
    sortable: true,
    align: "right",
    render: (row) => `${(row.ctr * 100).toFixed(1)}%`,
  },
  {
    key: "position",
    label: "Position",
    sortable: true,
    align: "right",
    render: (row) => row.position.toFixed(1),
  },
];

/**
 * Column definitions (including render functions) must live inside the
 * client boundary -- a Server Component can't pass a columns array
 * containing functions as a prop to a Client Component.
 */
export function QueriesExplorer({
  initialRows,
  initialTotalCount,
}: {
  initialRows: QueryRowDTO[];
  initialTotalCount: number;
}) {
  return (
    <ReportExplorer<QueryRowDTO>
      endpoint="/api/gsc/queries"
      columns={columns}
      searchPlaceholder="Search queries…"
      defaultSort="clicks"
      initialRows={initialRows}
      initialTotalCount={initialTotalCount}
    />
  );
}
