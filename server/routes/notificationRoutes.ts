import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { isValidUuid } from '../db/tenantContext';
import { requireFeature } from '../middleware/quotaGuard';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import { buildNotificationTestRateLimiter } from '../middleware/security';
import { PLATFORM_NAME_AR } from '../../src/config/platformBrand';
import { queueNotificationInTxAndSchedule } from '../services/notifications/notificationDispatcher';
import {
  getNotificationSettingsInTx,
  listNotificationLogsInTx,
  listNotificationTemplatesInTx,
  upsertNotificationSettingsInTx,
  upsertNotificationTemplatesInTx,
} from '../services/notifications/notificationService';

function requireNotificationAdmin(req: Request, res: Response, next: NextFunction): void {
  const role = req.user?.role;
  if (role !== 'admin' && role !== 'super_admin') {
    res.status(403).json({
      success: false,
      code: 'ADMIN_ROLE_REQUIRED',
      error: 'غير مصرح: إدارة إعدادات وسجل الإشعارات مخصصة لمدير الشركة فقط (403 Forbidden).',
    });
    return;
  }
  next();
}

const updateSettingsSchema = z.object({
  isEnabled: z.boolean(),
  defaultChannel: z.enum(['whatsapp', 'sms']).default('whatsapp'),
  providerType: z.enum(['mock', 'whatsapp_cloud', 'sms_http']).default('mock'),
  whatsappPhoneNumberId: z.string().max(80).nullable().optional(),
  smsGatewayUrl: z.string().max(500).nullable().optional(),
  smsSenderId: z.string().max(40).nullable().optional(),
  defaultAdminPhone: z.string().max(32).nullable().optional(),
  apiToken: z.string().max(1000).nullable().optional(),
});

const templateItemSchema = z.object({
  eventType: z.enum([
    'invoice_created',
    'subscription_activated',
    'subscription_expiry',
    'voucher_disbursement',
  ]),
  channel: z.enum(['whatsapp', 'sms']),
  isActive: z.boolean(),
  bodyTemplate: z.string().trim().min(3, 'نص القالب قصير جداً').max(1500),
});

const updateTemplatesSchema = z.object({
  templates: z.array(templateItemSchema).min(1).max(10),
});

const testNotificationSchema = z.object({
  recipientPhone: z.string().trim().min(7, 'رقم الهاتف مطلوب'),
  channel: z.enum(['whatsapp', 'sms']).optional(),
  message: z.string().trim().max(1000).optional(),
});

export function createNotificationRouter(): Router {
  const router = Router();
  const testLimiter = buildNotificationTestRateLimiter();
  const guards = [requireNotificationAdmin, requireFeature('notifications')];

  router.get(
    '/notifications/settings',
    ...guards,
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      if (!tenantId || !isValidUuid(tenantId)) {
        res.status(403).json({ success: false, error: 'سياق الشركة غير متاح (403).' });
        return;
      }
      const settings = await getNotificationSettingsInTx(tenantId);
      res.json({ success: true, data: settings });
    })
  );

  router.put(
    '/notifications/settings',
    ...guards,
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      const userId = req.user?.id ?? 'admin';
      if (!tenantId || !isValidUuid(tenantId)) {
        res.status(403).json({ success: false, error: 'سياق الشركة غير متاح (403).' });
        return;
      }
      const parsed = updateSettingsSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_NOTIFICATION_SETTINGS',
          error: parsed.error.issues[0]?.message || 'بيانات إعدادات الإشعارات غير صالحة.',
        });
        return;
      }
      const saved = await upsertNotificationSettingsInTx(tenantId, userId, parsed.data);
      res.json({ success: true, data: saved });
    })
  );

  router.get(
    '/notifications/templates',
    ...guards,
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      if (!tenantId || !isValidUuid(tenantId)) {
        res.status(403).json({ success: false, error: 'سياق الشركة غير متاح (403).' });
        return;
      }
      const templates = await listNotificationTemplatesInTx(tenantId);
      res.json({ success: true, data: templates });
    })
  );

  router.put(
    '/notifications/templates',
    ...guards,
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      const userId = req.user?.id ?? 'admin';
      if (!tenantId || !isValidUuid(tenantId)) {
        res.status(403).json({ success: false, error: 'سياق الشركة غير متاح (403).' });
        return;
      }
      const parsed = updateTemplatesSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_NOTIFICATION_TEMPLATES',
          error: parsed.error.issues[0]?.message || 'بيانات قوالب الإشعارات غير صالحة.',
        });
        return;
      }
      const updated = await upsertNotificationTemplatesInTx(tenantId, userId, parsed.data.templates);
      res.json({ success: true, data: updated });
    })
  );

  router.post(
    '/notifications/test',
    ...guards,
    testLimiter,
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      const userId = req.user?.id ?? 'admin';
      if (!tenantId || !isValidUuid(tenantId)) {
        res.status(403).json({ success: false, error: 'سياق الشركة غير متاح (403).' });
        return;
      }
      const parsed = testNotificationSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_TEST_NOTIFICATION_INPUT',
          error: parsed.error.issues[0]?.message || 'بيانات الإرسال التجريبي غير صالحة.',
        });
        return;
      }

      const message =
        parsed.data.message ||
        `رسالة اختبار من ${PLATFORM_NAME_AR}: تم ربط خدمة إشعارات WhatsApp / SMS لشركتك بنجاح.`;

      const queued = await queueNotificationInTxAndSchedule(
        {
          tenantId,
          eventType: 'manual_test',
          recipientPhone: parsed.data.recipientPhone,
          channelOverride: parsed.data.channel,
          customMessage: message,
          dedupKey: null,
          requireEnabled: false,
        },
        userId
      );

      res.once('finish', () => {
        if (res.statusCode === 202) {
          queued.schedule();
        }
      });

      res.status(202).json({
        success: true,
        data: queued.reserved.log,
      });
    })
  );

  router.get(
    '/notifications/logs',
    ...guards,
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      if (!tenantId || !isValidUuid(tenantId)) {
        res.status(403).json({ success: false, error: 'سياق الشركة غير متاح (403).' });
        return;
      }
      const rawLimit = typeof req.query.limit === 'string' ? Number.parseInt(req.query.limit, 10) : 50;
      const limit = Number.isFinite(rawLimit) ? rawLimit : 50;
      const logs = await listNotificationLogsInTx(tenantId, limit);
      res.json({ success: true, data: logs });
    })
  );

  return router;
}
