import type { Request, RequestHandler, Response } from 'express';
import { describe, expect, it } from 'vitest';
import { platformContextMiddleware, tenantContextMiddleware } from '../server/middleware/tenantTransaction';

const COMPANY = '11111111-1111-1111-1111-111111111111';

function contextFor(middleware: RequestHandler, user: { role: string; tenantId: string | null }) {
  const req = { user: { id: 'u1', ...user } } as unknown as Request;
  let status = 200;
  const res = { status: (code: number) => { status = code; return res; }, json: () => res } as unknown as Response;
  void middleware(req, res, () => undefined);
  return { status, ctx: req.tenantContext };
}

describe('platform admin context', () => {
  it('holds a platform admin to their own company on company pages', () => {
    expect(contextFor(tenantContextMiddleware, { role: 'super_admin', tenantId: COMPANY }).ctx).toMatchObject({
      tenantId: COMPANY,
      isSuperAdmin: false,
    });
    expect(contextFor(tenantContextMiddleware, { role: 'super_admin', tenantId: null }).ctx).toMatchObject({
      tenantId: null,
      isSuperAdmin: false,
    });
  });

  it('opens every company on platform pages for a platform admin only', () => {
    expect(contextFor(platformContextMiddleware, { role: 'super_admin', tenantId: COMPANY }).ctx?.isSuperAdmin).toBe(true);
    expect(contextFor(platformContextMiddleware, { role: 'admin', tenantId: COMPANY }).ctx?.isSuperAdmin).toBe(false);
  });

  it('refuses an ordinary user without a company', () => {
    expect(contextFor(tenantContextMiddleware, { role: 'admin', tenantId: null }).status).toBe(403);
  });
});
