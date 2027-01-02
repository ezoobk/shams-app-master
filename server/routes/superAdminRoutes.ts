import { Router, type Request, type Response } from 'express';
import { isValidUuid, txQuery } from '../db/tenantContext';
import { z } from 'zod';
import { withSuperAdminContext } from '../middleware/routeHelpers';
import { listSuperAdminAuditLogsInTx } from '../services/superAdminAuditService';
import {
  listAllPlatformUsersInTx,
  listAllTenantsInTx,
  setPlatformUserActiveInTx,
  updateTenantFeatureOverridesInTx,
  updateTenantPlanInTx,
  updateTenantStatusInTx,
} from '../services/superAdminService';
import {
  getPlatformSystemHealthInTx,
  listAllAgentDevicesInTx,
} from '../services/superAdminTelemetryService';
import { markSessionsRevoked, refreshSessionRevocationsAfterResponse } from '../services/sessionRevocation';
import { listDiscountCodesInTx, saveDiscountCodeInTx, setTenantPricingInTx } from '../services/companyPricingService';
import { createPlanInTx, listAdminPlansInTx, setPlanArchivedInTx, updatePlanInTx } from '../services/planCatalogService';
import { FEATURE_KEYS } from '../../src/config/featureMap';
import { DISCOUNT_CODE_PATTERN, EDITABLE_PLAN_FEATURES, PLAN_CODE_PATTERN } from '../../src/config/planEditing';
import { INDUSTRY_KEYS } from '../../src/config/industryProfiles';
import { cleanPhone } from '../../src/config/phoneNumbers';
import { whatsappDigits } from '../../src/config/publicProfile';
import { getPlatformBillingSettingsInTx, savePlatformBillingSettingsInTx } from '../services/platformBillingSettings';
import { BILLING_CYCLES } from '../../src/config/billingCycles';

const updateTenantStatusSchema = z.object({
  status: z.enum(['trial', 'active', 'past_due', 'suspended', 'cancelled']),
  reason: z.string().trim().max(500).optional(),
});

const userActiveSchema = z.object({
  active: z.boolean(),
  reason: z.string().trim().max(500).optional(),
});

const planCodeSchema = z.string().trim().regex(PLAN_CODE_PATTERN, 'رمز الباقة غير صالح.');

const updateTenantPlanSchema = z.object({
  planCode: planCodeSchema,
  billingCycle: z.enum(BILLING_CYCLES).default('monthly'),
  durationDays: z.union([z.coerce.number().int().min(1).max(3650), z.null()]).optional(),
  reason: z.string().trim().max(500).optional(),
});

const featureKeyListSchema = z.array(z.enum(FEATURE_KEYS)).max(FEATURE_KEYS.length).default([]);
const updateTenantFeaturesSchema = z.object({
  add: featureKeyListSchema,
  remove: featureKeyListSchema,
  industry: z.enum(INDUSTRY_KEYS).optional(),
  reason: z.string().trim().max(500).optional(),
});

const planPriceSchema = z
  .number('السعر يجب أن يكون رقماً.')
  .min(0, 'السعر لا يكون سالباً.')
  .max(1_000_000, 'السعر أكبر من المسموح.')
  .multipleOf(0.001, 'السعر يقبل 3 خانات عشرية كحد أقصى.');
const planLimitSchema = (min: number) =>
  z
    .number('الحد يجب أن يكون رقماً صحيحاً.')
    .int('الحد يجب أن يكون رقماً صحيحاً.')
    .min(min, `الحد يجب أن لا يقل عن ${min}.`)
    .max(100_000_000, 'الحد أكبر من المسموح.')
    .nullable();
const cycleListSchema = z.array(z.enum(BILLING_CYCLES)).max(BILLING_CYCLES.length);
const planBodySchema = z.object({
  nameAr: z.string().trim().min(2, 'اسم الباقة بالعربية مطلوب.').max(80),
  nameEn: z.string().trim().min(2, 'اسم الباقة بالإنجليزية مطلوب.').max(80),
  priceMonthly: planPriceSchema,
  priceQuarterly: planPriceSchema,
  priceSemiannual: planPriceSchema,
  priceYearly: planPriceSchema,
  maxUsers: planLimitSchema(1),
  maxEmployees: planLimitSchema(0),
  maxDevices: planLimitSchema(0),
  maxStorageMb: planLimitSchema(1),
  features: z.array(z.enum(EDITABLE_PLAN_FEATURES as [string, ...string[]])).max(EDITABLE_PLAN_FEATURES.length),
  descriptionAr: z.string().trim().max(300).default(''),
  badgeAr: z.string().trim().max(40).default(''),
  isPublic: z.boolean().default(true),
  billingCycles: cycleListSchema.min(1, 'اختر دورة دفع واحدة على الأقل.'),
  setupFee: planPriceSchema.default(0),
  setupFeeWaivedCycles: cycleListSchema.default([]),
  sortOrder: z.number().int().min(0).max(1000).default(0),
  reason: z.string().trim().max(500).optional(),
});
// Edits from older screens omit the newer fields; the plan keeps its current values for them.
const updatePlanSchema = planBodySchema.extend({
  descriptionAr: z.string().trim().max(300).optional(),
  badgeAr: z.string().trim().max(40).optional(),
  isPublic: z.boolean().optional(),
  billingCycles: cycleListSchema.min(1, 'اختر دورة دفع واحدة على الأقل.').optional(),
  setupFee: planPriceSchema.optional(),
  setupFeeWaivedCycles: cycleListSchema.optional(),
  sortOrder: z.number().int().min(0).max(1000).optional(),
  updatedAt: z.string().min(1),
  // Opt-in: the plan editor sends both (checked by default there); other callers change the plan only.
  keepFeaturesForSubscribers: z.boolean().default(false),
  keepPricesForSubscribers: z.boolean().default(false),
});
const createPlanSchema = planBodySchema.extend({ code: planCodeSchema });
const archivePlanSchema = z.object({ archived: z.boolean(), reason: z.string().trim().max(500).optional() });

const tenantPricingSchema = z.object({
  customPrices: z.partialRecord(z.enum(BILLING_CYCLES), planPriceSchema).default({}),
  note: z.string().trim().max(300).default(''),
  setupFeePaid: z.boolean().optional(),
});

const bankAccountSchema = z
  .object({
    id: z.string().trim().min(1).max(60),
    bankName: z.string().trim().min(2, 'اكتب اسم المصرف لكل حساب.').max(120),
    accountName: z.string().trim().min(2, 'اكتب اسم صاحب الحساب لكل حساب.').max(160),
    accountNumber: z.string().trim().max(60).default(''),
    iban: z.string().trim().max(60).default(''),
    branch: z.string().trim().max(120).default(''),
    currency: z.string().trim().max(16).default('د.ل'),
    notes: z.string().trim().max(300).optional(),
  })
  .refine((a) => a.accountNumber || a.iban, 'أدخل رقم الحساب أو IBAN لكل حساب.');

const billingSettingsSchema = z.object({
  bankAccounts: z.array(bankAccountSchema).max(10, 'عشرة حسابات كحد أقصى.'),
  whatsapp: z
    .string()
    .refine((v) => /^\+?\d*$/.test(cleanPhone(v)), 'رقم واتساب يقبل أرقاماً فقط.')
    .transform((v) => ({ typed: cleanPhone(v) !== '', digits: whatsappDigits(cleanPhone(v)) }))
    .refine((v) => !v.typed || (v.digits !== '' && v.digits.length >= 10 && v.digits.length <= 15), 'رقم واتساب غير مكتمل.')
    .transform((v) => v.digits),
});

const discountCodeSchema = z.object({
  code: z.string().trim().toUpperCase().regex(DISCOUNT_CODE_PATTERN, 'الكود: 3 إلى 32 حرفاً لاتينياً كبيراً أو رقماً أو - أو _.'),
  description: z.string().trim().max(200).default(''),
  kind: z.enum(['percent', 'fixed']),
  value: z.number('قيمة الخصم يجب أن تكون رقماً.').positive('قيمة الخصم يجب أن تكون أكبر من صفر.').max(1_000_000),
  planCodes: z.array(planCodeSchema).max(50).default([]),
  billingCycles: cycleListSchema.default([]),
  maxUses: z.number().int().min(1).max(1_000_000).nullable().default(null),
  expiresAt: z.iso.datetime({ offset: true }).nullable().default(null),
  isActive: z.boolean().default(true),
});

/**
 * Platform Super Admin operations router (`/api/admin/tenants*`, `/api/admin/agents`,
 * `/api/admin/system-health`, `/api/admin/audit-logs`), strictly protected via `withSuperAdminContext`.
 */
export function createSuperAdminRouter(): Router {
  const router = Router();

  router.get(
    '/admin/tenants',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const status = typeof req.query.status === 'string' ? req.query.status : undefined;
      const search = typeof req.query.search === 'string' ? req.query.search : undefined;
      const tenants = await listAllTenantsInTx({ status, search });
      res.json({ success: true, data: tenants });
    })
  );

  router.get(
    '/admin/users',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const search = typeof req.query.search === 'string' ? req.query.search.slice(0, 100) : undefined;
      const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined;
      res.set('Cache-Control', 'no-store');
      res.json({ success: true, data: await listAllPlatformUsersInTx({ search, tenantId }) });
    })
  );

  router.post(
    '/admin/users/:tenantId/:userId/active',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const parsed = userActiveSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, code: 'INVALID_USER_STATUS_INPUT', error: 'بيانات إيقاف المستخدم غير صالحة.' });
        return;
      }
      const tenantId = typeof req.params.tenantId === 'string' ? req.params.tenantId : '';
      const userId = typeof req.params.userId === 'string' ? req.params.userId : '';
      const updated = await setPlatformUserActiveInTx({
        tenantId,
        userId,
        active: parsed.data.active,
        reason: parsed.data.reason,
        actorUserId: req.user?.id || 'super_admin',
        actorUsername: req.user?.username || 'super_admin',
      });
      if (!parsed.data.active) markSessionsRevoked(updated.tenantId, updated.id);
      res.json({ success: true, data: updated });
    })
  );

  router.post(
    '/admin/tenants/:id/status',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const tenantId = typeof req.params.id === 'string' ? req.params.id : '';
      const parsed = updateTenantStatusSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_STATUS_INPUT',
          error: parsed.error.issues[0]?.message || 'بيانات تغيير حالة الشركة غير صالحة.',
        });
        return;
      }

      // Leaving «active/trial» revokes every user's sessions in the DB trigger (034).
      if (parsed.data.status !== 'active' && parsed.data.status !== 'trial' && isValidUuid(tenantId)) {
        const ids = await txQuery<{ id: string }>(
          "SELECT id FROM public.users WHERE tenant_id = $1 AND role <> 'super_admin'",
          [tenantId.trim().toLowerCase()]
        );
        refreshSessionRevocationsAfterResponse(res, { tenantId: tenantId.trim().toLowerCase(), userIds: ids.rows.map((r) => r.id) });
      }
      const updated = await updateTenantStatusInTx({
        tenantId,
        actorTenantId: req.user?.tenantId ?? null,
        actorUserId: req.user?.id || 'super_admin',
        actorUsername: req.user?.username || 'super_admin',
        status: parsed.data.status,
        reason: parsed.data.reason,
      });
      res.json({ success: true, data: updated });
    })
  );

  router.post(
    '/admin/tenants/:id/pricing',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const parsed = tenantPricingSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, code: 'INVALID_PRICING_INPUT', error: parsed.error.issues[0]?.message || 'بيانات السعر غير صالحة.' });
        return;
      }
      const data = await setTenantPricingInTx({
        tenantId: typeof req.params.id === 'string' ? req.params.id : '',
        customPrices: parsed.data.customPrices,
        note: parsed.data.note,
        setupFeePaid: parsed.data.setupFeePaid,
        actorUserId: req.user?.id || 'super_admin',
        actorUsername: req.user?.username || 'super_admin',
      });
      res.json({ success: true, data });
    })
  );

  router.get(
    '/admin/billing-settings',
    ...withSuperAdminContext(async (_req: Request, res: Response) => {
      res.set('Cache-Control', 'no-store');
      res.json({ success: true, data: await getPlatformBillingSettingsInTx() });
    })
  );

  router.post(
    '/admin/billing-settings',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const parsed = billingSettingsSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, code: 'INVALID_BILLING_SETTINGS', error: parsed.error.issues[0]?.message || 'بيانات الدفع غير صالحة.' });
        return;
      }
      const data = await savePlatformBillingSettingsInTx({
        input: parsed.data,
        actorUserId: req.user?.id || 'super_admin',
        actorUsername: req.user?.username || 'super_admin',
      });
      res.json({ success: true, data });
    })
  );

  router.get(
    '/admin/discount-codes',
    ...withSuperAdminContext(async (_req: Request, res: Response) => {
      res.json({ success: true, data: await listDiscountCodesInTx() });
    })
  );

  router.post(
    ['/admin/discount-codes', '/admin/discount-codes/:id'],
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const parsed = discountCodeSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, code: 'INVALID_DISCOUNT_INPUT', error: parsed.error.issues[0]?.message || 'بيانات الكود غير صالحة.' });
        return;
      }
      const data = await saveDiscountCodeInTx({
        id: typeof req.params.id === 'string' ? req.params.id : undefined,
        input: parsed.data,
        actorUserId: req.user?.id || 'super_admin',
        actorUsername: req.user?.username || 'super_admin',
      });
      res.json({ success: true, data });
    })
  );

  router.post(
    '/admin/tenants/:id/plan',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const tenantId = typeof req.params.id === 'string' ? req.params.id : '';
      const parsed = updateTenantPlanSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_PLAN_INPUT',
          error: parsed.error.issues[0]?.message || 'بيانات تغيير باقة الشركة غير صالحة.',
        });
        return;
      }

      const updated = await updateTenantPlanInTx({
        tenantId,
        actorUserId: req.user?.id || 'super_admin',
        actorUsername: req.user?.username || 'super_admin',
        planCode: parsed.data.planCode,
        billingCycle: parsed.data.billingCycle,
        durationDays: parsed.data.durationDays,
        reason: parsed.data.reason,
      });
      res.json({ success: true, data: updated });
    })
  );

  router.post(
    '/admin/tenants/:id/features',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const tenantId = typeof req.params.id === 'string' ? req.params.id : '';
      const parsed = updateTenantFeaturesSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_FEATURES_INPUT',
          error: parsed.error.issues[0]?.message || 'بيانات وحدات الشركة غير صالحة.',
        });
        return;
      }
      const updated = await updateTenantFeatureOverridesInTx({
        tenantId,
        actorUserId: req.user?.id || 'super_admin',
        actorUsername: req.user?.username || 'super_admin',
        overrides: { add: parsed.data.add, remove: parsed.data.remove },
        industry: parsed.data.industry,
        reason: parsed.data.reason,
      });
      res.json({ success: true, data: updated });
    })
  );

  router.get(
    '/admin/plans',
    ...withSuperAdminContext(async (_req: Request, res: Response) => {
      res.json({ success: true, data: await listAdminPlansInTx() });
    })
  );

  router.post(
    '/admin/plans',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const parsed = createPlanSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_PLAN_INPUT',
          error: parsed.error.issues[0]?.message || 'بيانات الباقة غير صالحة.',
        });
        return;
      }
      const { code, reason, ...input } = parsed.data;
      const created = await createPlanInTx({
        code,
        input,
        reason,
        actorUserId: req.user?.id || 'super_admin',
        actorUsername: req.user?.username || 'super_admin',
      });
      res.json({ success: true, data: created });
    })
  );

  router.post(
    '/admin/plans/:code/archive',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const parsed = archivePlanSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, code: 'INVALID_PLAN_INPUT', error: 'بيانات الأرشفة غير صالحة.' });
        return;
      }
      const updated = await setPlanArchivedInTx({
        code: typeof req.params.code === 'string' ? req.params.code : '',
        archived: parsed.data.archived,
        reason: parsed.data.reason,
        actorUserId: req.user?.id || 'super_admin',
        actorUsername: req.user?.username || 'super_admin',
      });
      res.json({ success: true, data: updated });
    })
  );

  router.post(
    '/admin/plans/:code',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const parsed = updatePlanSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_PLAN_INPUT',
          error: parsed.error.issues[0]?.message || 'بيانات الباقة غير صالحة.',
        });
        return;
      }
      const { updatedAt, reason, keepFeaturesForSubscribers, keepPricesForSubscribers, ...input } = parsed.data;
      const updated = await updatePlanInTx({
        code: typeof req.params.code === 'string' ? req.params.code : '',
        input,
        options: { keepFeaturesForSubscribers, keepPricesForSubscribers },
        expectedUpdatedAt: updatedAt,
        reason,
        actorUserId: req.user?.id || 'super_admin',
        actorUsername: req.user?.username || 'super_admin',
      });
      res.json({ success: true, data: updated });
    })
  );

  router.get(
    '/admin/agents',
    ...withSuperAdminContext(async (_req: Request, res: Response) => {
      const agents = await listAllAgentDevicesInTx();
      res.json({ success: true, data: agents });
    })
  );

  router.get(
    '/admin/system-health',
    ...withSuperAdminContext(async (_req: Request, res: Response) => {
      const health = await getPlatformSystemHealthInTx();
      res.json({ success: true, data: health });
    })
  );

  router.get(
    '/admin/audit-logs',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      const actionType = typeof req.query.actionType === 'string' ? req.query.actionType : undefined;
      const rawLimit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 100;
      const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? rawLimit : 100;
      const logs = await listSuperAdminAuditLogsInTx({ actionType, limit });
      res.json({ success: true, data: logs });
    })
  );

  return router;
}
