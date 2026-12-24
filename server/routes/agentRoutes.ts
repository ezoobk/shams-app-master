import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { requireFeature } from '../middleware/quotaGuard';
import { withTenantTxRoute, wrapAsyncHandler } from '../middleware/routeHelpers';
import { buildAgentPairingRateLimiter, buildAgentRateLimiter } from '../middleware/security';
import { currentUserInTx } from '../middleware/tablePermission';
import { agentInstallerPath, agentInstallerSize, isInstallerTicketValid, issueInstallerTicket } from '../services/agentInstaller';
import { AgentDeviceError, claimPairingCode, createPairingCodeInTx, stopActiveAgentInTx } from '../services/agentDeviceService';
import { ingestAgentAttendanceBatchInTx, recordAgentHeartbeatInTx } from '../services/agentIngestionService';
import {
  createDeviceInTx,
  deleteDeviceInTx,
  getAgentConfigInTx,
  getFingerprintSetupInTx,
  getPunchAlertInTx,
  recordDeviceReportsInTx,
  requestCommandInTx,
  updateDeviceInTx,
} from '../services/fingerprintDeviceService';
import { scheduleTenantChangeBroadcast } from './eventsRoutes';

const deviceSchema = z.object({
  name: z.string().trim().min(2, 'اكتب اسم الجهاز أو مكانه').max(120),
  ip: z.string().trim().min(7, 'اكتب عنوان الجهاز').max(15, 'عنوان الجهاز غير صحيح'),
  port: z.coerce.number().int().min(1, 'المنفذ غير صحيح').max(65535, 'المنفذ غير صحيح').default(4370),
  commKey: z
    .string()
    .trim()
    .regex(/^\d{0,9}$/, 'كلمة مرور الاتصال أرقام فقط')
    .optional(),
});

const commandSchema = z.object({ command: z.enum(['test', 'pull']) });

const networksSchema = z.array(z.string().trim().max(40)).max(20);

const claimSchema = z.object({
  code: z.string().trim().min(1, 'اكتب رمز الربط').max(20, 'رمز الربط غير صحيح'),
  hostName: z.string().trim().min(1).max(120),
  networks: networksSchema.default([]),
  agentVersion: z.string().trim().max(40).default(''),
});

const text = (max: number) => z.string().max(max).nullable().optional();

const heartbeatSchema = z.object({
  hostName: z.string().trim().max(120).optional(),
  networks: networksSchema.optional(),
  agentVersion: z.string().trim().max(40).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
  devices: z
    .array(
      z.object({
        id: z.string().max(64),
        ok: z.boolean(),
        errorCode: text(40),
        error: text(300),
        serialNumber: text(100),
        model: text(100),
        logCount: z.number().int().min(0).nullable().optional(),
        lastPunchAt: text(30),
        commandId: text(64),
        message: text(300),
      })
    )
    .max(50)
    .optional(),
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

/** Company admins only, by the role saved now: an admin moved to another role loses the page at once. */
function adminRoute(handler: (req: Request, res: Response) => Promise<unknown>) {
  const denied = (res: Response): void => {
    res.status(403).json({
      success: false,
      code: 'ADMIN_ROLE_REQUIRED',
      error: 'إعداد أجهزة البصمة متاح لمدير الشركة فقط.',
    });
  };
  const isAdmin = (role: string | undefined): boolean => role === 'admin' || role === 'super_admin';
  return [
    (req: Request, res: Response, next: NextFunction): void => {
      if (isAdmin(req.user?.role)) next();
      else denied(res);
    },
    requireFeature('zkteco'),
    ...withTenantTxRoute(async (req, res) => {
      if (!isAdmin((await currentUserInTx(req))?.role)) denied(res);
      else await handler(req, res);
    }),
  ];
}

function parseBody<T>(schema: z.ZodType<T>, req: Request): T {
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    throw new AgentDeviceError(400, 'INVALID_INPUT', parsed.error.issues[0]?.message || 'البيانات غير صالحة.');
  }
  return parsed.data;
}

const idOf = (req: Request): string => (typeof req.params.id === 'string' ? req.params.id : '');
const tenantOf = (req: Request): string => req.tenantContext?.tenantId ?? '';
const actorOf = (req: Request): string => req.user?.username || req.user?.id || 'admin';

/**
 * Fingerprint devices of a company: the agent's own endpoints (`/api/agent/*`), linking it with a one-time
 * code, and the settings page (`/api/zkteco/*`) for the company admin.
 */
export function createAgentRouter(): Router {
  const router = Router();
  const agentLimiter = buildAgentRateLimiter();

  // ── The agent, with its key ──────────────────────────────────────────────
  router.post(
    '/agent/heartbeat',
    agentLimiter,
    requireFeature('zkteco'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const input = parseBody(heartbeatSchema, req);
      const agent = await recordAgentHeartbeatInTx({ deviceId: req.agentDeviceId || '', ...input });
      await recordDeviceReportsInTx(input.devices ?? []);
      res.json({ success: true, data: { ...agent, config: await getAgentConfigInTx() } });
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

  // ── Linking the agent: the code is its only credential until it gets a key ─
  router.post(
    '/public/agent-pairing/claim',
    buildAgentPairingRateLimiter(),
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const claimed = await claimPairingCode(parseBody(claimSchema, req));
      res.json({ success: true, data: claimed });
    })
  );

  router.get('/public/agent-installer', (req: Request, res: Response) => {
    const ticket = typeof req.query.ticket === 'string' ? req.query.ticket : '';
    if (!isInstallerTicketValid(ticket) || agentInstallerSize() === null) {
      res.status(404).json({ success: false, error: 'انتهت صلاحية رابط التنزيل. أعد التنزيل من إعدادات البصمة.' });
      return;
    }
    res.download(agentInstallerPath(), 'DuhaAgentSetup.exe', { cacheControl: false });
  });

  // ── The company admin's settings page ────────────────────────────────────
  router.get(
    '/zkteco/setup',
    ...adminRoute(async (_req, res) => {
      res.json({ success: true, data: { ...(await getFingerprintSetupInTx()), installerSize: agentInstallerSize() } });
    })
  );

  router.get(
    '/zkteco/alert',
    ...adminRoute(async (_req, res) => {
      res.json({ success: true, data: await getPunchAlertInTx() });
    })
  );

  router.post(
    '/zkteco/installer-link',
    ...adminRoute(async (_req, res) => {
      if (agentInstallerSize() === null) {
        throw new AgentDeviceError(404, 'INSTALLER_NOT_BUILT', 'ملف التثبيت غير متاح على الموقع حالياً. تواصل مع الدعم.');
      }
      res.json({ success: true, data: { url: `/api/public/agent-installer?ticket=${issueInstallerTicket()}` } });
    })
  );

  router.post(
    '/zkteco/pairing-code',
    ...adminRoute(async (req, res) => {
      res.status(201).json({ success: true, data: await createPairingCodeInTx(tenantOf(req), actorOf(req)) });
    })
  );

  router.post(
    '/zkteco/agent/stop',
    ...adminRoute(async (_req, res) => {
      await stopActiveAgentInTx();
      res.json({ success: true });
    })
  );

  router.post(
    '/zkteco/devices',
    ...adminRoute(async (req, res) => {
      const device = await createDeviceInTx(tenantOf(req), parseBody(deviceSchema, req), actorOf(req));
      res.status(201).json({ success: true, data: device });
    })
  );

  router.put(
    '/zkteco/devices/:id',
    ...adminRoute(async (req, res) => {
      res.json({ success: true, data: await updateDeviceInTx(idOf(req), parseBody(deviceSchema, req)) });
    })
  );

  router.delete(
    '/zkteco/devices/:id',
    ...adminRoute(async (req, res) => {
      await deleteDeviceInTx(idOf(req));
      res.json({ success: true });
    })
  );

  router.post(
    '/zkteco/devices/:id/command',
    ...adminRoute(async (req, res) => {
      const { command } = parseBody(commandSchema, req);
      res.json({ success: true, data: await requestCommandInTx(idOf(req), command) });
    })
  );

  return router;
}
