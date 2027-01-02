import bcrypt from 'bcrypt';
import { Router, type Request, type Response } from 'express';
import { getPool } from '../db/pool';
import {
  getById,
  getStoreObject,
  setStoreObject,
  upsertCollection,
} from '../db/repos/collectionRepo';
import { numberingForIndustry } from '../../src/config/productionBatch';
import { requireTenantContext, runInTenantTransaction, txQuery, withOwnPlatformAccountInTx } from '../db/tenantContext';
import { signAuthToken } from '../middleware/auth';
import { withTenantTxRoute, wrapAsyncHandler } from '../middleware/routeHelpers';
import {
  buildRegisterRateLimiter,
  buildSlugCheckRateLimiter,
} from '../middleware/security';
import { stripUserSecrets } from './authRoutes';
import { scheduleTenantChangeBroadcast } from './eventsRoutes';
import {
  RESERVED_TENANT_SLUGS,
  mapTenantRow,
  onboardingUpdateSchema,
  registerTenantSchema,
  tenantSlugSchema,
  type RegisteredTenantRow,
  type TenantRow,
} from './onboardingSchemas';

export { RESERVED_TENANT_SLUGS, TENANT_SLUG_REGEX } from './onboardingSchemas';

/**
 * Multi-tenant self-registration and company onboarding routes strictly backed by
 * hardened SECURITY DEFINER functions and RLS-isolated `setStoreObject` persistence.
 */
export function createOnboardingRouter(): Router {
  const router = Router();
  const slugCheckLimiter = buildSlugCheckRateLimiter();
  const registerLimiter = buildRegisterRateLimiter();

  router.get(
    '/onboarding/check-slug',
    slugCheckLimiter,
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const rawSlug = typeof req.query.slug === 'string' ? req.query.slug : '';
      const normalized = rawSlug.trim().toLowerCase();

      if (RESERVED_TENANT_SLUGS.has(normalized)) {
        res.status(400).json({
          success: false,
          available: false,
          reason: 'reserved',
          error: `المعرّف "${normalized}" محجوز للنظام ولا يمكن استخدامه.`,
        });
        return;
      }

      const parsed = tenantSlugSchema.safeParse(rawSlug);
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          available: false,
          reason: 'invalid',
          error: parsed.error.issues[0]?.message || 'صيغة معرّف الشركة غير صالحة.',
        });
        return;
      }

      const pool = getPool();
      const existsRes = await pool.query<{ exists: boolean }>(
        'SELECT public.public_check_tenant_slug($1) AS exists',
        [parsed.data]
      );
      const exists = Boolean(existsRes.rows[0]?.exists);

      res.json({
        success: true,
        data: {
          slug: parsed.data,
          available: !exists,
          reason: exists ? 'taken' : 'available',
        },
      });
    })
  );

  router.post(
    '/auth/register',
    registerLimiter,
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const parsed = registerTenantSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: parsed.error.issues[0]?.message || 'بيانات التسجيل غير مكتملة أو غير صالحة.',
        });
        return;
      }

      const input = parsed.data;
      const passwordHash = await bcrypt.hash(input.adminPassword, 12);
      const pool = getPool();

      let registered: RegisteredTenantRow | undefined;
      try {
        // NULL days: the database sets the length of the free trial (migration 043).
        const result = await pool.query<RegisteredTenantRow>(
          'SELECT * FROM public.public_register_tenant($1, $2, $3, $4, $5, $6, $7, $8, $9, NULL, $10)',
          [
            input.companyName,
            input.companyNameEn,
            input.slug ?? null,
            input.adminUsername,
            input.adminDisplayName,
            input.adminJobTitle,
            passwordHash,
            input.invoicePrefix,
            input.currency,
            input.industry,
          ]
        );
        registered = result.rows[0];
      } catch (err: unknown) {
        const pgErr = err as { code?: string; constraint?: string };
        if (pgErr.code === '23505') {
          const isUsernameDup = (pgErr.constraint || '').toLowerCase().includes('username');
          res.status(409).json({
            success: false,
            error: isUsernameDup
              ? 'اسم المستخدم مستخدم بالفعل، يرجى اختيار اسم آخر'
              : `معرّف الشركة "${input.slug ?? ''}" مستخدم بالفعل، يرجى اختيار معرّف آخر.`,
          });
          return;
        }
        if (pgErr.code === '22023') {
          res.status(400).json({
            success: false,
            error: 'بيانات التسجيل أو معرّف الشركة غير صالحة أو محجوزة للنظام.',
          });
          return;
        }
        throw err;
      }

      if (!registered) {
        throw new Error('[Onboarding] لم يتم إرجاع سجل المنشأة الجديدة من قاعدة البيانات.');
      }

      // New companies start with the usual numbering of their activity; without it, one number per unit.
      if (numberingForIndustry(input.industry) === 'batch') {
        try {
          await runInTenantTransaction(
            () =>
              txQuery(
                `UPDATE public.store SET value = value || '{"workOrderNumbering":"batch"}'::jsonb, updated_at = NOW()
                 WHERE key = 'shams_appSettings'`
              ),
            { context: { tenantId: registered.tenant_id, isSuperAdmin: false, userId: registered.user_id, role: 'admin' } }
          );
        } catch (err) {
          console.warn('[Onboarding] لم يُحفظ ترقيم أوامر التصنيع المعتاد:', err instanceof Error ? err.message : err);
        }
      }

      const token = signAuthToken({
        id: registered.user_id,
        uid: registered.user_uid,
        username: registered.username,
        displayName: registered.display_name,
        role: 'admin',
        tenantId: registered.tenant_id,
        permissions: registered.permissions ?? undefined,
      });

      const safeUser = {
        id: registered.user_id,
        uid: registered.user_uid,
        username: registered.username,
        displayName: registered.display_name,
        role: 'admin',
        jobTitle: input.adminJobTitle,
        permissions: registered.permissions ?? {},
        tenantId: registered.tenant_id,
      };

      const tenant = {
        id: registered.tenant_id,
        name: registered.tenant_name,
        slug: registered.tenant_slug,
        plan: registered.plan,
        status: registered.status,
        trialEndsAt: registered.trial_ends_at,
        maxUsers: registered.max_users,
        onboardingCompleted: registered.onboarding_completed,
      };

      res.status(201).json({
        success: true,
        data: { token, user: safeUser, tenant },
        token,
        user: safeUser,
      });
    })
  );

  router.get(
    '/tenant/profile',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      if (!tenantId) {
        res.status(404).json({ success: false, error: 'سجل المنشأة غير موجود' });
        return;
      }

      const result = await txQuery<TenantRow>(
        `SELECT id, name, slug, plan, status, trial_ends_at, max_users,
                onboarding_completed, onboarding_completed_at, settings
         FROM public.tenants
         WHERE id = $1
         LIMIT 1`,
        [tenantId]
      );
      const row = result.rows[0];
      if (!row) {
        res.status(404).json({ success: false, error: 'سجل المنشأة غير موجود' });
        return;
      }
      res.json({ success: true, data: mapTenantRow(row) });
    })
  );

  router.put(
    '/tenant/onboarding',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      if (req.user?.role !== 'admin' && req.user?.role !== 'super_admin') {
        res.status(403).json({
          success: false,
          error: 'غير مصرح: صلاحية المدير مطلوبة لتحديث إعدادات المنشأة',
        });
        return;
      }

      const parsed = onboardingUpdateSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: parsed.error.issues[0]?.message || 'بيانات إعداد المنشأة غير صالحة.',
        });
        return;
      }

      const ctx = requireTenantContext();
      if (!ctx.tenantId) {
        res.status(403).json({ success: false, error: 'سياق المستأجر مطلوب.' });
        return;
      }

      const input = parsed.data;
      const existingSettings =
        (await getStoreObject<Record<string, unknown>>('shams_appSettings')) ?? {};

      const mergedSettings: Record<string, unknown> = {
        ...existingSettings,
        companyNameAr: input.companyName ?? existingSettings.companyNameAr ?? '',
        companyNameEn: input.companyNameEn ?? existingSettings.companyNameEn ?? '',
        address: input.address ?? existingSettings.address ?? '',
        phones: input.phones ?? existingSettings.phones ?? '',
        cr: input.cr ?? existingSettings.cr ?? '',
        email: input.email ?? existingSettings.email ?? '',
        website: input.website ?? existingSettings.website ?? '',
        logoBase64:
          input.logoBase64 !== undefined ? input.logoBase64 : (existingSettings.logoBase64 ?? null),
        invoicePrefix: input.invoicePrefix ?? existingSettings.invoicePrefix ?? 'Ref',
        currency: input.currency ?? existingSettings.currency ?? 'د.ل',
        outboundLogPath: existingSettings.outboundLogPath ?? null,
        printScale: existingSettings.printScale ?? 90,
      };

      // Persists via setStoreObject so logoBase64 passes through dehydrateSignedUrlsDeep cleanly
      await setStoreObject('shams_appSettings', mergedSettings);

      let updatedUser: Record<string, unknown> | undefined;
      if (input.stamp !== undefined || input.signature !== undefined) {
        const currentProfile = await getById('users', req.user.id);
        if (currentProfile) {
          const nextUser = {
            ...currentProfile,
            id: req.user.id,
            ...(input.stamp !== undefined ? { stamp: input.stamp } : {}),
            ...(input.signature !== undefined ? { signature: input.signature } : {}),
          };
          await withOwnPlatformAccountInTx(() => upsertCollection('users', [nextUser]));
          const hydratedUser = await getById('users', req.user.id);
          if (hydratedUser) {
            updatedUser = { ...stripUserSecrets(hydratedUser), tenantId: ctx.tenantId };
          }
          scheduleTenantChangeBroadcast(res, ctx.tenantId, 'users');
        }
      }

      const settingsPatch = {
        currency: mergedSettings.currency,
        invoicePrefix: mergedSettings.invoicePrefix,
        companyNameEn: mergedSettings.companyNameEn,
      };

      const updatedTenantRes = await txQuery<TenantRow>(
        `UPDATE public.tenants
         SET name = COALESCE($1, name),
             settings = COALESCE(settings, '{}'::jsonb) || $2::jsonb,
             onboarding_completed = CASE WHEN $3 THEN TRUE ELSE onboarding_completed END,
             onboarding_completed_at = CASE
               WHEN $3 THEN COALESCE(onboarding_completed_at, NOW())
               ELSE onboarding_completed_at
             END,
             updated_at = NOW()
         WHERE id = $4
         RETURNING id, name, slug, plan, status, trial_ends_at, max_users,
                   onboarding_completed, onboarding_completed_at, settings`,
        [input.companyName ?? null, JSON.stringify(settingsPatch), input.markCompleted, ctx.tenantId]
      );

      scheduleTenantChangeBroadcast(res, ctx.tenantId, 'shams_appSettings');
      const freshSettings = await getStoreObject<Record<string, unknown>>('shams_appSettings');

      res.json({
        success: true,
        data: {
          tenant: updatedTenantRes.rows[0] ? mapTenantRow(updatedTenantRes.rows[0]) : null,
          settings: freshSettings ?? mergedSettings,
          ...(updatedUser ? { user: updatedUser } : {}),
        },
      });
    })
  );

  return router;
}
