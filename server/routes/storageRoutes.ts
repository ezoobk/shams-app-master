import path from 'node:path';
import express, { Router, type Request, type Response } from 'express';
import { tenantContextMiddleware } from '../middleware/tenantTransaction';
import { wrapAsyncHandler } from '../middleware/routeHelpers';
import { LocalStorageDriver } from '../services/storage/localStorageDriver';
import {
  getStorageDriver,
  getTenantPresignedUrl,
  uploadBase64DataUrl,
  uploadTenantFileBuffer,
} from '../services/storage/storageService';
import {
  assertTenantKeyOwnership,
  TenantStorageError,
} from '../services/storage/storageTypes';

/**
 * Storage routes (`POST /api/storage/upload`, `GET /api/storage/presign`, `GET /api/storage/signed`)
 * enforcing strict tenant key isolation (`tenants/{tenantId}/...`), Magic Bytes checks, `10MB` limit,
 * timing-safe HMAC verification, and strict anti-XSS response headers (`nosniff`, `default-src 'none'`).
 */
export function createStorageRouter(): Router {
  const router = Router();

  router.get(
    '/storage/signed',
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const driver = getStorageDriver();
      if (!(driver instanceof LocalStorageDriver)) {
        res.status(404).json({ success: false, error: 'نقطة التحميل المحلية غير مفعلة مع S3' });
        return;
      }

      const key = typeof req.query.key === 'string' ? req.query.key : '';
      const exp = typeof req.query.exp === 'string' ? req.query.exp : '';
      const sig = typeof req.query.sig === 'string' ? req.query.sig : '';

      const verifiedKey = driver.verifySignedQuery(key, exp, sig);
      const file = await driver.getObjectBuffer(verifiedKey);
      if (!file) {
        res.status(404).json({ success: false, error: 'الملف غير موجود' });
        return;
      }

      const isServerExport = /^tenants\/[0-9a-f-]{36}\/exports\//i.test(verifiedKey);
      const requestedDl = typeof req.query.dl === 'string' ? req.query.dl : path.posix.basename(verifiedKey);
      const safeName = requestedDl.replace(/[^A-Za-z0-9._-]/g, '_') || 'export.bin';

      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Content-Security-Policy', "default-src 'none'");
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.setHeader('Content-Type', file.mimeType);
      res.setHeader('Cache-Control', 'private, max-age=300');
      res.setHeader('Content-Disposition', isServerExport ? `attachment; filename="${safeName}"` : 'inline');
      res.send(file.body);
    })
  );

  router.get(
    '/storage/presign',
    tenantContextMiddleware,
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId;
      if (!tenantId) {
        throw new TenantStorageError('سياق المستأجر مطلوب لتوقيع رابط الملف (403 Forbidden).', 403);
      }
      const key = typeof req.query.key === 'string' ? req.query.key : '';
      const cleanKey = assertTenantKeyOwnership(tenantId, key);
      const presigned = await getTenantPresignedUrl(tenantId, cleanKey);
      res.json({ success: true, data: presigned });
    })
  );

  router.post(
    '/storage/upload',
    tenantContextMiddleware,
    express.raw({
      type: (req) => {
        const ct = (req.headers['content-type'] || '').toLowerCase();
        return !ct.includes('application/json');
      },
      limit: '11mb',
    }),
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId;
      if (!tenantId) {
        throw new TenantStorageError('سياق المستأجر مطلوب لرفع الملفات (403 Forbidden).', 403);
      }

      const headerCategory = req.headers['x-file-category'];
      const queryCategory = typeof req.query.category === 'string' ? req.query.category : undefined;
      const category =
        (Array.isArray(headerCategory) ? headerCategory[0] : headerCategory) || queryCategory || 'attachments';

      if (Buffer.isBuffer(req.body)) {
        const contentType = req.headers['content-type'];
        const uploaded = await uploadTenantFileBuffer(tenantId, category, req.body, contentType);
        res.json({ success: true, data: uploaded });
        return;
      }

      const jsonBody = (req.body ?? {}) as Record<string, unknown>;
      const dataUrl = typeof jsonBody.dataUrl === 'string' ? jsonBody.dataUrl : '';
      const jsonCategory = typeof jsonBody.category === 'string' ? jsonBody.category : category;
      if (!dataUrl) {
        throw new TenantStorageError('محتوى الملف مطلوب لعملية الرفع.', 400);
      }

      const uploaded = await uploadBase64DataUrl(tenantId, jsonCategory, dataUrl);
      res.json({ success: true, data: uploaded });
    })
  );

  return router;
}
