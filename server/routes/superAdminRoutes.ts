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
import { listAdminPlansInTx, updatePlanInTx } from '../services/planCatalogService';
import { FEATURE_KEYS } from '../../src/config/featureMap';
import { EDITABLE_PLAN_FEATURES } from '../../src/config/planEditing';
import { BILLING_CYCLES } from '../../src/config/billingCycles';

const updateTenantStatusSchema = z.object({
  status: z.enum(['trial', 'active', 'past_due', 'suspended', 'cancelled']),
  reason: z.string().trim().max(500).optional(),
});

const userActiveSchema = z.object({
  active: z.boolean(),
  reason: z.string().trim().max(500).optional(),
});

const updateTenantPlanSchema = z.object({
  planCode: z.enum(['starter', 'pro', 'enterprise']),
  billingCycle: z.enum(BILLING_CYCLES).default('monthly'),
  durationDays: z.union([z.coerce.number().int().min(1).max(3650), z.null()]).optional(),
  reason: z.string().trim().max(500).optional(),
});

const featureKeyListSchema = z.array(z.enum(FEATURE_KEYS)).max(FEATURE_KEYS.length).default([]);
const updateTenantFeaturesSchema = z.object({
  add: featureKeyListSchema,
  remove: featureKeyListSchema,
  reason: z.string().trim().max(500).optional(),
});

const planPriceSchema = z
  .number('السعر يجب أن يكون رقماً.')
  .min(1, 'السعر يجب أن لا يقل عن 1.')
  .max(1_000_000, 'السعر أكبر من المسموح.')
  .multipleOf(0.001, 'السعر يقبل 3 خانات عشرية كحد أقصى.');
const planLimitSchema = (min: number) =>
  z
    .number('الحد يجب أن يكون رقماً صحيحاً.')
    .int('الحد يجب أن يكون رقماً صحيحاً.')
    .min(min, `الحد يجب أن لا يقل عن ${min}.`)
    .max(100_000_000, 'الحد أكبر من المسموح.')
    .nullable();
const updatePlanSchema = z.object({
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
  updatedAt: z.string().min(1),
  reason: z.string().trim().max(500).optional(),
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
      const { updatedAt, reason, ...input } = parsed.data;
      const updated = await updatePlanInTx({
        code: typeof req.params.code === 'string' ? req.params.code : '',
        input,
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
