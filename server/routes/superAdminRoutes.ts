import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { withSuperAdminContext } from '../middleware/routeHelpers';
import { listSuperAdminAuditLogsInTx } from '../services/superAdminAuditService';
import {
  listAllTenantsInTx,
  updateTenantFeatureOverridesInTx,
  updateTenantPlanInTx,
  updateTenantStatusInTx,
} from '../services/superAdminService';
import {
  getPlatformSystemHealthInTx,
  listAllAgentDevicesInTx,
} from '../services/superAdminTelemetryService';
import { FEATURE_KEYS } from '../../src/config/featureMap';
import { BILLING_CYCLES } from '../../src/config/billingCycles';

const updateTenantStatusSchema = z.object({
  status: z.enum(['trial', 'active', 'past_due', 'suspended', 'cancelled']),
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
