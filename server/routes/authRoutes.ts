import bcrypt from 'bcrypt';
import { Router, type Request, type Response } from 'express';
import { getPool } from '../db/pool';
import { getById, getStoreObject } from '../db/repos/collectionRepo';
import { isValidUuid, runInTenantTransaction, txQuery } from '../db/tenantContext';
import { signAuthToken, signChallengeToken } from '../middleware/auth';
import { withOwnAccountTxRoute, withTenantTxRoute, wrapAsyncHandler } from '../middleware/routeHelpers';
import { PLATFORM_NAME_AR } from '../../src/config/platformBrand';
import { normalizeNavPreferences } from '../../src/config/navPreferences';
import { mergeGuideState, normalizeGuideState } from '../../src/config/guideState';

const ALLOWED_TENANT_STATUSES = new Set(['active', 'trial']);

interface TenantLookupRow {
  id: string;
  name: string;
  slug: string;
  status: string;
  plan: string;
}

interface AuthLoginLookupRow {
  uid: string;
  tenant_id: string | null;
  tenant_slug: string | null;
  tenant_status: string | null;
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  role: string;
  permissions: Record<string, string[]> | null;
  is_active: boolean;
}

interface AppSettingsValue {
  companyName?: string;
  companyNameAr?: string;
  logo?: string;
  logoBase64?: string | null;
  phone?: string;
  phones?: string;
  address?: string;
}

/**
 * Removes sensitive password fields before returning any user record to HTTP callers.
 */
export function stripUserSecrets(user: Record<string, unknown>): Record<string, unknown> {
  const { password: _pw, passwordHash: _ph, password_hash: _ph2, ...safe } = user;
  return safe;
}

function resolveRequestedSlug(req: Request, bodySlug?: unknown): { explicit: string; effective: string } {
  const headerSlug = Array.isArray(req.headers['x-tenant-slug'])
    ? req.headers['x-tenant-slug'][0]
    : req.headers['x-tenant-slug'];
  const rawCandidate =
    typeof bodySlug === 'string' && bodySlug.trim()
      ? bodySlug.trim().toLowerCase()
      : typeof req.query.tenantSlug === 'string' && req.query.tenantSlug.trim()
        ? req.query.tenantSlug.trim().toLowerCase()
        : typeof req.query.tenant === 'string' && req.query.tenant.trim()
          ? req.query.tenant.trim().toLowerCase()
          : typeof headerSlug === 'string' && headerSlug.trim()
            ? headerSlug.trim().toLowerCase()
            : '';

  return {
    explicit: rawCandidate,
    effective: rawCandidate || 'shams',
  };
}

/**
 * Auth and public branding routes powered strictly by `SECURITY DEFINER` database lookups
 * (`public_lookup_tenant_by_slug`, `auth_lookup_user_for_login`) on the `shams_app` pool.
 */
export function createAuthRouter(): Router {
  const router = Router();

  router.get(
    '/public/branding',
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const { explicit: tenantSlug } = resolveRequestedSlug(req);
      const branding = {
        companyName: PLATFORM_NAME_AR,
        logoUrl: null as string | null,
        phone: null as string | null,
        address: null as string | null,
      };

      // Without an explicit tenant, the login screen shows neutral platform branding instead of
      // leaking the default tenant's company name or logo to visitors and new tenants.
      if (!tenantSlug) {
        res.json({ success: true, data: branding });
        return;
      }

      const pool = getPool();
      const lookup = await pool.query<TenantLookupRow>(
        'SELECT id, name, slug, status, plan FROM public.public_lookup_tenant_by_slug($1)',
        [tenantSlug]
      );
      const tenant = lookup.rows[0];

      if (tenant && ALLOWED_TENANT_STATUSES.has(tenant.status) && isValidUuid(tenant.id)) {
        const settings = await runInTenantTransaction(
          async () => getStoreObject<AppSettingsValue>('shams_appSettings'),
          {
            pool,
            context: {
              tenantId: tenant.id,
              isSuperAdmin: false,
              userId: 'public_branding',
              role: 'public',
            },
          }
        );

        if (settings) {
          branding.companyName =
            settings.companyNameAr || settings.companyName || tenant.name || branding.companyName;
          branding.logoUrl = settings.logoBase64 || settings.logo || null;
          branding.phone = settings.phones || settings.phone || null;
          if (settings.address) branding.address = settings.address;
        } else if (tenant.name) {
          branding.companyName = tenant.name;
        }
      }

      res.json({ success: true, data: branding });
    })
  );

  router.post(
    '/auth/login',
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const username = typeof body.username === 'string' ? body.username.trim() : '';
      const password = typeof body.password === 'string' ? body.password : '';
      if (!username || !password) {
        res.status(400).json({ success: false, error: 'اسم المستخدم وكلمة المرور مطلوبان' });
        return;
      }

      const { explicit: explicitSlug } = resolveRequestedSlug(req, body.tenantSlug);

      const pool = getPool();
      const lookup = await pool.query<AuthLoginLookupRow>(
        'SELECT uid, tenant_id, tenant_slug, tenant_status, id, username, display_name, password_hash, role, permissions, is_active FROM public.auth_lookup_user_for_login($1, $2)',
        [username, explicitSlug || null]
      );

      const matched = lookup.rows[0];
      if (!matched || !matched.is_active || !matched.password_hash) {
        res.status(401).json({ success: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
        return;
      }

      if (
        matched.tenant_id !== null &&
        (!matched.tenant_status || !ALLOWED_TENANT_STATUSES.has(matched.tenant_status))
      ) {
        res.status(403).json({ success: false, error: 'حساب المنشأة موقوف أو غير نشط' });
        return;
      }

      const isMatch = await bcrypt.compare(password, matched.password_hash);
      if (!isMatch) {
        res.status(401).json({ success: false, error: 'اسم المستخدم أو كلمة المرور غير صحيحة' });
        return;
      }

      const isSuperAdmin = matched.role === 'super_admin';
      const twoFactorAndProfile = await runInTenantTransaction(
        async () => {
          let totpEnabled = false;
          if (!isSuperAdmin && matched.tenant_id && isValidUuid(matched.tenant_id)) {
            const factorRes = await txQuery<{ is_enabled: boolean }>(
              'SELECT is_enabled FROM public.user_totp_factors WHERE tenant_id = $1 AND user_id = $2 LIMIT 1',
              [matched.tenant_id, matched.id]
            );
            totpEnabled = factorRes.rows[0]?.is_enabled === true;
          }
          if (totpEnabled) {
            return { totpEnabled: true, hydratedProfile: null };
          }
          const hydratedProfile = await getById('users', matched.id);
          return { totpEnabled: false, hydratedProfile };
        },
        {
          pool,
          context: {
            tenantId: matched.tenant_id,
            isSuperAdmin,
            userId: matched.id,
            role: matched.role,
          },
        }
      );

      if (twoFactorAndProfile.totpEnabled) {
        const challengeToken = signChallengeToken({
          id: matched.id,
          uid: matched.uid,
          username: matched.username,
          displayName: matched.display_name,
          role: matched.role,
          tenantId: matched.tenant_id,
          permissions: matched.permissions ?? undefined,
        });
        res.json({
          success: true,
          requiresTwoFactor: true,
          challengeToken,
          data: { requiresTwoFactor: true, challengeToken },
        });
        return;
      }

      const hydratedProfile = twoFactorAndProfile.hydratedProfile;

      const baseSafeUser: Record<string, unknown> = hydratedProfile
        ? stripUserSecrets(hydratedProfile)
        : {
            id: matched.id,
            username: matched.username,
            displayName: matched.display_name,
            role: matched.role,
            permissions: matched.permissions ?? {},
            isActive: matched.is_active,
          };

      const safeUser: Record<string, unknown> = {
        ...baseSafeUser,
        uid: matched.uid,
        tenantId: matched.tenant_id,
        tenantSlug: matched.tenant_slug,
      };

      const token = signAuthToken({
        id: matched.id,
        uid: matched.uid,
        username: matched.username,
        displayName: matched.display_name,
        role: matched.role,
        tenantId: matched.tenant_id,
        permissions: matched.permissions ?? undefined,
      });

      res.json({
        success: true,
        data: { token, user: safeUser, tenantSlug: matched.tenant_slug },
        token,
        user: safeUser,
      });
    })
  );

  router.get(
    '/auth/me',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      if (!req.user) {
        res.status(401).json({ success: false, error: 'غير مسجل الدخول' });
        return;
      }

      const profile = await getById('users', req.user.id);
      const tenantId = req.user.tenantId ?? null;
      let tenantSlug: string | null = null;
      let tenantInfo: TenantLookupRow | null = null;

      if (tenantId && isValidUuid(tenantId)) {
        const tenantRes = await txQuery<TenantLookupRow>(
          `SELECT id, name, slug, status, plan
           FROM public.tenants
           WHERE id = $1
           LIMIT 1`,
          [tenantId]
        );
        tenantInfo = tenantRes.rows[0] ?? null;
        tenantSlug = tenantInfo?.slug ?? null;
      }

      const safeUser = profile
        ? { ...stripUserSecrets(profile), tenantId, ...(tenantSlug ? { tenantSlug } : {}) }
        : stripUserSecrets({ ...req.user, ...(tenantSlug ? { tenantSlug } : {}) });

      res.json({
        success: true,
        data: { user: safeUser, tenantSlug, tenant: tenantInfo },
        user: safeUser,
      });
    })
  );

  router.get(
    '/auth/me/nav-preferences',
    ...withOwnAccountTxRoute(async (req: Request, res: Response) => {
      if (!req.user) {
        res.status(401).json({ success: false, error: 'غير مسجل الدخول' });
        return;
      }
      const result = await txQuery<{ nav_preferences: unknown }>(
        `SELECT nav_preferences FROM public.users
         WHERE id = $1 AND tenant_id IS NOT DISTINCT FROM $2
         LIMIT 1`,
        [req.user.id, req.user.tenantId ?? null]
      );
      res.json({ success: true, data: normalizeNavPreferences(result.rows[0]?.nav_preferences) });
    })
  );

  router.put(
    '/auth/me/nav-preferences',
    ...withOwnAccountTxRoute(async (req: Request, res: Response) => {
      if (!req.user) {
        res.status(401).json({ success: false, error: 'غير مسجل الدخول' });
        return;
      }
      const prefs = normalizeNavPreferences(req.body);
      await txQuery(
        `UPDATE public.users SET nav_preferences = $3::jsonb
         WHERE id = $1 AND tenant_id IS NOT DISTINCT FROM $2`,
        [req.user.id, req.user.tenantId ?? null, JSON.stringify(prefs)]
      );
      res.json({ success: true, data: prefs });
    })
  );

  router.get(
    '/auth/me/guide-state',
    ...withOwnAccountTxRoute(async (req: Request, res: Response) => {
      if (!req.user) {
        res.status(401).json({ success: false, error: 'غير مسجل الدخول' });
        return;
      }
      const result = await txQuery<{ guide_state: unknown }>(
        `SELECT guide_state FROM public.users
         WHERE id = $1 AND tenant_id IS NOT DISTINCT FROM $2
         LIMIT 1`,
        [req.user.id, req.user.tenantId ?? null]
      );
      res.json({ success: true, data: normalizeGuideState(result.rows[0]?.guide_state) });
    })
  );

  router.put(
    '/auth/me/guide-state',
    ...withOwnAccountTxRoute(async (req: Request, res: Response) => {
      if (!req.user) {
        res.status(401).json({ success: false, error: 'غير مسجل الدخول' });
        return;
      }
      const key = [req.user.id, req.user.tenantId ?? null];
      const saved = await txQuery<{ guide_state: unknown }>(
        `SELECT guide_state FROM public.users
         WHERE id = $1 AND tenant_id IS NOT DISTINCT FROM $2
         LIMIT 1 FOR UPDATE`,
        key
      );
      const state = mergeGuideState(normalizeGuideState(saved.rows[0]?.guide_state), normalizeGuideState(req.body));
      await txQuery(
        `UPDATE public.users SET guide_state = $3::jsonb
         WHERE id = $1 AND tenant_id IS NOT DISTINCT FROM $2`,
        [...key, JSON.stringify(state)]
      );
      res.json({ success: true, data: state });
    })
  );

  return router;
}
