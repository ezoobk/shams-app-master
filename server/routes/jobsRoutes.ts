import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { isValidUuid, txQuery } from '../db/tenantContext';
import { assertTenantFeatureInTx } from '../middleware/quotaGuard';
import { hasPagePermission } from '../middleware/pagePermission';
import { PermissionDeniedError } from '../middleware/tablePermission';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import { buildJobEnqueueRateLimiter } from '../middleware/security';
import {
  type BackgroundJobDbRow,
  type BackgroundJobRecord,
  mapBackgroundJobRow,
} from '../services/queue/jobQueueTypes';
import { enqueueReportJob } from '../services/queue/reportQueue';
import { getTenantPresignedUrl } from '../services/storage/storageService';

const MAX_ACTIVE_JOBS_PER_TENANT = 2;
const DATE_YYYY_MM_DD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

const enqueueReportSchema = z.object({
  category: z
    .enum(['financial_summary', 'sales_invoices', 'purchase_invoices', 'hr_payroll_monthly'])
    .default('financial_summary'),
  format: z.enum(['csv', 'json']).default('csv'),
  startDate: z.string().regex(DATE_YYYY_MM_DD_REGEX).optional(),
  endDate: z.string().regex(DATE_YYYY_MM_DD_REGEX).optional(),
});

async function attachPresignedDownload(
  tenantId: string,
  job: BackgroundJobRecord
): Promise<BackgroundJobRecord> {
  if (job.status !== 'completed' || !job.resultStorageKey) {
    return job;
  }
  const presigned = await getTenantPresignedUrl(
    tenantId,
    job.resultStorageKey,
    undefined,
    { downloadFilename: job.resultFilename ?? undefined }
  );
  return {
    ...job,
    downloadUrl: presigned.url,
    expiresInSeconds: presigned.expiresInSeconds,
  };
}

/** Same rule as the export panel: `reports.export`, and `view_financials` for the money and payroll summaries. */
function mayExport(req: Request, category: string): boolean {
  if (!hasPagePermission(req.user, 'reports', 'export')) return false;
  const isDocumentList = category === 'sales_invoices' || category === 'purchase_invoices';
  return isDocumentList || hasPagePermission(req.user, 'reports', 'view_financials');
}

const jobCategory = (row: BackgroundJobDbRow): string => String(mapBackgroundJobRow(row).params.category ?? '');

export function createJobsRouter(): Router {
  const router = Router();
  const enqueueLimiter = buildJobEnqueueRateLimiter();

  router.post(
    '/jobs/reports',
    enqueueLimiter,
    withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      const userId = req.user?.id ?? req.tenantContext?.userId ?? null;
      if (!tenantId || !userId || !isValidUuid(tenantId)) {
        res.status(403).json({
          success: false,
          code: 'TENANT_CONTEXT_REQUIRED',
          error: 'يتطلب هذا المسار سياق شركة فعّالاً.',
        });
        return;
      }

      const parsed = enqueueReportSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_REPORT_JOB_PARAMS',
          error: 'معاملات طلب التقرير غير صالحة.',
        });
        return;
      }

      const { category, format, startDate, endDate } = parsed.data;
      if (startDate && endDate && startDate > endDate) {
        res.status(400).json({
          success: false,
          code: 'INVALID_DATE_RANGE',
          error: 'تاريخ البداية يجب أن يسبق تاريخ النهاية أو يساويه.',
        });
        return;
      }

      if (!mayExport(req, category)) throw new PermissionDeniedError();
      if (category === 'hr_payroll_monthly') {
        await assertTenantFeatureInTx(req, 'hr');
      }

      // Serialize concurrent job submissions per tenant so the cap of 2 active jobs is atomic.
      await txQuery(`SELECT id FROM public.tenants WHERE id = $1 FOR UPDATE`, [tenantId]);

      const activeRes = await txQuery<{ active_count: number }>(
        `SELECT COUNT(*)::int AS active_count
         FROM public.background_jobs
         WHERE tenant_id = $1
           AND status IN ('queued', 'processing')`,
        [tenantId]
      );

      if ((activeRes.rows[0]?.active_count ?? 0) >= MAX_ACTIVE_JOBS_PER_TENANT) {
        res.status(429).json({
          success: false,
          code: 'JOB_CONCURRENCY_LIMIT',
          error: 'لديك بالفعل مهمتا تصدير قيد المعالجة لهذه الشركة. يرجى انتظار انتهاء إحداهما.',
        });
        return;
      }

      const insertRes = await txQuery<BackgroundJobDbRow>(
        `INSERT INTO public.background_jobs (
           tenant_id, requested_by_user_id, job_type, status, progress, params
         )
         VALUES ($1, $2, 'report.export', 'queued', 0, $3::jsonb)
         RETURNING *`,
        [tenantId, userId, JSON.stringify({ category, format, startDate, endDate })]
      );

      const created = mapBackgroundJobRow(insertRes.rows[0]);

      // CRITICAL: Enqueue only AFTER withTenantTxRoute commits the transaction!
      res.once('finish', () => {
        if (res.statusCode === 202) {
          void enqueueReportJob({
            jobId: created.id,
            tenantId,
            requestedByUserId: userId,
            params: created.params,
          }).catch(() => undefined);
        }
      });

      res.status(202).json({
        success: true,
        data: created,
      });
    })
  );

  router.get(
    '/jobs',
    withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      if (!tenantId || !isValidUuid(tenantId)) {
        res.status(403).json({
          success: false,
          code: 'TENANT_CONTEXT_REQUIRED',
          error: 'يتطلب هذا المسار سياق شركة فعّالاً.',
        });
        return;
      }

      const listRes = await txQuery<BackgroundJobDbRow>(
        `SELECT *
         FROM public.background_jobs
         WHERE tenant_id = $1
         ORDER BY created_at DESC
         LIMIT 20`,
        [tenantId]
      );

      const mapped = await Promise.all(
        listRes.rows.filter((row) => mayExport(req, jobCategory(row))).map((row) => attachPresignedDownload(tenantId, mapBackgroundJobRow(row)))
      );

      res.json({
        success: true,
        data: mapped,
      });
    })
  );

  router.get(
    '/jobs/:id',
    withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      if (!tenantId || !isValidUuid(tenantId)) {
        res.status(403).json({
          success: false,
          code: 'TENANT_CONTEXT_REQUIRED',
          error: 'يتطلب هذا المسار سياق شركة فعّالاً.',
        });
        return;
      }

      const rawId = typeof req.params.id === 'string' ? req.params.id.trim() : '';
      if (!isValidUuid(rawId)) {
        res.status(404).json({
          success: false,
          code: 'JOB_NOT_FOUND',
          error: 'مهمة التصدير غير موجودة.',
        });
        return;
      }

      const jobRes = await txQuery<BackgroundJobDbRow>(
        `SELECT *
         FROM public.background_jobs
         WHERE id = $1 AND tenant_id = $2`,
        [rawId, tenantId]
      );

      if (jobRes.rows.length === 0 || !mayExport(req, jobCategory(jobRes.rows[0]))) {
        res.status(404).json({
          success: false,
          code: 'JOB_NOT_FOUND',
          error: 'مهمة التصدير غير موجودة أو لا تتبع هذه الشركة.',
        });
        return;
      }

      const hydrated = await attachPresignedDownload(tenantId, mapBackgroundJobRow(jobRes.rows[0]));
      res.json({
        success: true,
        data: hydrated,
      });
    })
  );

  return router;
}
