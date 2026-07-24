export type SyncJobStatus =
  | "queued"
  | "running"
  | "publishing"
  | "retry_wait"
  | "succeeded"
  | "failed"
  | "cancelled";

export type SyncJobDTO = {
  id: string;
  status: SyncJobStatus;
  syncType: string;
  requestedStartDate: string;
  requestedEndDate: string;
  actualStartDate: string | null;
  actualEndDate: string | null;
  rowsProcessed: number;
  dailyRows: number;
  queryRows: number;
  pageRows: number;
  queryPageRows: number;
  errorCode: string | null;
  errorMessage: string | null;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  currentDataset: string | null;
  currentStartRow: number;
  currentStage: string;
  pagesProcessed: number;
  heartbeatAt: string | null;
  nextAttemptAt: string | null;
  attemptCount: number;
  maxAttempts: number;
  publishedAt: string | null;
  retryable: boolean;
};

export type SyncStatusDTO = {
  active: SyncJobDTO | null;
  lastSucceeded: SyncJobDTO | null;
  lastFailed: SyncJobDTO | null;
  initialImportRequired: boolean;
};

export type MetricComparisonDTO = {
  current: number;
  previous: number;
  absoluteChange: number | null;
  percentChange: number | null;
};

export type OverviewDTO = {
  clicks: MetricComparisonDTO;
  impressions: MetricComparisonDTO;
  ctr: MetricComparisonDTO;
  position: MetricComparisonDTO;
  currentPeriod: { start: string; end: string };
  comparisonPeriod: { start: string; end: string };
};

export type TrendPointDTO = {
  date: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};

export type TrendsDTO = {
  points: TrendPointDTO[];
  currentPeriodStart: string;
  currentPeriodEnd: string;
  comparisonPeriodStart: string;
  comparisonPeriodEnd: string;
};

export type QueryRowDTO = {
  query: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};

export type PageRowDTO = {
  page: string;
  clicks: number;
  impressions: number;
  ctr: number;
  position: number;
};

export type ReportDTO<Row> = {
  rows: Row[];
  page: number;
  pageSize: number;
  totalCount: number;
};
