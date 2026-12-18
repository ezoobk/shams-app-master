import { Router, type Request, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { hasPagePermission } from '../middleware/pagePermission';
import { withSuperAdminContext, withTenantTxRoute, wrapAsyncHandler } from '../middleware/routeHelpers';
import {
  adminDeleteRequestInTx,
  adminSetFrozenInTx,
  countNewOffersInTx,
  createRequestInTx,
  decideOfferInTx,
  deleteRequestInTx,
  listAllRequestsInTx,
  listOffersInTx,
  listOwnRequestsInTx,
  listPublicRequests,
  submitPublicOffer,
  updateRequestInTx,
} from '../services/purchaseRequestService';
import { PURCHASE_REQUEST_LIMITS as L } from '../../src/config/purchaseRequests';

const text = (max: number, label: string) => z.string().trim().max(max, `${label}: الحد الأقصى ${max} حرفاً.`).default('');

const requestSchema = z.object({
  item: z.string().trim().min(2, 'اكتب الصنف المطلوب.').max(L.item, `الصنف: الحد الأقصى ${L.item} حرفاً.`),
  quantity: z.coerce.number().positive('الكمية يجب أن تكون أكبر من صفر.').max(1e9),
  unit: text(L.unit, 'الوحدة'),
  city: text(L.city, 'المدينة'),
  deadline: z.string().trim(),
  note: text(L.note, 'الملاحظات'),
  contactName: text(L.contactName, 'اسم المسؤول'),
  contactPhone: text(L.contactPhone, 'الهاتف'),
  contactWhatsapp: text(L.contactWhatsapp, 'واتساب'),
  contactEmail: z
    .union([z.literal(''), z.string().trim().max(L.contactEmail).email('البريد الإلكتروني غير صحيح.')])
    .default(''),
  publish: z.boolean().optional(),
});

const offerSchema = z.object({
  supplierName: z.string().trim().min(2, 'اكتب اسمك.').max(L.supplierName),
  supplierCompany: text(L.supplierCompany, 'اسم الشركة'),
  supplierPhone: z.string().trim().min(6, 'اكتب رقم هاتف صحيح.').max(L.supplierPhone),
  price: z.union([z.null(), z.coerce.number().min(0, 'السعر لا يكون سالباً.').max(1e12)]).default(null),
  note: text(L.offerNote, 'الملاحظات'),
  website: z.string().optional(),
});

const freezeSchema = z.object({ frozen: z.boolean(), reason: z.string().trim().max(L.freezeReason).default('') });
const deleteSchema = z.object({ reason: z.string().trim().max(L.freezeReason).default('') });
const decisionSchema = z.object({ decision: z.enum(['accepted', 'rejected']) });

function denied(res: Response, action: string): void {
  res.status(403).json({ success: false, code: 'PERMISSION_DENIED', error: `ليست لديك صلاحية ${action} في «طلبات الشراء العامة».` });
}

function badInput(res: Response, err: z.ZodError): void {
  res.status(400).json({ success: false, code: 'INVALID_INPUT', error: err.issues[0]?.message || 'بيانات غير صالحة.' });
}

const tenantOf = (req: Request): string => {
  const id = req.tenantContext?.tenantId;
  if (!id) throw Object.assign(new Error('سياق الشركة مطلوب.'), { statusCode: 403 });
  return id;
};

/** Company side, mounted at `/api/purchase-requests` behind the purchases module. */
export function createTenantPurchaseRequestRouter(): Router {
  const router = Router();

  router.get(
    '/',
    ...withTenantTxRoute(async (req, res) => {
      if (!hasPagePermission(req.user, 'publicRequests', 'view')) return denied(res, 'العرض');
      res.json({ success: true, data: await listOwnRequestsInTx(tenantOf(req)) });
    })
  );

  router.get(
    '/new-offers-count',
    ...withTenantTxRoute(async (req, res) => {
      if (!hasPagePermission(req.user, 'publicRequests', 'view')) {
        res.json({ success: true, data: { count: 0 } });
        return;
      }
      res.set('Cache-Control', 'no-store');
      res.json({ success: true, data: { count: await countNewOffersInTx(tenantOf(req)) } });
    })
  );

  router.post(
    '/',
    ...withTenantTxRoute(async (req, res) => {
      if (!hasPagePermission(req.user, 'publicRequests', 'create')) return denied(res, 'الإضافة');
      const parsed = requestSchema.safeParse(req.body ?? {});
      if (!parsed.success) return badInput(res, parsed.error);
      const { publish: _ignored, ...input } = parsed.data;
      const created = await createRequestInTx(tenantOf(req), req.user?.username || '', input);
      res.status(201).json({ success: true, data: created });
    })
  );

  router.put(
    '/:id',
    ...withTenantTxRoute(async (req, res) => {
      if (!hasPagePermission(req.user, 'publicRequests', 'edit')) return denied(res, 'التعديل');
      const parsed = requestSchema.safeParse(req.body ?? {});
      if (!parsed.success) return badInput(res, parsed.error);
      const { publish, ...input } = parsed.data;
      res.json({ success: true, data: await updateRequestInTx(tenantOf(req), String(req.params.id), input, publish) });
    })
  );

  router.delete(
    '/:id',
    ...withTenantTxRoute(async (req, res) => {
      if (!hasPagePermission(req.user, 'publicRequests', 'delete')) return denied(res, 'الحذف');
      await deleteRequestInTx(tenantOf(req), String(req.params.id));
      res.json({ success: true });
    })
  );

  router.get(
    '/:id/offers',
    ...withTenantTxRoute(async (req, res) => {
      if (!hasPagePermission(req.user, 'publicRequests', 'view')) return denied(res, 'العرض');
      res.set('Cache-Control', 'no-store');
      res.json({ success: true, data: await listOffersInTx(tenantOf(req), String(req.params.id)) });
    })
  );

  router.post(
    '/:id/offers/:offerId/decision',
    ...withTenantTxRoute(async (req, res) => {
      if (!hasPagePermission(req.user, 'publicRequests', 'edit')) return denied(res, 'التعديل');
      const parsed = decisionSchema.safeParse(req.body ?? {});
      if (!parsed.success) return badInput(res, parsed.error);
      const updated = await decideOfferInTx(tenantOf(req), String(req.params.id), String(req.params.offerId), parsed.data.decision);
      res.json({ success: true, data: updated });
    })
  );

  return router;
}

function buildOfferRateLimiter() {
  const max = Number.parseInt(process.env.PUBLIC_OFFER_RATE_LIMIT_MAX || '10', 10);
  return rateLimit({
    windowMs: 10 * 60 * 1000,
    max: Number.isFinite(max) && max > 0 ? max : 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: { success: false, code: 'RATE_LIMITED', error: 'أرسلت عروضاً كثيرة في وقت قصير. حاول بعد قليل.' },
  });
}

/** Public page and offer form (no sign-in), plus the super-admin controls. Mounted at `/api`. */
export function createPublicPurchaseRequestRouter(): Router {
  const router = Router();

  router.get(
    '/public/purchase-requests',
    wrapAsyncHandler(async (_req: Request, res: Response) => {
      res.set('Cache-Control', 'public, max-age=30');
      res.json({ success: true, data: await listPublicRequests() });
    })
  );

  router.post(
    '/public/purchase-requests/:id/offers',
    buildOfferRateLimiter(),
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const parsed = offerSchema.safeParse(req.body ?? {});
      if (!parsed.success) return badInput(res, parsed.error);
      // Hidden field filled: an automated sender. Answer as if accepted and keep nothing.
      if (parsed.data.website && parsed.data.website.trim()) {
        res.status(201).json({ success: true });
        return;
      }
      await submitPublicOffer(String(req.params.id), parsed.data, req.ip);
      res.status(201).json({ success: true });
    })
  );

  router.get(
    '/admin/purchase-requests',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 80) : '';
      const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : '';
      res.set('Cache-Control', 'no-store');
      res.json({ success: true, data: await listAllRequestsInTx({ search, tenantId }) });
    })
  );

  router.post(
    '/admin/purchase-requests/:id/freeze',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const parsed = freezeSchema.safeParse(req.body ?? {});
      if (!parsed.success) return badInput(res, parsed.error);
      await adminSetFrozenInTx(String(req.params.id), parsed.data.frozen, parsed.data.reason, {
        actorUserId: req.user?.id || 'super_admin',
        actorUsername: req.user?.username || 'super_admin',
      });
      res.json({ success: true });
    })
  );

  router.post(
    '/admin/purchase-requests/:id/delete',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const parsed = deleteSchema.safeParse(req.body ?? {});
      if (!parsed.success) return badInput(res, parsed.error);
      await adminDeleteRequestInTx(String(req.params.id), parsed.data.reason, {
        actorUserId: req.user?.id || 'super_admin',
        actorUsername: req.user?.username || 'super_admin',
      });
      res.json({ success: true });
    })
  );

  return router;
}
