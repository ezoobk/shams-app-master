export type ReportJobCategory =
  | 'financial_summary'
  | 'sales_invoices'
  | 'purchase_invoices'
  | 'hr_payroll_monthly';

export type ReportExportFormat = 'csv' | 'json';

export type BackgroundJobStatus = 'queued' | 'processing' | 'completed' | 'failed';

export type JobQueueDriverName = 'bullmq' | 'in_process';

export interface ReportJobParams {
  category: ReportJobCategory;
  format: ReportExportFormat;
  startDate?: string;
  endDate?: string;
}

export interface BackgroundJobRecord {
  id: string;
  tenantId: string;
  requestedByUserId: string;
  jobType: string;
  status: BackgroundJobStatus;
  progress: number;
  params: ReportJobParams;
  resultStorageKey: string | null;
  resultFilename: string | null;
  resultMimeType: string | null;
  errorMessage: string | null;
  attempts: number;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  downloadUrl?: string;
  expiresInSeconds?: number;
}

export interface EnqueueReportJobInput {
  jobId: string;
  tenantId: string;
  requestedByUserId: string;
  params: ReportJobParams;
}

export interface EnqueueNotificationJobInput {
  logId: string;
  tenantId: string;
  requestedByUserId: string;
}

export interface JobQueueDriver {
  readonly driverName: JobQueueDriverName;
  enqueueReportJob(input: EnqueueReportJobInput): Promise<void>;
  enqueueNotificationJob(input: EnqueueNotificationJobInput): Promise<void>;
  flush(): Promise<void>;
  close(): Promise<void>;
}

export interface BackgroundJobDbRow {
  id: string;
  tenant_id: string;
  requested_by_user_id: string;
  job_type: string;
  status: BackgroundJobStatus;
  progress: number;
  params: unknown;
  result_storage_key: string | null;
  result_filename: string | null;
  result_mime_type: string | null;
  error_message: string | null;
  attempts: number;
  created_at: Date | string;
  started_at: Date | string | null;
  completed_at: Date | string | null;
}

function normalizeIso(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  return value instanceof Date ? value.toISOString() : String(value);
}

function parseReportParams(raw: unknown): ReportJobParams {
  const rec = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  const categoryRaw = typeof rec.category === 'string' ? rec.category : 'financial_summary';
  const category: ReportJobCategory =
    categoryRaw === 'sales_invoices' ||
    categoryRaw === 'purchase_invoices' ||
    categoryRaw === 'hr_payroll_monthly'
      ? categoryRaw
      : 'financial_summary';
  const format: ReportExportFormat = rec.format === 'json' ? 'json' : 'csv';
  const startDate = typeof rec.startDate === 'string' && rec.startDate ? rec.startDate : undefined;
  const endDate = typeof rec.endDate === 'string' && rec.endDate ? rec.endDate : undefined;
  return { category, format, startDate, endDate };
}

/** Maps a PostgreSQL `background_jobs` row into API/SSE camelCase format cleanly. */
export function mapBackgroundJobRow(row: BackgroundJobDbRow): BackgroundJobRecord {
  return {
    id: row.id,
    tenantId: row.tenant_id,
    requestedByUserId: row.requested_by_user_id,
    jobType: row.job_type,
    status: row.status,
    progress: Number(row.progress ?? 0),
    params: parseReportParams(row.params),
    resultStorageKey: row.result_storage_key,
    resultFilename: row.result_filename,
    resultMimeType: row.result_mime_type,
    errorMessage: row.error_message,
    attempts: Number(row.attempts ?? 0),
    createdAt: normalizeIso(row.created_at) ?? new Date().toISOString(),
    startedAt: normalizeIso(row.started_at),
    completedAt: normalizeIso(row.completed_at),
  };
}
