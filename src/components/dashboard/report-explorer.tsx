"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DataTable, type Column } from "@/components/dashboard/data-table";
import { REPORT_DEFAULT_DIRECTION, REPORT_PAGE_SIZE } from "@/lib/gsc/report-defaults";

const PAGE_SIZE = REPORT_PAGE_SIZE;
const SEARCH_DEBOUNCE_MS = 300;

type LoadParams = { page: number; sort: string; direction: "asc" | "desc"; search: string };

/**
 * Every reload is triggered from an actual event (a click, or a debounce
 * timer callback) rather than a useEffect watching state -- keeps this
 * compliant with react-hooks/set-state-in-effect while still supporting
 * search-as-you-type, sortable columns, and pagination.
 */
export function ReportExplorer<Row>({
  endpoint,
  columns,
  searchPlaceholder,
  defaultSort = "clicks",
  initialRows,
  initialTotalCount,
}: {
  endpoint: string;
  columns: Column<Row>[];
  searchPlaceholder: string;
  defaultSort?: string;
  initialRows: Row[];
  initialTotalCount: number;
}) {
  const [page, setPage] = useState(1);
  const [sort, setSort] = useState(defaultSort);
  const [direction, setDirection] = useState<"asc" | "desc">(REPORT_DEFAULT_DIRECTION);
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState<Row[]>(initialRows);
  const [totalCount, setTotalCount] = useState(initialTotalCount);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSequence = useRef(0);

  useEffect(() => () => {
    if (searchTimer.current) clearTimeout(searchTimer.current);
  }, []);

  const load = useCallback(
    async (params: LoadParams) => {
      setIsLoading(true);
      setError(null);
      const sequence = ++requestSequence.current;
      const query = new URLSearchParams({
        page: String(params.page),
        pageSize: String(PAGE_SIZE),
        sort: params.sort,
        direction: params.direction,
        search: params.search,
      });

      try {
        const response = await fetch(`${endpoint}?${query.toString()}`);
        if (!response.ok) {
          setError("Failed to load data. Please try again.");
          return;
        }
        const body = await response.json();
        if (sequence !== requestSequence.current) return;
        setRows(body.rows);
        setTotalCount(body.totalCount);
      } catch {
        if (sequence === requestSequence.current) setError("Failed to load data. Please try again.");
      } finally {
        if (sequence === requestSequence.current) setIsLoading(false);
      }
    },
    [endpoint],
  );

  function handleSortChange(key: string) {
    const nextDirection = key === sort ? (direction === "asc" ? "desc" : "asc") : "desc";
    setSort(key);
    setDirection(nextDirection);
    setPage(1);
    load({ page: 1, sort: key, direction: nextDirection, search });
  }

  function handlePageChange(nextPage: number) {
    setPage(nextPage);
    load({ page: nextPage, sort, direction, search });
  }

  function handleSearchChange(value: string) {
    setSearch(value);
    if (searchTimer.current) clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => {
      setPage(1);
      load({ page: 1, sort, direction, search: value });
    }, SEARCH_DEBOUNCE_MS);
  }

  return (
    <DataTable
      columns={columns}
      rows={rows}
      isLoading={isLoading}
      error={error}
      page={page}
      pageSize={PAGE_SIZE}
      totalCount={totalCount}
      sort={sort}
      direction={direction}
      onSortChange={handleSortChange}
      onPageChange={handlePageChange}
      searchValue={search}
      onSearchChange={handleSearchChange}
      searchPlaceholder={searchPlaceholder}
    />
  );
}
