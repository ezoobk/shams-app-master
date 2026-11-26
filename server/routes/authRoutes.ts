import bcrypt from 'bcrypt';
import { Router, type Request, type Response } from 'express';
import { getPool } from '../db/pool';
import { getById, getStoreObject } from '../db/repos/collectionRepo';
import { isValidUuid, runInTenantTransaction } from '../db/tenantContext';
import { signAuthToken } from '../middleware/auth';
import { withTenantTxRoute, wrapAsyncHandler } from '../middleware/routeHelpers';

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
      const { effective: tenantSlug } = resolveRequestedSlug(req);
      const branding = {
        companyName: 'شمس للأعمال المعدنية',
        logoUrl: null as string | null,
        phone: null as string | null,
        address: null as string | null,
      };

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

      const { explicit: explicitSlug, effective: effectiveSlug } = resolveRequestedSlug(
        req,
        body.tenantSlug
      );

      const pool = getPool();
      let lookup = await pool.query<AuthLoginLookupRow>(
        'SELECT uid, tenant_id, tenant_slug, tenant_status, id, username, display_name, password_hash, role, permissions, is_active FROM public.auth_lookup_user_for_login($1, $2)',
        [username, effectiveSlug]
      );

      // If no explicit tenantSlug was supplied, also allow matching a platform-wide super_admin (`tenant_id IS NULL`)
      if (lookup.rowCount === 0 && !explicitSlug) {
        const superLookup = await pool.query<AuthLoginLookupRow>(
          'SELECT uid, tenant_id, tenant_slug, tenant_status, id, username, display_name, password_hash, role, permissions, is_active FROM public.auth_lookup_user_for_login($1, NULL)',
          [username]
        );
        const candidate = superLookup.rows[0];
        if (candidate && candidate.role === 'super_admin' && candidate.tenant_id === null) {
          lookup = superLookup;
        }
      }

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
      const hydratedProfile = await runInTenantTransaction(
        async () => getById('users', matched.id),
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
        data: { token, user: safeUser },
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
      const safeUser = profile
        ? { ...stripUserSecrets(profile), tenantId: req.user.tenantId ?? null }
        : stripUserSecrets({ ...req.user });

      res.json({
        success: true,
        data: { user: safeUser },
        user: safeUser,
      });
    })
  );

  return router;
}
