import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { TenantContextError, withTenantTransaction, type TenantRouteHandler } from '../db/tenantContext';
import { getDefaultAppLogger, getRequestLogContext, sanitizeUrlForLog } from './requestLogger';
import { platformContextMiddleware, tenantContextMiddleware } from './tenantTransaction';

export type FlexibleRouteHandler = (req: Request, res: Response) => Promise<unknown> | unknown;

/**
 * Binds `tenantContextMiddleware` followed by `withTenantTransaction` so every route handler runs inside
 * an isolated PostgreSQL transaction with `COMMIT` guaranteed strictly before the HTTP response emits.
 */
export function withTenantTxRoute(handler: FlexibleRouteHandler): [RequestHandler, RequestHandler] {
  const normalized: TenantRouteHandler = async (req, res) => {
    await handler(req, res);
  };
  return [tenantContextMiddleware, withTenantTransaction(normalized)];
}

/**
 * For a signed-in user's own row in `users`: RLS refuses writes to a `super_admin` row without the platform
 * context. The handler must pin every query to `req.user.id` and their tenant.
 */
export function withOwnAccountTxRoute(handler: FlexibleRouteHandler): [RequestHandler, RequestHandler] {
  const normalized: TenantRouteHandler = async (req, res) => {
    await handler(req, res);
  };
  return [platformContextMiddleware, withTenantTransaction(normalized)];
}

/**
 * Guards route strictly for `super_admin` (`403 SUPER_ADMIN_REQUIRED` for everyone else) and binds
 * RLS transaction context (`app.is_super_admin = 'true'`) without disabling FORCE ROW LEVEL SECURITY.
 */
export function withSuperAdminContext(
  handler: FlexibleRouteHandler
): [RequestHandler, RequestHandler, RequestHandler] {
  const requireSuperAdmin: RequestHandler = (req: Request, res: Response, next: NextFunction): void => {
    if (req.user?.role !== 'super_admin') {
      res.status(403).json({
        success: false,
        code: 'SUPER_ADMIN_REQUIRED',
        error: 'غير مصرح: هذه العملية متاحة لمدير المنصة فقط (403 Forbidden).',
      });
      return;
    }
    next();
  };

  const normalized: TenantRouteHandler = async (req, res) => {
    await handler(req, res);
  };
  return [requireSuperAdmin, platformContextMiddleware, withTenantTransaction(normalized)];
}

/**
 * Wraps plain async Express handlers so rejected promises forward cleanly to Express error handling.
 */
export function wrapAsyncHandler(
  handler: (req: Request, res: Response) => Promise<unknown>
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    void Promise.resolve(handler(req, res)).catch(next);
  };
}

/**
 * Express JSON error handler translating `TenantContextError` and CORS/validation failures cleanly.
 */
export function apiErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (res.headersSent) return;

  const logCtx = getRequestLogContext();
  const activeLogger = logCtx?.logger ?? getDefaultAppLogger();
  const commonLogFields = {
    request_id: logCtx?.requestId ?? null,
    tenant_id: logCtx?.tenantId ?? req.tenantContext?.tenantId ?? req.user?.tenantId ?? null,
    user_id: logCtx?.userId ?? req.user?.id ?? null,
    method: req.method,
    url: sanitizeUrlForLog(req.originalUrl || req.url),
  };

  if (err instanceof TenantContextError) {
    activeLogger.warn({ ...commonLogFields, status_code: err.statusCode, err_msg: err.message }, 'api_tenant_error');
    res.status(err.statusCode).json({ success: false, error: err.message });
    return;
  }

  const statusObj = err as { statusCode?: unknown; status?: unknown; code?: unknown };
  const explicitStatus =
    typeof statusObj?.statusCode === 'number'
      ? statusObj.statusCode
      : typeof statusObj?.status === 'number'
        ? statusObj.status
        : null;
  const errCode = typeof statusObj?.code === 'string' ? statusObj.code : undefined;

  const msg = err instanceof Error ? err.message : 'Internal Server Error';
  const status = explicitStatus ?? (msg.startsWith('CORS Policy:') ? 403 : 500);
  if (status >= 500) {
    activeLogger.error({ ...commonLogFields, status_code: status, err_code: errCode, err_msg: msg }, 'api_unhandled_error');
  } else {
    activeLogger.warn({ ...commonLogFields, status_code: status, err_code: errCode, err_msg: msg }, 'api_handled_error');
  }
  res.status(status).json({ success: false, ...(errCode ? { code: errCode } : {}), error: msg });
}
