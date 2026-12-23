import { assertTenantFeatureInTx } from '../middleware/quotaGuard';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { hasPagePermission } from '../middleware/pagePermission';
import { withTenantTxRoute, wrapAsyncHandler } from '../middleware/routeHelpers';
import {
  getOwnPublicProfileInTx,
  getShowcaseLogo,
  listShowcaseCompanies,
  saveOwnPublicProfileInTx,
} from '../services/publicProfileService';
import { PUBLIC_PROFILE_LIMITS, normalizeWebsite } from '../../src/config/publicProfile';

const text = (max: number, label: string) =>
  z.string().trim().max(max, `${label}: الحد الأقصى ${max} حرفاً.`).default('');

const profileSchema = z
  .object({
    isListed: z.boolean(),
    displayName: text(PUBLIC_PROFILE_LIMITS.displayName, 'الاسم'),
    tagline: text(PUBLIC_PROFILE_LIMITS.tagline, 'العبارة المختصرة'),
    about: text(PUBLIC_PROFILE_LIMITS.about, 'النبذة'),
    industry: text(PUBLIC_PROFILE_LIMITS.industry, 'النشاط'),
    city: text(PUBLIC_PROFILE_LIMITS.city, 'المدينة'),
    phone: text(PUBLIC_PROFILE_LIMITS.phone, 'الهاتف'),
    whatsapp: text(PUBLIC_PROFILE_LIMITS.whatsapp, 'واتساب'),
    email: z.union([z.literal(''), z.string().trim().max(PUBLIC_PROFILE_LIMITS.email).email('البريد الإلكتروني غير صحيح.')]).default(''),
    website: text(PUBLIC_PROFILE_LIMITS.website, 'الموقع'),
    showLogo: z.boolean().default(true),
  })
  .refine((p) => !p.website || normalizeWebsite(p.website), { message: 'رابط الموقع غير صحيح.', path: ['website'] })
  .refine((p) => !p.isListed || p.displayName.length >= 2, {
    message: 'اكتب اسم الشركة قبل إظهارها في صفحة «عملاؤنا».',
    path: ['displayName'],
  });

/** `GET/PUT /api/tenant/public-profile` (company settings) and the public `GET /api/public/showcase*`. */
export function createPublicProfileRouter(): Router {
  const router = Router();

  router.get(
    '/tenant/public-profile',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId;
      if (!tenantId) {
        res.status(403).json({ success: false, error: 'سياق الشركة مطلوب.' });
        return;
      }
      res.json({ success: true, data: await getOwnPublicProfileInTx(tenantId) });
    })
  );

  router.put(
    '/tenant/public-profile',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId;
      if (!tenantId) {
        res.status(403).json({ success: false, error: 'سياق الشركة مطلوب.' });
        return;
      }
      if (!hasPagePermission(req.user, 'settings', 'manage')) {
        res.status(403).json({ success: false, code: 'SETTINGS_MANAGE_REQUIRED', error: 'تعديل الملف العام يحتاج صلاحية إدارة الإعدادات.' });
        return;
      }
      const parsed = profileSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, code: 'INVALID_PUBLIC_PROFILE', error: parsed.error.issues[0]?.message || 'بيانات الملف العام غير صالحة.' });
        return;
      }
      if (parsed.data.isListed) {
        // Listing is a plan module; the profile itself can still be saved unlisted.
        await assertTenantFeatureInTx(req, 'showcase');
      }
      res.json({ success: true, data: await saveOwnPublicProfileInTx(tenantId, parsed.data) });
    })
  );

  router.get(
    '/public/showcase',
    wrapAsyncHandler(async (_req: Request, res: Response) => {
      res.set('Cache-Control', 'public, max-age=60');
      res.json({ success: true, data: await listShowcaseCompanies() });
    })
  );

  router.get(
    '/public/showcase/:slug/logo',
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const slug = typeof req.params.slug === 'string' ? req.params.slug.trim().toLowerCase() : '';
      const logo = /^[a-z0-9-]{1,80}$/.test(slug) ? await getShowcaseLogo(slug) : null;
      if (!logo) {
        res.status(404).end();
        return;
      }
      res.set('Cache-Control', 'public, max-age=300');
      res.set('X-Content-Type-Options', 'nosniff');
      if (logo.kind === 'redirect') {
        res.redirect(302, logo.url);
        return;
      }
      res.type(logo.contentType).send(logo.body);
    })
  );

  return router;
}
