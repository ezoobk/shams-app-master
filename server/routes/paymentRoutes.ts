import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import { requirePagePermission } from '../middleware/pagePermission';
import { assertTenantFeatureInTx } from '../middleware/quotaGuard';
import {
  createPaymentInTx,
  deletePaymentInTx,
  getPartyStatementInTx,
  getPaymentReceiptInTx,
  listPartyBalancesInTx,
  listPaymentsInTx,
  type PartyType,
  type PaymentView,
} from '../services/paymentService';
import {
  createGeneralAccountInTx,
  deleteGeneralAccountInTx,
  listGeneralAccountsInTx,
  updateGeneralAccountInTx,
} from '../services/generalAccountService';
import { scheduleTenantChangeBroadcast } from './eventsRoutes';

const partyTypeSchema = z.enum(['customer', 'supplier', 'account']);
const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'صيغة التاريخ غير صحيحة');

const voucherPartyTypeSchema = z.enum(['customer', 'supplier', 'other', 'account']);

const generalAccountSchema = z.object({
  name: z.string().trim().min(1, 'يرجى إدخال اسم الحساب').max(200),
  kind: z.enum(['expense', 'revenue', 'advance', 'other']).default('expense'),
  phone: z.string().trim().max(40).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  openingBalance: z.coerce.number().min(-1_000_000_000).max(1_000_000_000).optional().nullable(),
});
const directionSchema = z.enum(['in', 'out']);

const createPaymentSchema = z.object({
  partyType: voucherPartyTypeSchema,
  direction: directionSchema.optional().nullable(),
  category: z.string().trim().max(80).optional().nullable(),
  partyName: z.string().trim().max(200).optional().nullable(),
  partyId: z.string().trim().max(120).optional().nullable(),
  invoiceId: z.string().trim().max(200).optional().nullable(),
  purchaseInvoiceId: z.string().trim().max(200).optional().nullable(),
  amount: z.coerce.number().positive('مبلغ الدفعة يجب أن يكون أكبر من صفر').max(1_000_000_000),
  method: z.enum(['cash', 'bank_transfer', 'cheque', 'card', 'other']).default('cash'),
  reference: z.string().trim().max(120).optional().nullable(),
  date: dateSchema.optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  /** Spread an on-account customer/supplier voucher over open invoices, oldest first. */
  autoAllocate: z.boolean().optional(),
});

const queryString = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);

/** Sales receipts need the invoices module, supplier payments the purchases module; general vouchers none. */
async function assertPartyModule(req: Request, partyType: PartyType | 'other'): Promise<void> {
  if (partyType === 'other' || partyType === 'account') return;
  await assertTenantFeatureInTx(req, partyType === 'customer' ? 'invoices' : 'purchases');
}

/** Lets open invoice/purchase screens refresh their paid amounts after a payment changes. */
function broadcastPaymentChange(res: Response, tenantId: string | null, payment: PaymentView): void {
  if (!tenantId) return;
  if (payment.invoiceId || payment.allocations.some((a) => a.invoiceId)) {
    scheduleTenantChangeBroadcast(res, tenantId, 'invoices');
  }
  if (payment.purchaseInvoiceId || payment.allocations.some((a) => a.purchaseInvoiceId)) {
    scheduleTenantChangeBroadcast(res, tenantId, 'purchase_invoices');
  }
}

/**
 * Payments ledger, account statements and balances (`/api/payments*`, `/api/statements/*`,
 * `/api/balances/*`). Permissions: `payments` page (`view`, `create`, `delete`).
 */
export function createPaymentRouter(): Router {
  const router = Router();

  router.get(
    '/payments',
    requirePagePermission('payments', 'view'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const partyType = voucherPartyTypeSchema.safeParse(req.query.partyType);
      const direction = directionSchema.safeParse(req.query.direction);
      const data = await listPaymentsInTx({
        partyType: partyType.success ? partyType.data : undefined,
        direction: direction.success ? direction.data : undefined,
        from: queryString(req.query.from),
        to: queryString(req.query.to),
        partyId: queryString(req.query.partyId),
        invoiceId: queryString(req.query.invoiceId),
        purchaseInvoiceId: queryString(req.query.purchaseInvoiceId),
      });
      res.json({ success: true, data });
    })
  );

  router.post(
    '/payments',
    requirePagePermission('payments', 'create'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const parsed = createPaymentSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, code: 'INVALID_PAYMENT_INPUT', error: parsed.error.issues[0]?.message || 'بيانات الدفعة غير صالحة.' });
        return;
      }
      await assertPartyModule(req, parsed.data.partyType);
      const tenantId = req.tenantContext?.tenantId ?? '';
      const payment = await createPaymentInTx({
        tenantId,
        ...parsed.data,
        createdBy: req.user?.displayName || req.user?.username || req.user?.id || 'user',
      });
      broadcastPaymentChange(res, tenantId, payment);
      res.status(201).json({ success: true, data: payment });
    })
  );

  router.get(
    '/payments/:id/receipt',
    requirePagePermission('payments', 'view'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const id = typeof req.params.id === 'string' ? req.params.id : '';
      const data = await getPaymentReceiptInTx(id);
      res.json({ success: true, data });
    })
  );

  router.delete(
    '/payments/:id',
    requirePagePermission('payments', 'delete'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const id = typeof req.params.id === 'string' ? req.params.id : '';
      const removed = await deletePaymentInTx(id);
      broadcastPaymentChange(res, req.tenantContext?.tenantId ?? null, removed);
      res.json({ success: true });
    })
  );

  router.get(
    '/statements/:partyType/:partyId',
    requirePagePermission('payments', 'view'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const partyType = partyTypeSchema.safeParse(req.params.partyType);
      if (!partyType.success) {
        res.status(400).json({ success: false, error: 'نوع الحساب غير صالح.' });
        return;
      }
      await assertPartyModule(req, partyType.data);
      const data = await getPartyStatementInTx({
        partyType: partyType.data,
        partyId: String(req.params.partyId ?? ''),
        from: queryString(req.query.from),
        to: queryString(req.query.to),
      });
      res.json({ success: true, data });
    })
  );

  router.get(
    '/balances/:partyType',
    requirePagePermission('payments', 'view'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const partyType = partyTypeSchema.safeParse(req.params.partyType);
      if (!partyType.success) {
        res.status(400).json({ success: false, error: 'نوع الحساب غير صالح.' });
        return;
      }
      await assertPartyModule(req, partyType.data);
      const data = await listPartyBalancesInTx(partyType.data, queryString(req.query.asOf));
      res.json({ success: true, data });
    })
  );

  // ─── General accounts (الحسابات العامة) ───────────────────────────────────
  router.get(
    '/general-accounts',
    requirePagePermission('payments', 'view'),
    ...withTenantTxRoute(async (_req: Request, res: Response) => {
      res.json({ success: true, data: await listGeneralAccountsInTx() });
    })
  );

  router.post(
    '/general-accounts',
    requirePagePermission('payments', 'create'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const parsed = generalAccountSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, code: 'INVALID_ACCOUNT_INPUT', error: parsed.error.issues[0]?.message || 'بيانات الحساب غير صالحة.' });
        return;
      }
      const data = await createGeneralAccountInTx(
        req.tenantContext?.tenantId ?? '',
        parsed.data,
        req.user?.displayName || req.user?.username || req.user?.id || 'user'
      );
      res.status(201).json({ success: true, data });
    })
  );

  router.put(
    '/general-accounts/:id',
    requirePagePermission('payments', 'create'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const parsed = generalAccountSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, code: 'INVALID_ACCOUNT_INPUT', error: parsed.error.issues[0]?.message || 'بيانات الحساب غير صالحة.' });
        return;
      }
      const data = await updateGeneralAccountInTx(String(req.params.id ?? ''), parsed.data);
      res.json({ success: true, data });
    })
  );

  router.delete(
    '/general-accounts/:id',
    requirePagePermission('payments', 'delete'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      await deleteGeneralAccountInTx(String(req.params.id ?? ''));
      res.json({ success: true });
    })
  );

  return router;
}
