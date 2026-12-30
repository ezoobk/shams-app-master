import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { lineUnit, MAX_OPEN_ORDER_LINES, OPEN_ORDER_LINE_KINDS, openOrderDatesProblem } from '../../src/config/openWorkOrder';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import { requirePagePermission } from '../middleware/pagePermission';
import { assertTenantFeatureInTx } from '../middleware/quotaGuard';
import {
  addOpenWorkOrderPaymentInTx,
  closeOpenWorkOrderInTx,
  createOpenWorkOrderInTx,
  deleteOpenWorkOrderInTx,
  getOpenWorkOrderInTx,
  listOpenWorkOrdersInTx,
  updateOpenWorkOrderInTx,
} from '../services/openWorkOrderService';
import { scheduleTenantChangeBroadcast } from './eventsRoutes';

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'صيغة التاريخ غير صحيحة');
const optionalDate = z.union([dateSchema, z.literal('')]).optional().nullable().transform((v) => v || null);

const lineSchema = z.object({
  id: z.string().trim().min(1).max(60),
  date: z.union([dateSchema, z.literal('')]).default(''),
  kind: z.enum(OPEN_ORDER_LINE_KINDS),
  desc: z.string().trim().max(300).default(''),
  qty: z.coerce.number().min(0).max(1_000_000),
  unit: z.string().trim().max(30, 'الوحدة طويلة جداً').optional().nullable().transform(lineUnit),
  unitCost: z.coerce.number().min(-1_000_000_000).max(1_000_000_000),
  materialId: z.string().trim().max(120).optional(),
});

const orderSchema = z.object({
  title: z.string().trim().min(1, 'يرجى إدخال وصف العمل').max(200),
  customerId: z.string().trim().min(1, 'يرجى اختيار العميل').max(120),
  site: z.string().trim().max(200).optional().nullable(),
  startDate: optionalDate,
  deliveryDate: optionalDate,
  notes: z.string().trim().max(2000).optional().nullable(),
  markupPercent: z.coerce.number().min(0, 'النسبة لا تكون سالبة').max(1000).default(20),
  budget: z.number().min(0, 'الميزانية لا تكون سالبة').max(1_000_000_000).optional().nullable().transform((v) => v ?? null),
  warehouseId: z.string().trim().max(60).optional().nullable(),
  lines: z.array(lineSchema).max(MAX_OPEN_ORDER_LINES, 'عدد البنود كبير جداً').default([]),
}).superRefine((o, ctx) => {
  const problem = openOrderDatesProblem(o.startDate, o.deliveryDate);
  if (problem) ctx.addIssue({ code: 'custom', path: ['deliveryDate'], message: problem });
});

const paymentSchema = z.object({
  amount: z.coerce.number().positive('مبلغ الدفعة يجب أن يكون أكبر من صفر').max(1_000_000_000),
  method: z.enum(['cash', 'bank_transfer', 'cheque', 'card', 'other']).default('cash'),
  reference: z.string().trim().max(120).optional().nullable(),
  date: dateSchema.optional().nullable(),
  notes: z.string().trim().max(300).optional().nullable(),
});

function badRequest(res: Response, code: string, issues: z.core.$ZodIssue[]): void {
  res.status(400).json({ success: false, code, error: issues[0]?.message || 'البيانات غير صالحة.' });
}

const userName = (req: Request): string =>
  req.user?.displayName || req.user?.username || String(req.user?.id ?? 'user');

/**
 * Open work orders (`/api/open-work-orders`, mounted behind the work_orders module). Uses the `workOrders`
 * page permissions; taking a receipt also needs `payments.create`, closing also needs `invoices.create`.
 */
export function createOpenWorkOrderRouter(): Router {
  const router = Router();

  router.get(
    '/',
    requirePagePermission('workOrders', 'view'),
    ...withTenantTxRoute(async (_req: Request, res: Response) => {
      res.json({ success: true, data: await listOpenWorkOrdersInTx() });
    })
  );

  router.get(
    '/:id',
    requirePagePermission('workOrders', 'view'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      res.json({ success: true, data: await getOpenWorkOrderInTx(String(req.params.id)) });
    })
  );

  router.post(
    '/',
    requirePagePermission('workOrders', 'create'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const parsed = orderSchema.safeParse(req.body ?? {});
      if (!parsed.success) return badRequest(res, 'INVALID_OPEN_ORDER_INPUT', parsed.error.issues);
      const { order, stockChanged } = await createOpenWorkOrderInTx({
        tenantId: req.tenantContext?.tenantId ?? '',
        createdBy: userName(req),
        order: parsed.data,
      });
      if (stockChanged) scheduleTenantChangeBroadcast(res, req.tenantContext?.tenantId, 'inventory');
      res.status(201).json({ success: true, data: order });
    })
  );

  router.put(
    '/:id',
    requirePagePermission('workOrders', 'edit'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const parsed = orderSchema.safeParse(req.body ?? {});
      if (!parsed.success) return badRequest(res, 'INVALID_OPEN_ORDER_INPUT', parsed.error.issues);
      const { order, stockChanged } = await updateOpenWorkOrderInTx(String(req.params.id), parsed.data, userName(req));
      if (stockChanged) scheduleTenantChangeBroadcast(res, req.tenantContext?.tenantId, 'inventory');
      res.json({ success: true, data: order });
    })
  );

  router.delete(
    '/:id',
    requirePagePermission('workOrders', 'delete'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      if (await deleteOpenWorkOrderInTx(String(req.params.id), userName(req))) {
        scheduleTenantChangeBroadcast(res, req.tenantContext?.tenantId, 'inventory');
      }
      res.json({ success: true });
    })
  );

  router.post(
    '/:id/payments',
    requirePagePermission('workOrders', 'edit'),
    requirePagePermission('payments', 'create'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const parsed = paymentSchema.safeParse(req.body ?? {});
      if (!parsed.success) return badRequest(res, 'INVALID_PAYMENT_INPUT', parsed.error.issues);
      await assertTenantFeatureInTx(req, 'invoices');
      const result = await addOpenWorkOrderPaymentInTx({
        tenantId: req.tenantContext?.tenantId ?? '',
        orderId: String(req.params.id),
        createdBy: userName(req),
        ...parsed.data,
      });
      res.status(201).json({ success: true, data: result });
    })
  );

  router.post(
    '/:id/close',
    requirePagePermission('workOrders', 'edit'),
    requirePagePermission('invoices', 'create'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      await assertTenantFeatureInTx(req, 'invoices');
      const tenantId = req.tenantContext?.tenantId ?? '';
      const result = await closeOpenWorkOrderInTx({
        tenantId,
        orderId: String(req.params.id),
        closedBy: { id: String(req.user?.id ?? ''), name: userName(req) },
      });
      scheduleTenantChangeBroadcast(res, tenantId, 'invoices');
      res.json({ success: true, data: result });
    })
  );

  return router;
}
