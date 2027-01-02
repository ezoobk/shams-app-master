import { PLAN_CODE_PATTERN } from '../../src/config/planEditing';
import express, { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { withTenantTxRoute, wrapAsyncHandler } from '../middleware/routeHelpers';
import { buildVoucherRedeemRateLimiter } from '../middleware/security';
import { tenantContextMiddleware } from '../middleware/tenantTransaction';
import {
  listTenantReceiptsInTx,
  redeemVoucherInTx,
  submitBankTransferReceiptInTx,
  quoteCheckoutInTx,
} from '../services/billingService';
import { getSubscriberPaymentInfoInTx } from '../services/platformBillingSettings';
import { getPaymentProvider, listPaymentProvidersCatalog } from '../services/payments/paymentProvider';
import { uploadBase64DataUrl, uploadTenantFileBuffer } from '../services/storage/storageService';
import { TenantStorageError } from '../services/storage/storageTypes';
import {
  getTenantSubscriptionInvoiceByIdInTx,
  listTenantSubscriptionInvoicesInTx,
} from '../services/subscriptionInvoiceService';
import {
  fetchTenantResourceUsageInTx,
  fetchPlanByCodeInTx,
  fetchTenantSubscriptionStatusInTx,
  getPublicPlans,
} from '../services/subscriptionService';
import { scheduleLifecycleNotificationAfterCommit } from '../services/notifications/notificationTriggers';
import { BILLING_CYCLES } from '../../src/config/billingCycles';

const submitReceiptSchema = z.object({
  planCode: z.string().trim().regex(PLAN_CODE_PATTERN, 'رمز الباقة غير صالح.'),
  billingCycle: z.enum(BILLING_CYCLES).default('monthly'),
  bankName: z.string().trim().min(2, 'اسم المصرف مطلوب').max(120),
  bankReference: z.string().trim().min(2, 'رقم المرجع المصرفي مطلوب').max(120),
  amount: z.coerce.number().positive('المبلغ يجب أن يكون أكبر من صفر'),
  receiptStorageKey: z.string().trim().min(10, 'مفتاح صورة إشعار الدفع مطلوب'),
  notes: z.string().trim().max(500).optional(),
  discountCode: z.string().trim().max(32).optional(),
});

const quoteSchema = z.object({
  planCode: z.string().trim().regex(PLAN_CODE_PATTERN, 'رمز الباقة غير صالح.'),
  billingCycle: z.enum(BILLING_CYCLES),
  discountCode: z.string().trim().max(32).optional(),
});

const redeemVoucherSchema = z.object({
  code: z.string().trim().min(6, 'يرجى إدخال كود القسيمة كاملاً').max(64),
});

const initiateProviderSchema = z.object({
  planCode: z.string().trim().regex(PLAN_CODE_PATTERN, 'رمز الباقة غير صالح.').default('pro'),
  billingCycle: z.enum(BILLING_CYCLES).default('monthly'),
});

function requireTenantAdminRole(req: Request, res: Response, next: NextFunction): void {
  const role = req.user?.role;
  if (role !== 'admin' && role !== 'super_admin') {
    res.status(403).json({
      success: false,
      code: 'ADMIN_ROLE_REQUIRED',
      error: 'غير مصرح: عمليات الدفع وتفعيل القسائم مخصصة لمدير الشركة فقط (403 Forbidden).',
    });
    return;
  }
  next();
}

/**
 * Public plan catalog, tenant subscription status, bank transfer receipts (read-only exempt),
 * and rate-limited voucher redemption endpoints.
 */
export function createSubscriptionRouter(): Router {
  const router = Router();
  const voucherLimiter = buildVoucherRedeemRateLimiter();

  router.get(
    '/plans',
    wrapAsyncHandler(async (_req: Request, res: Response) => {
      const plans = await getPublicPlans();
      // Prices are editable from the admin panel, so a stored copy must be revalidated (ETag) before reuse.
      res.set('Cache-Control', 'no-cache');
      res.json({ success: true, data: plans });
    })
  );

  router.get(
    '/subscription/status',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? req.user?.tenantId ?? null;
      if (!tenantId) {
        res.json({ success: true, data: null });
        return;
      }
      const status = await fetchTenantSubscriptionStatusInTx(tenantId);
      if (!status) {
        res.status(404).json({ success: false, error: 'تعذر العثور على سجل الاشتراك للشركة.' });
        return;
      }
      status.usage = await fetchTenantResourceUsageInTx(tenantId);
      status.currentPlan = await fetchPlanByCodeInTx(status.planCode);
      if (status.expiryAlertLevel === 'expiring_soon' && status.daysRemaining !== null) {
        const expiryDate = (status.currentPeriodEnd || status.trialEndsAt || '').slice(0, 10);
        scheduleLifecycleNotificationAfterCommit(res, {
          tenantId,
          userId: req.user?.id || 'system',
          eventType: 'subscription_expiry',
          dedupKey: `subscription_expiry:${tenantId}:${expiryDate || 'soon'}`,
          variables: {
            plan_name: status.planNameAr,
            days_remaining: String(status.daysRemaining),
            expiry_date: expiryDate || 'قريباً',
          },
        });
      }
      res.json({ success: true, data: status });
    })
  );

  router.get(
    '/subscription/bank-accounts',
    ...withTenantTxRoute(async (_req: Request, res: Response) => {
      res.json({ success: true, data: (await getSubscriberPaymentInfoInTx()).bankAccounts });
    })
  );

  router.get(
    '/subscription/payment-methods',
    ...withTenantTxRoute(async (_req: Request, res: Response) => {
      const { bankAccounts, whatsapp } = await getSubscriberPaymentInfoInTx();
      res.json({ success: true, data: { providers: listPaymentProvidersCatalog(bankAccounts), bankAccounts, whatsapp } });
    })
  );

  router.get(
    '/subscription/receipts',
    ...withTenantTxRoute(async (_req: Request, res: Response) => {
      const receipts = await listTenantReceiptsInTx();
      res.json({ success: true, data: receipts });
    })
  );

  router.get(
    '/subscription/invoices',
    ...withTenantTxRoute(async (_req: Request, res: Response) => {
      const invoices = await listTenantSubscriptionInvoicesInTx();
      res.json({ success: true, data: invoices });
    })
  );

  router.get(
    '/subscription/invoices/:id',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const invoiceId = typeof req.params.id === 'string' ? req.params.id : '';
      const invoice = await getTenantSubscriptionInvoiceByIdInTx(invoiceId);
      if (!invoice) {
        res.status(404).json({
          success: false,
          code: 'SUBSCRIPTION_INVOICE_NOT_FOUND',
          error: 'لم يتم العثور على فاتورة الاشتراك المطلوبة (404).',
        });
        return;
      }
      res.json({ success: true, data: invoice });
    })
  );

  // Dedicated read-only exempt upload endpoint enforcing server-side `receipts` category, Magic Bytes & 10MB
  router.post(
    '/subscription/receipts/upload',
    tenantContextMiddleware,
    requireTenantAdminRole,
    express.raw({
      type: (req) => !(req.headers['content-type'] || '').toLowerCase().includes('application/json'),
      limit: '11mb',
    }),
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId;
      if (!tenantId) {
        throw new TenantStorageError('سياق الشركة مطلوب لرفع إشعار السداد (403 Forbidden).', 403);
      }

      if (Buffer.isBuffer(req.body)) {
        const uploaded = await uploadTenantFileBuffer(
          tenantId,
          'receipts',
          req.body,
          req.headers['content-type']
        );
        res.json({ success: true, data: uploaded });
        return;
      }

      const jsonBody = (req.body ?? {}) as Record<string, unknown>;
      const dataUrl = typeof jsonBody.dataUrl === 'string' ? jsonBody.dataUrl : '';
      if (!dataUrl) {
        throw new TenantStorageError('محتوى صورة إشعار الدفع مطلوب للرفع.', 400);
      }

      const uploaded = await uploadBase64DataUrl(tenantId, 'receipts', dataUrl);
      res.json({ success: true, data: uploaded });
    })
  );

  router.post(
    '/subscription/quote',
    requireTenantAdminRole,
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId;
      if (!tenantId) {
        res.status(403).json({ success: false, error: 'سياق الشركة غير متوفر (403).' });
        return;
      }
      const parsed = quoteSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, code: 'INVALID_QUOTE_INPUT', error: parsed.error.issues[0]?.message || 'بيانات غير صالحة.' });
        return;
      }
      const { quote } = await quoteCheckoutInTx({ tenantId, ...parsed.data });
      res.json({ success: true, data: quote });
    })
  );

  router.post(
    '/subscription/receipts',
    requireTenantAdminRole,
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId;
      if (!tenantId) {
        res.status(403).json({ success: false, error: 'سياق الشركة غير متوفر (403).' });
        return;
      }
      const parsed = submitReceiptSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_RECEIPT_INPUT',
          error: parsed.error.issues[0]?.message || 'بيانات إشعار التحويل غير مكتملة أو غير صالحة.',
        });
        return;
      }

      const created = await submitBankTransferReceiptInTx({
        tenantId,
        ...parsed.data,
      });
      res.status(201).json({ success: true, data: created });
    })
  );

  router.post(
    '/subscription/vouchers/redeem',
    requireTenantAdminRole,
    voucherLimiter,
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const parsed = redeemVoucherSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'VOUCHER_INVALID',
          error: parsed.error.issues[0]?.message || 'صيغة كود القسيمة غير صالحة.',
        });
        return;
      }

      const userId = req.user?.id || 'admin';
      const tenantId = req.tenantContext?.tenantId ?? req.user?.tenantId ?? null;
      const result = await redeemVoucherInTx(userId, parsed.data.code);
      const invoice = await getTenantSubscriptionInvoiceByIdInTx(result.invoiceId);
      scheduleLifecycleNotificationAfterCommit(res, {
        tenantId,
        userId,
        eventType: 'subscription_activated',
        dedupKey: `subscription_activated:${result.invoiceId}`,
        variables: {
          plan_name: result.planCode,
          billing_cycle: result.billingCycle,
          period_end: result.currentPeriodEnd.slice(0, 10),
          invoice_number: result.invoiceNumber,
        },
      });
      res.json({ success: true, data: { ...result, invoice } });
    })
  );

  router.post(
    '/subscription/providers/:method/initiate',
    requireTenantAdminRole,
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const methodParam = typeof req.params.method === 'string' ? req.params.method.trim() : '';
      const provider = getPaymentProvider(methodParam);
      if (!provider) {
        res.status(404).json({ success: false, error: 'وسيلة الدفع المطلوبة غير معرفة.' });
        return;
      }

      const parsed = initiateProviderSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, error: 'معاملات تهيئة الدفع غير صالحة.' });
        return;
      }

      const result = await provider.initiatePayment({
        tenantId: req.tenantContext?.tenantId ?? '',
        userId: req.user?.id ?? '',
        planCode: parsed.data.planCode,
        billingCycle: parsed.data.billingCycle,
        amount: 0,
        currency: 'د.ل',
        bankAccounts: (await getSubscriberPaymentInfoInTx()).bankAccounts,
      });

      const statusCode = result.status === 'coming_soon' ? 501 : 200;
      res.status(statusCode).json({ success: result.status !== 'coming_soon', data: result, error: result.status === 'coming_soon' ? result.message : undefined });
    })
  );

  return router;
}
