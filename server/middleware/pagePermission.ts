import type { NextFunction, Request, RequestHandler, Response } from 'express';

/**
 * Server-side mirror of the client page permissions (`src/context/authPermissions.ts`): tenant admins
 * and super admins pass; other users need `permissions[page]` to include `action` in their session token.
 */
export function hasPagePermission(user: Request['user'], page: string, action: string): boolean {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'super_admin') return true;
  const actions = user.permissions?.[page];
  return Array.isArray(actions) && actions.includes(action);
}

export function requirePagePermission(page: string, action: string): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!hasPagePermission(req.user, page, action)) {
      res.status(403).json({
        success: false,
        code: 'PERMISSION_DENIED',
        error: 'غير مصرح: لا تملك صلاحية تنفيذ هذه العملية.',
      });
      return;
    }
    next();
  };
}
