import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { MAX_DIMENSION_ROWS } from '../../src/config/linePricing';
import { POS_PAYMENT_METHODS } from '../../src/config/posSale';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import { hasPagePermission, requirePagePermission } from '../middleware/pagePermission';
import { createPosSaleInTx, getPosDaySummaryInTx, localDay } from '../services/posSaleService';
import { scheduleTenantChangeBroadcast } from './eventsRoutes';

/** Rejects dates like 2026-02-30, which Date would roll over to March. */
const isCalendarDay = (day: string) => {
  const parsed = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(day);
};

const money = z.coerce.number().min(0).max(1_000_000_000);

const lineSchema = z.object({
  kind: z.enum(['material', 'product', 'custom']),
  materialId: z.string().trim().max(120).optional().nullable(),
  priceTier: z.string().trim().max(80).optional().nullable(),
  serialNumber: z.string().trim().max(120).optional().nullable(),
  desc: z.string().trim().min(1, 'يرجى إدخال اسم البند').max(300),
  unit: z.string().trim().max(40).optional().nullable(),
  unitCode: z.string().trim().max(40).optional().nullable(),
  qty: z.coerce.number().positive('الكمية يجب أن تكون أكبر من صفر').max(1_000_000),
  unitPrice: money,
  notes: z.string().trim().max(500).optional().nullable(),
  dimensions: z
    .array(
      z.object({
        width: z.coerce.number().min(0).max(1_000_000),
        height: z.coerce.number().min(0).max(1_000_000).optional(),
        count: z.coerce.number().min(0).max(1_000_000).default(1),
        label: z.string().trim().max(80).optional(),
      })
    )
    .max(MAX_DIMENSION_ROWS)
    .optional()
    .nullable(),
});

const saleSchema = z.object({
  clientSaleId: z.string().trim().min(8).max(80),
  customer: z
    .object({
      id: z.string().trim().max(120).optional().nullable(),
      name: z.string().trim().max(200).optional().nullable(),
      phone: z.string().trim().max(40).optional().nullable(),
    })
    .default({}),
  lines: z.array(lineSchema).min(1, 'السلة فارغة.').max(200),
  discountType: z.enum(['percent', 'fixed']).default('fixed'),
  discountValue: money.default(0),
  payments: z
    .array(
      z.object({
        method: z.enum(POS_PAYMENT_METHODS),
        amount: z.coerce.number().positive('مبلغ الدفعة يجب أن يكون أكبر من صفر').max(1_000_000_000),
        reference: z.string().trim().max(120).optional().nullable(),
      })
    )
    .max(10)
    .default([]),
  notes: z.string().trim().max(500).optional().nullable(),
  warehouseId: z.string().trim().max(60).optional().nullable(),
});

/**
 * Quick sale (`/api/pos/*`, mounted behind the invoices module). Permission: `pos.sell`; price edits,
 * discounts above the layout limit and credit sales need `pos.edit_price`, `pos.discount`, `pos.credit`.
 * The cashier needs no invoices or payments permission: the sale makes those documents itself.
 */
export function createPosRouter(): Router {
  const router = Router();

  router.post(
    '/sales',
    requirePagePermission('pos', 'sell'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const parsed = saleSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_SALE_INPUT',
          error: parsed.error.issues[0]?.message || 'بيانات البيع غير صالحة.',
        });
        return;
      }
      const tenantId = req.tenantContext?.tenantId ?? '';
      const user = req.user;
      const result = await createPosSaleInTx({
        tenantId,
        seller: {
          id: String(user?.id ?? ''),
          name: user?.displayName || user?.username || String(user?.id ?? 'user'),
          permissions: {
            editPrice: hasPagePermission(user, 'pos', 'edit_price'),
            discount: hasPagePermission(user, 'pos', 'discount'),
            credit: hasPagePermission(user, 'pos', 'credit'),
          },
        },
        input: parsed.data,
      });
      if (!result.duplicate) {
        scheduleTenantChangeBroadcast(res, tenantId, 'invoices');
        if (parsed.data.lines.some((l) => l.kind === 'material')) scheduleTenantChangeBroadcast(res, tenantId, 'inventory');
        if (parsed.data.lines.some((l) => l.kind === 'product')) scheduleTenantChangeBroadcast(res, tenantId, 'work_orders');
      }
      res.status(result.duplicate ? 200 : 201).json({ success: true, data: result });
    })
  );

  router.get(
    '/summary',
    requirePagePermission('pos', 'summary'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const today = localDay();
      const date = typeof req.query.date === 'string' && req.query.date ? req.query.date : today;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today || !isCalendarDay(date)) {
        res.status(400).json({ success: false, code: 'INVALID_DATE', error: 'التاريخ غير صحيح.' });
        return;
      }
      res.json({ success: true, data: await getPosDaySummaryInTx(date) });
    })
  );

  return router;
}
