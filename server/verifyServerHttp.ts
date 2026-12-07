import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import jwt from 'jsonwebtoken';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { getJwtSecret } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';
import { seedHttpVerifyTenants } from './verifyServerFixtures';
import { PLATFORM_NAME_AR } from '../src/config/platformBrand';

interface JsonFetchResult {
  status: number;
  body: Record<string, unknown>;
}

async function httpJson(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
  token?: string
): Promise<JsonFetchResult> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');

  const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body };
}

async function openSseCapture(
  baseUrl: string,
  token: string
): Promise<{ events: Array<Record<string, unknown>>; close: () => void }> {
  const controller = new AbortController();
  const events: Array<Record<string, unknown>> = [];

  const ticketRes = await httpJson(baseUrl, '/api/events/ticket', { method: 'POST' }, token);
  assert.equal(ticketRes.status, 200);
  const ticket = String((ticketRes.body.data as { ticket: string }).ticket);

  const res = await fetch(`${baseUrl}/api/events?ticket=${encodeURIComponent(ticket)}`, {
    signal: controller.signal,
  });
  assert.equal(res.status, 200);
  // Single-use ticket must be rejected if replayed
  assert.equal((await fetch(`${baseUrl}/api/events?ticket=${encodeURIComponent(ticket)}`)).status, 401);
  const reader = res.body?.getReader();
  assert.ok(reader, 'SSE body stream must be readable');

  const decoder = new TextDecoder();
  let buffer = '';
  const pump = async (): Promise<void> => {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split('\n\n');
      buffer = parts.pop() ?? '';
      for (const frame of parts) {
        const line = frame.split('\n').find((l) => l.startsWith('data: '));
        if (line) {
          events.push(JSON.parse(line.slice(6)) as Record<string, unknown>);
        }
      }
    }
  };
  void pump().catch(() => undefined);

  const deadline = Date.now() + 2000;
  while (events.length === 0 && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 25));
  }
  assert.equal(events[0]?.type, 'CONNECTED');
  return { events, close: () => controller.abort() };
}

/**
 * Launches the standalone Express server backed by PostgreSQL 17.5 + RLS and verifies every route,
 * RBAC constraint, SECURITY DEFINER auth flow, SSE tenant isolation, and multi-tenant concurrency.
 */
export async function verifyServerHttp(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL must be configured in .env');

  const ownerPool = createPool(migrationUrl);
  const tenantAId = crypto.randomUUID();
  const tenantBId = crypto.randomUUID();

  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const srv = app.listen(0, '127.0.0.1', () => resolve(srv));
  });
  const port = (server.address() as AddressInfo).port;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const { tenantA, tenantB, users } = await seedHttpVerifyTenants(ownerPool, tenantAId, tenantBId);

    // 1. Public health & SECURITY DEFINER branding lookup
    const health = await httpJson(baseUrl, '/api/health');
    assert.equal(health.status, 200);
    const brandA = await httpJson(baseUrl, `/api/public/branding?tenantSlug=${tenantA.slug}`);
    assert.equal(brandA.status, 200);
    assert.equal((brandA.body.data as { companyName: string }).companyName, 'مصنع شمس التجريبي أ');
    const brandNeutral = await httpJson(baseUrl, '/api/public/branding');
    assert.equal(brandNeutral.status, 200);
    assert.equal((brandNeutral.body.data as { companyName: string }).companyName, PLATFORM_NAME_AR);
    assert.equal((brandNeutral.body.data as { logoUrl: string | null }).logoUrl, null);

    // 2. Reject unauthenticated access & fail-closed X-Agent-Key unless BOTH key & tenant UUID are set
    assert.equal((await httpJson(baseUrl, '/api/collection/customers')).status, 401);
    assert.equal((await fetch(`${baseUrl}/api/events`)).status, 401);
    assert.equal(
      (await httpJson(baseUrl, '/api/agent/ping', { headers: { 'X-Agent-Key': 'any-key' } })).status,
      401
    );
    const prevAgentKey = process.env.ZK_AGENT_KEY;
    const prevAgentTenant = process.env.ZK_AGENT_TENANT_ID;
    try {
      process.env.ZK_AGENT_KEY = 'verify-agent-secret';
      delete process.env.ZK_AGENT_TENANT_ID;
      assert.equal(
        (await httpJson(baseUrl, '/api/agent/ping', { headers: { 'X-Agent-Key': 'verify-agent-secret' } })).status,
        401,
        'Must reject agent request when ZK_AGENT_TENANT_ID is unset'
      );
      process.env.ZK_AGENT_TENANT_ID = tenantA.id;
      assert.equal(
        (await httpJson(baseUrl, '/api/agent/ping', { headers: { 'X-Agent-Key': 'verify-agent-secret' } })).status,
        404,
        'Configured ZK_AGENT_KEY + ZK_AGENT_TENANT_ID should pass authMiddleware cleanly'
      );
    } finally {
      if (prevAgentKey === undefined) delete process.env.ZK_AGENT_KEY;
      else process.env.ZK_AGENT_KEY = prevAgentKey;
      if (prevAgentTenant === undefined) delete process.env.ZK_AGENT_TENANT_ID;
      else process.env.ZK_AGENT_TENANT_ID = prevAgentTenant;
    }

    // 3. Login via `auth_lookup_user_for_login`, JWT claim verification & password stripping
    assert.equal(
      (await httpJson(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: users.adminA, password: 'WrongPassword', tenantSlug: tenantA.slug }),
      })).status,
      401
    );

    const loginAdminA = await httpJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: users.adminA, password: 'PassA@2026' }),
    });
    const loginStaffA = await httpJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: users.staffA, password: 'StaffA@2026', tenantSlug: tenantA.slug }),
    });
    const loginAdminB = await httpJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: users.adminB, password: 'PassB@2026' }),
    });
    assert.equal(loginAdminA.status, 200);
    assert.equal(loginStaffA.status, 200);
    assert.equal(loginAdminB.status, 200);
    assert.equal((loginAdminB.body.data as { tenantSlug?: string }).tenantSlug, tenantB.slug);

    const tokenA = String(loginAdminA.body.token);
    const tokenStaffA = String(loginStaffA.body.token);
    const tokenB = String(loginAdminB.body.token);

    const decodedA = jwt.verify(tokenA, getJwtSecret()) as Record<string, unknown>;
    assert.equal(decodedA.id, 'u-adm-a');
    assert.equal(decodedA.username, users.adminA);
    assert.equal(decodedA.role, 'admin');
    assert.equal(decodedA.tenantId, tenantA.id);
    assert.equal((loginAdminA.body.user as Record<string, unknown>).password, undefined);
    assert.equal((await httpJson(baseUrl, '/api/auth/me', {}, tokenA)).status, 200);

    // 4. Users RBAC, bcrypt password preservation on empty update, & audit_logs delete lock
    assert.equal((await httpJson(baseUrl, '/api/collection/users', {}, tokenStaffA)).status, 403);
    assert.equal(
      (await httpJson(baseUrl, '/api/collection/audit_logs/delete', {
        method: 'POST',
        body: JSON.stringify({ ids: ['AUD-A1'] }),
      }, tokenA)).status,
      403
    );

    const opUsername = `op_a_${tenantA.id.replace(/-/g, '').slice(0, 8)}`;
    assert.equal(
      (await httpJson(baseUrl, '/api/collection/users/upsert', {
        method: 'POST',
        body: JSON.stringify([{ id: 'u-op-a', username: opUsername, displayName: 'مشغل أ', role: 'user', password: 'OpPassword@9' }]),
      }, tokenA)).status,
      200
    );
    assert.equal(
      (await httpJson(baseUrl, '/api/collection/users/upsert', {
        method: 'POST',
        body: JSON.stringify([{ id: 'u-op-a', username: opUsername, displayName: 'مشغل أ محدث', role: 'user', password: '' }]),
      }, tokenA)).status,
      200
    );
    assert.equal(
      (await httpJson(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: opUsername, password: 'OpPassword@9' }),
      })).status,
      200
    );

    const usersListA = await httpJson(baseUrl, '/api/collection/users', {}, tokenA);
    assert.equal(usersListA.status, 200);
    for (const u of usersListA.body.data as Array<Record<string, unknown>>) {
      assert.equal(u.password, undefined);
      assert.equal(u.passwordHash, undefined);
    }

    // 5. Collections (full + paginated + detail endpoints + generate-id + store)
    const fullInvs = await httpJson(baseUrl, '/api/collection/invoices', {}, tokenA);
    assert.equal((fullInvs.body.data as unknown[]).length, 3);
    const pagedInvs = await httpJson(baseUrl, '/api/collection/invoices?page=1&limit=2&sortBy=netTotal&sortDir=desc', {}, tokenA);
    assert.equal(pagedInvs.body.total, 3);
    assert.equal(pagedInvs.body.totalPages, 2);
    assert.equal((pagedInvs.body.items as Array<Record<string, unknown>>)[0].id, 'INV-A2');
    assert.equal(typeof (pagedInvs.body.items as Array<Record<string, unknown>>)[0].netTotal, 'number');

    const estAtts = await httpJson(baseUrl, '/api/estimates/EST-A1/attachments', {}, tokenA);
    assert.equal((estAtts.body.data as Array<Record<string, unknown>>)[0].data?.toString().length, 650);
    assert.equal((await httpJson(baseUrl, '/api/work_orders/WO-A1', {}, tokenA)).status, 200);
    assert.ok(((await httpJson(baseUrl, '/api/collection/audit_logs/AUD-A1', {}, tokenA)).body.data as Record<string, unknown>).nextState);

    const genIdRes = await httpJson(baseUrl, '/api/generate-id', {
      method: 'POST',
      body: JSON.stringify({ type: 'wo', yearOverride: 2026 }),
    }, tokenA);
    assert.equal(genIdRes.body.id, 'WO-2026-0001');

    await httpJson(baseUrl, '/api/store/verify_key', { method: 'POST', body: JSON.stringify({ ok: true }) }, tokenA);
    assert.deepEqual((await httpJson(baseUrl, '/api/store/verify_key', {}, tokenA)).body.data, { ok: true });

    // 6. Attendance, Payroll, Invoices & Estimates services over PG RLS
    assert.equal((await httpJson(baseUrl, '/api/attendance/analyze-day', { method: 'POST', body: JSON.stringify({ date: '2026-11-10' }) }, tokenA)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/attendance/analyze-month', { method: 'POST', body: JSON.stringify({ yearMonth: '2026-11' }) }, tokenA)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/attendance/detect-overtime', { method: 'POST', body: JSON.stringify({ date: '2026-11-10' }) }, tokenA)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/payroll/calculate-period', { method: 'POST', body: JSON.stringify({ yearMonth: '2026-11' }) }, tokenA)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/payroll/calculate-employee', { method: 'POST', body: JSON.stringify({ employeeId: 'EMP-A1', yearMonth: '2026-11' }) }, tokenA)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/payroll/calculate-settlement', { method: 'POST', body: JSON.stringify({ employeeId: 'EMP-A1', terminationDate: '2026-11-20', month: '2026-11' }) }, tokenA)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/invoices/calculate', { method: 'POST', body: JSON.stringify({ items: [{ sellPrice: 100, requestedQty: 2 }], discountType: 'fixed', discountValue: 20 }) }, tokenA)).body.data && 200, 200);
    assert.equal((await httpJson(baseUrl, '/api/estimates/calculate', { method: 'POST', body: JSON.stringify({ materials: [{ price: 50, qty: 2 }], profitPercentage: 20 }) }, tokenA)).status, 200);

    // 7. Isolated SSE per tenantId & desktop 501 bridges + tenant JSON backup export
    const sseA = await openSseCapture(baseUrl, tokenA);
    const sseB = await openSseCapture(baseUrl, tokenB);
    await httpJson(baseUrl, '/api/collection/customers/upsert', {
      method: 'POST',
      body: JSON.stringify([{ id: 'CUST-A2', name: 'عميل SSE' }]),
    }, tokenA);
    await new Promise((r) => setTimeout(r, 120));
    sseA.close();
    sseB.close();
    assert.ok(sseA.events.some((e) => e.type === 'DB_CHANGE' && e.table === 'customers'));
    assert.equal(sseB.events.some((e) => e.type === 'DB_CHANGE'), false);

    assert.equal((await httpJson(baseUrl, '/api/render-pdf', { method: 'POST', body: JSON.stringify({ html: '<p>x</p>' }) }, tokenA)).body.code, 'WEB_PRINT_FALLBACK');
    assert.equal((await httpJson(baseUrl, '/api/zkteco/test', {}, tokenA)).status, 501);
    assert.equal((await httpJson(baseUrl, '/api/zkteco/sync', { method: 'POST', body: JSON.stringify({}) }, tokenA)).body.code, 'AGENT_REQUIRED');
    assert.equal((await httpJson(baseUrl, '/api/zkteco/stats', {}, tokenA)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/backups/restore', { method: 'POST', body: JSON.stringify({ fileName: 'x.sqlite' }) }, tokenA)).status, 501);

    const exportA = await httpJson(baseUrl, '/api/backups/export', {}, tokenA);
    assert.equal(exportA.status, 200);
    assert.equal(exportA.body.tenantId, tenantA.id);
    const exportedCustIds = ((exportA.body.tables as Record<string, Array<Record<string, unknown>>>).customers).map((c) => c.id);
    assert.equal(exportedCustIds.includes('CUST-B1'), false);

    // 8. Concurrent cross-tenant HTTP barrage (0% leakage)
    const parallelResults = await Promise.all([
      ...Array.from({ length: 8 }, () => httpJson(baseUrl, '/api/collection/invoices', {}, tokenA)),
      ...Array.from({ length: 8 }, () => httpJson(baseUrl, '/api/collection/invoices', {}, tokenB)),
    ]);
    for (let i = 0; i < 8; i++) {
      assert.equal((parallelResults[i].body.data as Array<{ id: string }>).every((r) => !r.id.startsWith('INV-B')), true);
      assert.equal((parallelResults[i + 8].body.data as Array<{ id: string }>).every((r) => r.id === 'INV-B1'), true);
    }

    console.log('[Server HTTP Verify] PASSED: All PG/RLS HTTP routes, SECURITY DEFINER login/branding, RBAC, Pagination, HR/Calc routers, SSE tenant isolation, 501 bridges, and JSON export verified.');
  } finally {
    closeSseHub();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [[tenantAId, tenantBId]]);
    const leftover = await ownerPool.query<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM public.tenants WHERE id = ANY($1::uuid[])',
      [[tenantAId, tenantBId]]
    );
    const leftoverCount = leftover.rows[0]?.cnt ?? -1;
    await ownerPool.end();
    await closePool();
    console.log(`LEFTOVER_TENANTS=${leftoverCount}`);
    assert.equal(leftoverCount, 0);
  }
}

export async function verifyServerHttpCLI(): Promise<void> {
  try {
    await verifyServerHttp();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[Server HTTP Verify] Failed: ${msg}`);
    process.exitCode = 1;
  }
}
