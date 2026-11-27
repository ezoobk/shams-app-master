import { getPool } from '../../db/pool';
import { runInTenantTransaction, txQuery } from '../../db/tenantContext';
import { QuotaGuardError } from '../../middleware/quotaGuard';
import { notifyTenantEvent } from '../../routes/eventsRoutes';
import { uploadServerExportBuffer } from '../storage/storageService';
import {
  type BackgroundJobDbRow,
  type BackgroundJobRecord,
  type EnqueueReportJobInput,
  mapBackgroundJobRow,
} from './jobQueueTypes';
import { buildReportArtifactInTx } from './reportBuilders';

export class NonRetryableJobError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NonRetryableJobError';
  }
}

export function isNonRetryableJobError(err: unknown): boolean {
  return err instanceof QuotaGuardError || err instanceof NonRetryableJobError;
}

/**
 * Removes stack traces, host file paths, and newlines from user-facing job error messages.
 */
export function sanitizeJobErrorMessage(err: unknown): string {
  if (err instanceof QuotaGuardError || err instanceof NonRetryableJobError) {
    return err.message;
  }
  if (err instanceof Error) {
    const firstLine = (err.message || '').split(/\r?\n/)[0].trim();
    if (!firstLine) return 'تعذر إكمال معالجة التقرير المطلوب.';
    if (/(\bat\s+\S+\s*\(|[A-Za-z]:\\|\/server\/|\/app\/|node_modules)/i.test(firstLine)) {
      return 'تعذر إكمال معالجة التقرير بسبب خطأ داخلي في الخادم.';
    }
    return firstLine.slice(0, 240);
  }
  return 'تعذر إكمال معالجة التقرير المطلوب.';
}

async function withTenantTx<T>(
  tenantId: string,
  userId: string,
  fn: () => Promise<T>
): Promise<T> {
  return runInTenantTransaction(async () => fn(), {
    pool: getPool(),
    context: {
      tenantId,
      isSuperAdmin: false,
      userId,
      role: 'worker',
    },
  });
}

function escapeCsvCell(raw: string | number | boolean | null | undefined): string {
  if (raw === null || raw === undefined) return '""';
  let str = String(raw);
  // Neutralize Excel CSV formula injection while preserving valid negative numbers like -15.500
  if (/^[=+@\t\r]/.test(str) || /^-(?![0-9.])/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

function buildUtf8BomCsv(
  headers: string[],
  rows: Array<Array<string | number | boolean | null | undefined>>
): Buffer {
  const lines = [
    headers.map((h) => escapeCsvCell(h)).join(','),
    ...rows.map((r) => r.map((cell) => escapeCsvCell(cell)).join(',')),
  ];
  return Buffer.from(`\uFEFF${lines.join('\r\n')}`, 'utf8');
}

export interface ProcessReportJobOptions {
  attemptNumber?: number;
  maxAttempts?: number;
}

export async function processReportJob(
  input: EnqueueReportJobInput,
  options: ProcessReportJobOptions = {}
): Promise<BackgroundJobRecord> {
  const attemptNumber = options.attemptNumber ?? 1;
  const maxAttempts = options.maxAttempts ?? 1;

  try {
    const processingJob = await withTenantTx(input.tenantId, input.requestedByUserId, async () => {
      const upd = await txQuery<BackgroundJobDbRow>(
        `UPDATE public.background_jobs
         SET status = 'processing',
             progress = 15,
             attempts = GREATEST(attempts, $2),
             started_at = COALESCE(started_at, NOW()),
             error_message = NULL
         WHERE id = $1 AND tenant_id = $3
         RETURNING *`,
        [input.jobId, attemptNumber, input.tenantId]
      );
      if (upd.rows.length === 0) {
        throw new NonRetryableJobError('مهمة التصدير غير موجودة.');
      }
      return mapBackgroundJobRow(upd.rows[0]);
    });

    notifyTenantEvent(input.tenantId, {
      type: 'job:updated',
      job: processingJob,
    });

    const artifact = await withTenantTx(input.tenantId, input.requestedByUserId, async () =>
      buildReportArtifactInTx(input.tenantId, input.params)
    );

    const isJson = input.params.format === 'json';
    const ext = isJson ? 'json' : 'csv';
    const mimeType = isJson ? 'application/json' : 'text/csv; charset=utf-8';
    const buffer = isJson
      ? Buffer.from(
          JSON.stringify(
            {
              generatedAt: new Date().toISOString(),
              category: input.params.category,
              startDate: input.params.startDate ?? null,
              endDate: input.params.endDate ?? null,
              rowCount: artifact.jsonRows.length,
              rows: artifact.jsonRows,
            },
            null,
            2
          ),
          'utf8'
        )
      : buildUtf8BomCsv(artifact.headers, artifact.csvRows);

    const dateTag = input.params.endDate || new Date().toISOString().slice(0, 10);
    const uploaded = await uploadServerExportBuffer(
      input.tenantId,
      input.jobId,
      ext,
      mimeType,
      buffer,
      `${artifact.filenamePrefix}-${dateTag}.${ext}`
    );

    const completedJob = await withTenantTx(input.tenantId, input.requestedByUserId, async () => {
      const done = await txQuery<BackgroundJobDbRow>(
        `UPDATE public.background_jobs
         SET status = 'completed',
             progress = 100,
             result_storage_key = $2,
             result_filename = $3,
             result_mime_type = $4,
             error_message = NULL,
             completed_at = NOW()
         WHERE id = $1 AND tenant_id = $5
         RETURNING *`,
        [input.jobId, uploaded.storageKey, uploaded.filename, uploaded.mimeType, input.tenantId]
      );
      if (done.rows.length === 0) {
        throw new NonRetryableJobError('تعذر حفظ نتيجة مهمة التصدير.');
      }
      return mapBackgroundJobRow(done.rows[0]);
    });

    notifyTenantEvent(input.tenantId, {
      type: 'job:updated',
      job: completedJob,
    });

    return completedJob;
  } catch (err) {
    const safeMsg = sanitizeJobErrorMessage(err);
    const terminal = isNonRetryableJobError(err) || attemptNumber >= maxAttempts;

    const updated = await withTenantTx(input.tenantId, input.requestedByUserId, async () => {
      const failRes = await txQuery<BackgroundJobDbRow>(
        `UPDATE public.background_jobs
         SET status = $2,
             progress = 0,
             error_message = $3,
             completed_at = CASE WHEN $4::boolean THEN NOW() ELSE NULL END
         WHERE id = $1 AND tenant_id = $5
         RETURNING *`,
        [input.jobId, terminal ? 'failed' : 'queued', safeMsg, terminal, input.tenantId]
      );
      return failRes.rows[0] ? mapBackgroundJobRow(failRes.rows[0]) : null;
    }).catch(() => null);

    if (updated && terminal) {
      notifyTenantEvent(input.tenantId, {
        type: 'job:updated',
        job: updated,
      });
    }

    throw err;
  }
}
