import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { isValidUuid, txQuery } from '../db/tenantContext';
import {
  fetchTenantSubscriptionStatusInTx,
  resolveTenantSubscriptionForContext,
  type TenantSubscriptionStatus,
} from '../services/subscriptionService';
import { resolveTableFeature } from '../../src/config/featureMap';

export class QuotaGuardError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'QuotaGuardError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const EXEMPT_PUBLIC_OR_SESSION_PATHS = new Set<string>([
  '/api/health',
  '/api/migration-status',
  '/api/public/branding',
  '/api/auth/login',
  '/api/auth/refresh',
  '/api/auth/register',
  '/api/onboarding/check-slug',
  '/api/storage/signed',
  '/api/events/ticket',
  '/api/backups/export',
]);

function isExemptReadOnlyWritePath(req: Request): boolean {
  const fullPath = (req.originalUrl || req.path).split('?')[0];
  if (EXEMPT_PUBLIC_OR_SESSION_PATHS.has(fullPath)) return true;
  if (fullPath.startsWith('/api/auth/')) return true;
  if (fullPath === '/api/subscription' || fullPath.startsWith('/api/subscription/')) return true;
  if (fullPath.startsWith('/api/backups/export')) return true;
  return false;
}

async function getOrResolveRequestSubscription(req: Request): Promise<TenantSubscriptionStatus | null> {
  if (req.tenantSubscription) return req.tenantSubscription;
  const tenantId = req.tenantContext?.tenantId ?? req.user?.tenantId ?? null;
  if (!isValidUuid(tenantId)) return null;

  const resolved = await resolveTenantSubscriptionForContext({
    tenantId,
    userId: req.user?.id || 'system',
    role: req.user?.role || 'user',
    isSuperAdmin: req.user?.role === 'super_admin',
  });
  if (resolved) {
    req.tenantSubscription = resolved;
  }
  return resolved;
}

/**
 * Enforces read-only mode (HTTP 402 `SUBSCRIPTION_EXPIRED_READ_ONLY`) across all state-mutating endpoints
 * when a tenant's trial or subscription has expired, while explicitly exempting auth, session SSE tickets,
 * subscription upgrade/billing routes, backup exports, and `super_admin`.
 */
export function requireWritableSubscription(req: Request, res: Response, next: NextFunction): void {
  const fullPath = (req.originalUrl || req.path).split('?')[0];
  if (fullPath === '/api/admin' || fullPath.startsWith('/api/admin/')) {
    if (req.user?.role !== 'super_admin') {
      res.status(403).json({
        success: false,
        code: 'SUPER_ADMIN_REQUIRED',
        error: 'غير مصرح: هذه العملية متاحة لمدير المنصة فقط (403 Forbidden).',
      });
      return;
    }
    next();
    return;
  }
  if (!WRITE_METHODS.has(req.method.toUpperCase())) {
    next();
    return;
  }
  if (!req.user || req.user.role === 'super_admin' || isExemptReadOnlyWritePath(req)) {
    next();
    return;
  }

  void getOrResolveRequestSubscription(req)
    .then((sub) => {
      if (!sub || sub.isReadOnly) {
        res.status(402).json({
          success: false,
          code: 'SUBSCRIPTION_EXPIRED_READ_ONLY',
          error:
            'انتهت صلاحية الاشتراك أو الفترة التجريبية. الحساب حالياً في وضع القراءة فقط حتى يتم التجديد أو الترقية.',
        });
        return;
      }
      next();
    })
    .catch(next);
}

/**
 * Guards route handlers behind a plan entitlement feature key (HTTP 403 `FEATURE_NOT_IN_PLAN`).
 */
export function requireFeature(featureKey: string | readonly string[]): RequestHandler {
  // An array means "any of": e.g. the cost calculator serves both estimates and work orders.
  const anyOf = typeof featureKey === 'string' ? [featureKey] : featureKey;
  return (req: Request, res: Response, next: NextFunction): void => {
    if (req.user?.role === 'super_admin') {
      next();
      return;
    }

    void getOrResolveRequestSubscription(req)
      .then((sub) => {
        if (!sub || !anyOf.some((key) => sub.features.includes(key))) {
          res.status(403).json({
            success: false,
            code: 'FEATURE_NOT_IN_PLAN',
            feature: anyOf[0],
            error: 'هذه الميزة غير متاحة في باقتك الحالية. يرجى ترقية الباقة للوصول إليها.',
          });
          return;
        }
        next();
      })
      .catch(next);
  };
}

/**
 * Maps generic collection tables to their gated subscription feature key (returns `null` for core tables).
 */
export function resolveTableFeatureRequirement(table: string): string | null {
  return resolveTableFeature(table);
}

/**
 * Transaction-local feature assertion for `/api/collection/:table` routes so unauthorized reads and
 * writes on `hr_*` or `shipping_orders` return HTTP 403 `FEATURE_NOT_IN_PLAN`.
 */
export async function assertTenantFeatureInTx(req: Request, featureKey: string): Promise<void> {
  if (req.user?.role === 'super_admin') return;
  const sub = await getOrResolveRequestSubscription(req);
  if (!sub || !sub.features.includes(featureKey)) {
    throw new QuotaGuardError(
      403,
      'FEATURE_NOT_IN_PLAN',
      'هذه الميزة غير متاحة في باقتك الحالية. يرجى ترقية الباقة للوصول إليها.'
    );
  }
}

interface LockedUserRow {
  id: string;
  role: string;
  is_active: boolean;
  is_owner: boolean;
}

/**
 * Acquires a row-level lock (`FOR UPDATE`) on `tenants`, strips immutable `isOwner`, protects the
 * primary owner and last active admin from deactivation/demotion, and strictly enforces batch-aware
 * active user seat limits while always permitting updates to already-active users.
 */
export async function enforceUsersUpsertInTx(
  items: Array<Record<string, unknown>>,
  tenantId: string
): Promise<void> {
  await txQuery('SELECT id FROM public.tenants WHERE id = $1 FOR UPDATE', [tenantId]);

  const sub = await fetchTenantSubscriptionStatusInTx(tenantId);
  const existingRes = await txQuery<LockedUserRow>(
    "SELECT id, role, is_active, is_owner FROM public.users WHERE tenant_id = $1 AND role <> 'super_admin'",
    [tenantId]
  );
  const existingMap = new Map(existingRes.rows.map((r) => [r.id, r]));

  const superAdminIdsRes = await txQuery<{ id: string }>(
    "SELECT id FROM public.users WHERE tenant_id = $1 AND role = 'super_admin'",
    [tenantId]
  );
  const protectedSuperIds = new Set(superAdminIdsRes.rows.map((r) => r.id));

  const simulated = new Map<string, { role: string; isActive: boolean; isOwner: boolean }>();
  for (const row of existingRes.rows) {
    simulated.set(row.id, { role: row.role, isActive: row.is_active, isOwner: row.is_owner });
  }

  let addsOrReactivatesSeat = false;
  for (const raw of items) {
    delete raw.isOwner;
    delete raw.is_owner;

    const id = String(raw.id ?? '').trim();
    if (!id) continue;
    if (protectedSuperIds.has(id)) {
      throw new QuotaGuardError(
        403,
        'PROTECTED_SUPER_ADMIN_USER',
        'غير مصرح: حساب مدير المنصة الأعلى يُدار عبر أدوات المنصة فقط.'
      );
    }
    const prev = existingMap.get(id);
    const nextIsActive = raw.isActive !== undefined ? Boolean(raw.isActive) : (prev ? prev.is_active : true);
    const nextRole =
      typeof raw.role === 'string' && raw.role.trim() !== ''
        ? raw.role.trim()
        : (prev ? prev.role : 'user');

    if (prev?.is_owner && (!nextIsActive || nextRole !== 'admin')) {
      throw new QuotaGuardError(
        403,
        'PROTECTED_OWNER_USER',
        'غير مصرح: لا يمكن تعطيل المالك الأساسي للشركة أو خفض صلاحيته عن مدير.'
      );
    }

    if (nextIsActive && (!prev || !prev.is_active)) {
      addsOrReactivatesSeat = true;
    }

    simulated.set(id, {
      role: nextRole,
      isActive: nextIsActive,
      isOwner: prev?.is_owner ?? false,
    });
  }

  const prevActiveAdmins = existingRes.rows.filter((r) => r.role === 'admin' && r.is_active).length;
  const nextActiveAdmins = Array.from(simulated.values()).filter(
    (u) => u.role === 'admin' && u.isActive
  ).length;
  if (prevActiveAdmins > 0 && nextActiveAdmins === 0) {
    throw new QuotaGuardError(
      403,
      'PROTECTED_OWNER_USER',
      'غير مصرح: لا يمكن تعطيل أو خفض دور آخر مدير نشط في الشركة.'
    );
  }

  if (sub && sub.maxUsers !== null && addsOrReactivatesSeat) {
    const projectedActiveUsers = Array.from(simulated.values()).filter((u) => u.isActive).length;
    if (projectedActiveUsers > sub.maxUsers) {
      throw new QuotaGuardError(
        403,
        'USER_SEAT_LIMIT_REACHED',
        `تم الوصول إلى الحد الأقصى لعدد المستخدمين في باقتك الحالية (${sub.maxUsers} مستخدمين). يرجى ترقية الباقة لإضافة المزيد.`
      );
    }
  }
}

/**
 * Blocks deletion of the tenant's primary owner (`is_owner = TRUE`) or the last active admin inside
 * `POST /api/collection/users/delete` before touching database rows.
 */
export async function enforceUsersDeleteInTx(ids: Array<string | number>): Promise<void> {
  const idSet = new Set(ids.map((id) => String(id)));
  const existingRes = await txQuery<LockedUserRow>(
    'SELECT id, role, is_active, is_owner FROM public.users'
  );

  for (const row of existingRes.rows) {
    if (idSet.has(row.id) && row.role === 'super_admin') {
      throw new QuotaGuardError(
        403,
        'PROTECTED_SUPER_ADMIN_USER',
        'غير مصرح: لا يمكن حذف حساب مدير المنصة الأعلى.'
      );
    }
    if (idSet.has(row.id) && row.is_owner) {
      throw new QuotaGuardError(
        403,
        'PROTECTED_OWNER_USER',
        'غير مصرح: لا يمكن حذف المالك الأساسي للشركة.'
      );
    }
  }

  const remainingActiveAdmins = existingRes.rows.filter(
    (row) => !idSet.has(row.id) && row.role === 'admin' && row.is_active
  ).length;
  const deletingActiveAdmin = existingRes.rows.some(
    (row) => idSet.has(row.id) && row.role === 'admin' && row.is_active
  );
  if (deletingActiveAdmin && remainingActiveAdmins === 0) {
    throw new QuotaGuardError(
      403,
      'PROTECTED_OWNER_USER',
      'غير مصرح: لا يمكن حذف آخر مدير نشط في الشركة.'
    );
  }
}
