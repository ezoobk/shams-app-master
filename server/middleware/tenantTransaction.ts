import type { NextFunction, Request, Response } from 'express';
import {
  isValidUuid,
  runWithTenantContext,
  type TenantContextData,
} from '../db/tenantContext';

/**
 * Extracts tenant identity exclusively from verified `req.user` (never from body, query, or headers),
 * rejects missing/malformed non-super-admin `tenantId` with HTTP 403, and binds context into AsyncLocalStorage
 * without reserving a DB connection.
 */
export function tenantContextMiddleware(req: Request, res: Response, next: NextFunction): void {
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
    isSuperAdmin,
    userId: String(user.id || ''),
    role,
  };

  req.tenantContext = ctx;
  runWithTenantContext(ctx, () => next());
}
