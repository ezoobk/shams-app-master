import type { NextFunction, Request, RequestHandler, Response } from 'express';
import {
  isValidUuid,
  runWithTenantContext,
  type TenantContextData,
} from '../db/tenantContext';

/**
 * Extracts tenant identity exclusively from verified `req.user` (never from body, query, or headers),
 * rejects missing/malformed non-super-admin `tenantId` with HTTP 403, and binds context into AsyncLocalStorage
 * without reserving a DB connection.
 *
 * The RLS bypass follows the route, not the role: `company` routes hold a `super_admin` to their own company
 * like any member (voucher numbers repeat between companies, so a bypass there mixes their data), and only
 * `platform` routes may see every company.
 */
function bindTenantContext(scope: 'company' | 'platform', req: Request, res: Response, next: NextFunction): void {
  const user = req.user;
  if (!user) {
    res.status(401).json({
      success: false,
      error: 'التوثيق مطلوب للوصول إلى سياق المستأجر (401 Unauthorized)',
    });
    return;
  }

  const role = typeof user.role === 'string' ? user.role.trim() : '';
  const isSuperAdmin = role === 'super_admin';
  const rawTenantId = user.tenantId;

  let resolvedTenantId: string | null = null;
  if (isSuperAdmin) {
    if (rawTenantId !== undefined && rawTenantId !== null && String(rawTenantId).trim() !== '') {
      if (!isValidUuid(rawTenantId)) {
        res.status(403).json({
          success: false,
          error: 'معرّف المستأجر في التوكن غير صالح (403 Forbidden)',
        });
        return;
      }
      resolvedTenantId = rawTenantId.trim().toLowerCase();
    }
  } else {
    if (!isValidUuid(rawTenantId)) {
      res.status(403).json({
        success: false,
        error: 'معرّف المستأجر (tenantId) مفقود أو غير صالح في رمز التوثيق (403 Forbidden)',
      });
      return;
    }
    resolvedTenantId = rawTenantId.trim().toLowerCase();
  }

  const ctx: TenantContextData = {
    tenantId: resolvedTenantId,
    isSuperAdmin: isSuperAdmin && scope === 'platform',
    userId: String(user.id || ''),
    role,
  };

  req.tenantContext = ctx;
  runWithTenantContext(ctx, () => next());
}

/** Company pages: everyone, the platform admin included, is limited to their own company. */
export const tenantContextMiddleware: RequestHandler = (req, res, next) => bindTenantContext('company', req, res, next);

/** Platform administration and a platform admin's own account row. Never use it for company data. */
export const platformContextMiddleware: RequestHandler = (req, res, next) => bindTenantContext('platform', req, res, next);
