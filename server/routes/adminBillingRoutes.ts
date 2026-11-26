import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { withSuperAdminContext } from '../middleware/routeHelpers';
import {
  adminApproveReceiptInTx,
  adminListReceiptsInTx,
  adminRejectReceiptInTx,
} from '../services/adminBillingService';
import {
  adminGenerateVouchersInTx,
  adminListVouchersInTx,
} from '../services/adminVoucherService';

const rejectSchema = z.object({
  rejectionReason: z.string().trim().min(3, 'يرجى كتابة سبب واضح للرفض').max(500),
});

const generateVouchersSchema = z.object({
  planCode: z.enum(['starter', 'pro', 'enterprise']),
  billingCycle: z.enum(['monthly', 'quarterly', 'yearly']).default('monthly'),
  durationDays: z.coerce.number().int().min(1).max(3650).optional(),
  count: z.coerce.number().int().min(1).max(20).default(1),
  expiresAt: z.string().datetime().nullable().optional(),
});

/**
 * Super-admin only billing review & voucher generation routes strictly guarded via `withSuperAdminContext`
 * without disabling PostgreSQL FORCE ROW LEVEL SECURITY.
 */
export function createAdminBillingRouter(): Router {
  const router = Router();

  router.get(
    '/admin/billing/receipts',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const statusFilter = typeof req.query.status === 'string' ? req.query.status : 'all';
      const receipts = await adminListReceiptsInTx(statusFilter);
      res.json({ success: true, data: receipts });
    })
  );

  router.post(
    '/admin/billing/receipts/:id/approve',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const receiptId = typeof req.params.id === 'string' ? req.params.id : '';
      const reviewer = req.user?.username || req.user?.id || 'super_admin';
      const updated = await adminApproveReceiptInTx(receiptId, reviewer);
      res.json({ success: true, data: updated });
    })
  );

  router.post(
    '/admin/billing/receipts/:id/reject',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const receiptId = typeof req.params.id === 'string' ? req.params.id : '';
      const rawBody = (req.body ?? {}) as Record<string, unknown>;
      const candidateReason =
        typeof rawBody.rejectionReason === 'string'
          ? rawBody.rejectionReason
          : typeof rawBody.reason === 'string'
            ? rawBody.reason
            : '';

      const parsed = rejectSchema.safeParse({ rejectionReason: candidateReason });
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'REJECTION_REASON_REQUIRED',
          error: parsed.error.issues[0]?.message || 'يرجى تحديد سبب الرفض.',
        });
        return;
      }

      const reviewer = req.user?.username || req.user?.id || 'super_admin';
      const updated = await adminRejectReceiptInTx(receiptId, reviewer, parsed.data.rejectionReason);
      res.json({ success: true, data: updated });
    })
  );

  router.get(
    '/admin/vouchers',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const limitRaw = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 50;
      const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : 50;
      const vouchers = await adminListVouchersInTx(limit);
      res.json({ success: true, data: vouchers });
    })
  );

  router.post(
    '/admin/vouchers',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const parsed = generateVouchersSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_VOUCHER_INPUT',
          error: parsed.error.issues[0]?.message || 'بيانات إنشاء القسائم غير صالحة.',
        });
        return;
      }

      const createdBy = req.user?.username || req.user?.id || 'super_admin';
      const created = await adminGenerateVouchersInTx({
        ...parsed.data,
        createdBy,
      });
      res.status(201).json({ success: true, data: created });
    })
  );

  return router;
}
