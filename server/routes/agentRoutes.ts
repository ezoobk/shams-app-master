import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireFeature } from '../middleware/quotaGuard';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import { buildAgentRateLimiter } from '../middleware/security';
import {
  createAgentDeviceInTx,
  deleteOrRevokeAgentDeviceInTx,
  listAgentDevicesInTx,
  rotateAgentDeviceKeyInTx,
} from '../services/agentDeviceService';
import {
  ingestAgentAttendanceBatchInTx,
  recordAgentHeartbeatInTx,
} from '../services/agentIngestionService';
import { scheduleTenantChangeBroadcast } from './eventsRoutes';
import { assertDeviceQuotaInTx } from '../services/resourceQuotaService';

const createDeviceSchema = z.object({
  name: z.string().trim().min(2, 'اسم الجهاز أو الموقع مطلوب').max(120),
  serialNumber: z.string().trim().max(100).optional(),
  deviceIp: z.string().trim().max(64).optional(),
});

const heartbeatSchema = z.object({
  deviceIp: z.string().trim().max(64).optional(),
  serialNumber: z.string().trim().max(100).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

const batchAttendanceSchema = z.object({
  records: z
    .array(
      z.object({
        deviceUserId: z.string().trim().min(1).max(64),
        badgeNumber: z.string().trim().max(64).nullable().optional(),
        checkTime: z.string().trim().min(8).max(64),
        checkType: z.string().trim().max(16).nullable().optional(),
        verifyCode: z.string().trim().max(32).nullable().optional(),
        sn: z.string().trim().max(100).nullable().optional(),
        source: z.string().trim().max(32).nullable().optional(),
        notes: z.string().trim().max(300).nullable().optional(),
      })
    )
    .min(1, 'يجب أن تحتوي الدفعة على سجل حضور واحد على الأقل')
    .max(500, 'الحد الأقصى للدفعة الواحدة هو 500 سجل'),
});

function requireAdminRole(req: Request, res: Response, next: NextFunction): void {
  const role = req.user?.role;
  if (role !== 'admin' && role !== 'super_admin') {
    res.status(403).json({
      success: false,
      code: 'ADMIN_ROLE_REQUIRED',
      error: 'غير مصرح: إدارة أجهزة البصمة مخصصة لمدير النظام فقط (403 Forbidden).',
    });
    return;
  }
  next();
}

/**
 * Cloud ingestion endpoints for local ZKTeco agent (`/api/agent/*`) and admin device-key
 * lifecycle endpoints (`/api/zkteco/agents*`).
 */
export function createAgentRouter(): Router {
  const router = Router();
  const agentLimiter = buildAgentRateLimiter();

  // ── 1. Local Agent Cloud Ingestion (`/api/agent/*`) ──────────────────────
  router.post(
    '/agent/heartbeat',
    agentLimiter,
    requireFeature('zkteco'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const parsed = heartbeatSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, error: 'بيانات نبضة الجهاز غير صالحة.' });
        return;
      }
      const result = await recordAgentHeartbeatInTx({
        deviceId: req.agentDeviceId || '',
        deviceIp: parsed.data.deviceIp,
        serialNumber: parsed.data.serialNumber,
        metadata: parsed.data.metadata,
      });
      res.json({ success: true, data: result });
    })
  );

  router.post(
    '/agent/attendance/batch',
    agentLimiter,
    requireFeature('zkteco'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const parsed = batchAttendanceSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_ATTENDANCE_BATCH',
          error: parsed.error.issues[0]?.message || 'بيانات دفعة الحضور غير صالحة.',
        });
        return;
      }

      const tenantId = req.tenantContext?.tenantId ?? '';
      const result = await ingestAgentAttendanceBatchInTx({
        tenantId,
        deviceId: req.agentDeviceId || '',
        records: parsed.data.records,
      });

      if (result.insertedCount > 0) {
        scheduleTenantChangeBroadcast(res, tenantId, 'hr_attendance_logs');
      }

      res.json({ success: true, data: result });
    })
  );

  // ── 2. Admin Agent Devices Management (`/api/zkteco/agents*`) ────────────
  router.get(
    '/zkteco/agents',
    requireAdminRole,
    requireFeature('zkteco'),
    ...withTenantTxRoute(async (_req: Request, res: Response) => {
      const agents = await listAgentDevicesInTx();
      res.json({ success: true, data: agents });
    })
  );

  router.post(
    '/zkteco/agents',
    requireAdminRole,
    requireFeature('zkteco'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const parsed = createDeviceSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_AGENT_DEVICE_INPUT',
          error: parsed.error.issues[0]?.message || 'بيانات جهاز البصمة غير صالحة.',
        });
        return;
      }
      const tenantId = req.tenantContext?.tenantId ?? '';
      const createdBy = req.user?.username || req.user?.id || 'admin';
      await assertDeviceQuotaInTx(tenantId);
      const result = await createAgentDeviceInTx({
        tenantId,
        name: parsed.data.name,
        serialNumber: parsed.data.serialNumber,
        deviceIp: parsed.data.deviceIp,
        createdBy,
      });
      res.status(201).json({ success: true, data: result });
    })
  );

  router.post(
    '/zkteco/agents/:id/rotate-key',
    requireAdminRole,
    requireFeature('zkteco'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const deviceId = typeof req.params.id === 'string' ? req.params.id : '';
      const rotated = await rotateAgentDeviceKeyInTx(deviceId);
      res.json({ success: true, data: rotated });
    })
  );

  router.delete(
    '/zkteco/agents/:id',
    requireAdminRole,
    requireFeature('zkteco'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const deviceId = typeof req.params.id === 'string' ? req.params.id : '';
      const mode = req.query.mode === 'revoke' ? 'revoke' : 'delete';
      const result = await deleteOrRevokeAgentDeviceInTx(deviceId, mode);
      res.json({ success: true, data: result });
    })
  );

  return router;
}
