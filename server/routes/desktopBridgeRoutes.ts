import { Router, type Request, type Response } from 'express';
import { getStoreObject, setStoreObject } from '../db/repos/collectionRepo';
import { TABLE_DEFINITIONS } from '../db/repos/tableDefinitions';
import { requireTenantContext, txQuery } from '../db/tenantContext';
import { requireFeature } from '../middleware/quotaGuard';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import { hasStorePermissionInTx, PermissionDeniedError } from '../middleware/tablePermission';
import { getTenantAgentStatsSummaryInTx } from '../services/agentDeviceService';
import { stripUserSecrets } from './authRoutes';

function isAdminRole(role: string | undefined): boolean {
  return role === 'admin' || role === 'super_admin';
}

async function assertStoreKey(req: Request, key: string, action: 'read' | 'write'): Promise<void> {
  if (!(await hasStorePermissionInTx(req, key, action))) throw new PermissionDeniedError();
}

function sendNotImplemented(res: Response, code: string, error: string): void {
  res.status(501).json({ success: false, code, error });
}

/**
 * Web-server replacements for desktop/Electron-specific routes:
 * - ZKTeco settings/stats persist in PostgreSQL `store`; hardware sync returns 501 `AGENT_REQUIRED`.
 * - Backups support RLS-scoped JSON export via `/api/backups/export`; local SQLite file ops return 501.
 * - `/api/render-pdf` returns 501 `WEB_PRINT_FALLBACK` so frontend falls back cleanly to client PDF.
 */
export function createDesktopBridgeRouter(): Router {
  const router = Router();

  router.post('/render-pdf', (_req: Request, res: Response) => {
    sendNotImplemented(
      res,
      'WEB_PRINT_FALLBACK',
      'التوليد الخادمي للـ PDF عبر Electron غير متاح في خادم الويب؛ يُرجى استخدام التصدير المحلي في المتصفح.'
    );
  });

  // ── ZKTeco Biometric Bridge ────────────────────────────────────────────────
  router.get('/zkteco/test', requireFeature('zkteco'), (_req: Request, res: Response) => {
    sendNotImplemented(
      res,
      'AGENT_REQUIRED',
      'فحص الاتصال المباشر بأجهزة البصمة (ZKTeco) يتطلب تشغيل وكيل الشبكة المحلي أو تطبيق سطح المكتب.'
    );
  });

  router.post('/zkteco/sync', requireFeature('zkteco'), (_req: Request, res: Response) => {
    sendNotImplemented(
      res,
      'AGENT_REQUIRED',
      'السحب المباشر لبصمات الموظفين من الجهاز أو ملف (.mdb) يتطلب تشغيل وكيل الشبكة المحلي.'
    );
  });

  router.get(
    '/zkteco/stats',
    requireFeature('zkteco'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      await assertStoreKey(req, 'zk_sync_stats', 'read');
      const stats = await getStoreObject('zk_sync_stats');
      const lastSync = await getStoreObject('zk_last_sync');
      const agentSummary = await getTenantAgentStatsSummaryInTx();
      res.json({
        success: true,
        data: {
          lastSync,
          stats,
          directSyncSupported: false,
          mode: 'cloud_pg',
          ...agentSummary,
        },
      });
    })
  );

  router.get(
    '/zkteco/settings',
    requireFeature('zkteco'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      await assertStoreKey(req, 'shams_hr_settings', 'read');
      const settings = await getStoreObject('shams_hr_settings');
      res.json({ success: true, data: settings });
    })
  );

  router.post(
    '/zkteco/settings',
    requireFeature('zkteco'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      await assertStoreKey(req, 'shams_hr_settings', 'write');
      await setStoreObject('shams_hr_settings', req.body);
      res.json({ success: true });
    })
  );

  // ── Cloud Tenant JSON Export & Local Backup 501 Bridges ───────────────────
  router.get(
    '/backups/export',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      // The export holds every table of the company: same permission as the backups page.
      await assertStoreKey(req, 'shams_backup_config', 'read');
      const ctx = requireTenantContext();
      const tablesData: Record<string, unknown[]> = {};

      for (const tableName of Object.keys(TABLE_DEFINITIONS)) {
        if (tableName === 'users') {
          const usersRes = await txQuery<Record<string, unknown>>(
            'SELECT id, tenant_id, username, display_name, role, job_title, permissions, data, is_active, created_at, updated_at FROM public.users ORDER BY username ASC, id ASC'
          );
          tablesData.users = usersRes.rows.map((r) => stripUserSecrets(r));
          continue;
        }
        const rowsRes = await txQuery<Record<string, unknown>>(`SELECT * FROM public.${tableName}`);
        tablesData[tableName] = rowsRes.rows;
      }

      const storeRes = await txQuery<{ key: string; value: unknown }>(
        'SELECT key, value FROM public.store ORDER BY key ASC'
      );
      const countersRes = await txQuery<{ counter_key: string; current_value: string | number }>(
        'SELECT counter_key, current_value FROM public.tenant_counters ORDER BY counter_key ASC'
      );

      const storeObj: Record<string, unknown> = {};
      for (const s of storeRes.rows) storeObj[s.key] = s.value;

      const countersObj: Record<string, number> = {};
      for (const c of countersRes.rows) countersObj[c.counter_key] = Number(c.current_value);

      const dateTag = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Disposition', `attachment; filename="shams-backup-${dateTag}.json"`);
      res.json({
        success: true,
        tenantId: ctx.tenantId,
        exportedAt: new Date().toISOString(),
        version: 'pg-rls-json-v1',
        tables: tablesData,
        store: storeObj,
        counters: countersObj,
      });
    })
  );

  router.get(
    '/backups',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      await assertStoreKey(req, 'shams_backup_config', 'read');
      const cfg = (await getStoreObject<Record<string, unknown>>('shams_backup_config')) ?? {
        autoBackupEnabled: false,
        time1: '02:00',
        time2: '14:00',
      };
      res.json({
        success: true,
        data: [],
        backupFolder: 'cloud-postgresql',
        config: cfg,
        exportEndpoint: '/api/backups/export',
      });
    })
  );

  router.get(
    '/backups/config',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      await assertStoreKey(req, 'shams_backup_config', 'read');
      const cfg = (await getStoreObject<Record<string, unknown>>('shams_backup_config')) ?? {
        autoBackupEnabled: false,
        time1: '02:00',
        time2: '14:00',
      };
      res.json({ success: true, data: cfg, backupFolder: 'cloud-postgresql' });
    })
  );

  router.post(
    '/backups/config',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      if (!isAdminRole(req.user?.role)) {
        res.status(403).json({ success: false, error: 'صلاحية مدير مطلوبة لتعديل إعدادات النسخ الاحتياطي' });
        return;
      }
      await setStoreObject('shams_backup_config', req.body);
      res.json({ success: true, data: req.body });
    })
  );

  router.post('/backups/create', (_req: Request, res: Response) => {
    sendNotImplemented(res, 'LOCAL_BACKUP_UNAVAILABLE', 'إنشاء ملفات SQLite المحلية غير متاح في السحابة؛ استخدم /api/backups/export لتصدير بيانات المنشأة بصيغة JSON.');
  });
  router.post('/backups/restore', (_req: Request, res: Response) => {
    sendNotImplemented(res, 'LOCAL_BACKUP_UNAVAILABLE', 'الاستعادة المباشرة لملفات SQLite غير متاحة في الخادم السحابي متعدد المستأجرين.');
  });
  router.post('/backups/test-destination', (_req: Request, res: Response) => {
    sendNotImplemented(res, 'LOCAL_BACKUP_UNAVAILABLE', 'فحص المسارات المحلية متاح فقط في خادم سطح المكتب.');
  });
  router.post('/backups/test-gdrive', (_req: Request, res: Response) => {
    sendNotImplemented(res, 'LOCAL_BACKUP_UNAVAILABLE', 'تكامل النسخ السحابي التلقائي غير مفعل محلياً في هذه المرحلة.');
  });
  router.get('/backups/detect-gdrive', (_req: Request, res: Response) => {
    sendNotImplemented(res, 'LOCAL_BACKUP_UNAVAILABLE', 'اكتشاف مجلدات Google Drive المحلية متاح فقط على سطح المكتب.');
  });
  router.get('/backups/download/:fileName', (_req: Request, res: Response) => {
    sendNotImplemented(res, 'LOCAL_BACKUP_UNAVAILABLE', 'تنزيل ملفات SQLite المحلية غير متاح في السحابة؛ استخدم /api/backups/export.');
  });
  router.delete('/backups/:fileName', (_req: Request, res: Response) => {
    sendNotImplemented(res, 'LOCAL_BACKUP_UNAVAILABLE', 'حذف ملفات النسخ المحلية غير متاح في خادم الويب السحابي.');
  });

  return router;
}
