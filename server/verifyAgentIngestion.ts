import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { signAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';
import { httpJson } from './verifyBillingHelpers';

interface IssuedAgentResp {
  device: { id: string; tenantId: string; name: string; apiKeyPrefix: string; status: string };
  apiKey: string;
}

/**
 * Live verification suite for T2C.1 (`npm run agent:verify`):
 * Proves agent device CRUD without leaking `api_key_hash`, DB-level `ON CONFLICT` batch idempotency,
 * `analyze-day` compatibility, strict `/api/agent/*` auth boundary (`401`/`403`), key rotation/revocation,
 * prod fallback disablement, starter `403` & expired `402` enforcement, and tenant RLS isolation.
 */
export async function verifyAgentIngestion(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl && appUrl, 'MIGRATION_DATABASE_URL & DATABASE_URL required');

  const ownerPool = createPool(migrationUrl);
  const appPool = createPool(appUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  const createdTenantIds: string[] = [];

  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    // Register Tenant A (moved to Starter first) & upgrade to Pro via ownerPool; also Tenant B (Pro)
    const regA = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ companyName: `شركة بصمة أ ${runSuffix}`, companyNameEn: `AgentA ${runSuffix}`, adminDisplayName: 'مدير أ', adminUsername: `agenta_${runSuffix}`, adminPassword: 'AgentPass#2026' }),
    });
    assert.equal(regA.status, 201);
    const tenantA = regA.body.data as { token: string; tenant: { id: string } };
    createdTenantIds.push(tenantA.tenant.id);

    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'starter' WHERE tenant_id = $1", [tenantA.tenant.id]);

    // (e1) Starter plan rejected with 403 FEATURE_NOT_IN_PLAN on `/api/zkteco/agents`
    const starterCreate = await httpJson(baseUrl, '/api/zkteco/agents', { method: 'POST', body: JSON.stringify({ name: 'بوابة Starter' }) }, tenantA.token);
    assert.equal(starterCreate.status, 403);
    assert.equal(starterCreate.body.code, 'FEATURE_NOT_IN_PLAN');

    // Upgrade Tenant A & create regular employee to verify ADMIN_ROLE_REQUIRED
    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'pro', status = 'active' WHERE tenant_id = $1", [tenantA.tenant.id]);
    await ownerPool.query("UPDATE public.tenants SET plan = 'pro', status = 'active', max_users = 10 WHERE id = $1", [tenantA.tenant.id]);
    const staffToken = signAuthToken({ id: `staff-${runSuffix}`, username: `stf_${runSuffix}`, displayName: 'موظف', role: 'user', tenantId: tenantA.tenant.id });
    assert.equal((await httpJson(baseUrl, '/api/zkteco/agents', {}, staffToken)).status, 403);

    // Seed shift & employee for analyze-day compatibility verification
    await ownerPool.query(
      "INSERT INTO public.hr_shifts (tenant_id, id, name, start_time, end_time, work_hours, work_days, is_default) VALUES ($1, 'SH-AG', 'صباحي', '08:00', '16:00', 8, '[\"Saturday\",\"Sunday\",\"Monday\",\"Tuesday\",\"Wednesday\",\"Thursday\"]'::jsonb, TRUE)",
      [tenantA.tenant.id]
    );
    await ownerPool.query(
      "INSERT INTO public.hr_employees (tenant_id, id, badge_number, name, shift_id, shift_ids, is_zk_linked, attendance_mode, salary_type, basic_salary, is_active) VALUES ($1, 'EMP-AG-1', '101', 'علي سالم', 'SH-AG', '[\"SH-AG\"]'::jsonb, TRUE, 'biometric', 'monthly', 2500, TRUE)",
      [tenantA.tenant.id]
    );

    // (a) Admin registers agent device -> receives one-time apiKey; GET omits `api_key_hash`
    const createRes = await httpJson(
      baseUrl,
      '/api/zkteco/agents',
      { method: 'POST', body: JSON.stringify({ name: 'جهاز المصنع الرئيسي', serialNumber: `SN-${runSuffix}`, deviceIp: '192.168.16.200' }) },
      tenantA.token
    );
    assert.equal(createRes.status, 201);
    const issued = createRes.body.data as IssuedAgentResp;
    assert.ok(issued.apiKey.startsWith('shms_ag_'));
    assert.ok(!('api_key_hash' in issued.device) && !('apiKeyHash' in issued.device));

    const listRes = await httpJson(baseUrl, '/api/zkteco/agents', {}, tenantA.token);
    assert.equal(listRes.status, 200);
    const listedDevices = listRes.body.data as Array<Record<string, unknown>>;
    assert.equal(listedDevices.length, 1);
    assert.ok(!('api_key_hash' in listedDevices[0]) && !('apiKeyHash' in listedDevices[0]) && !('apiKey' in listedDevices[0]));

    // (b) Heartbeat + attendance/batch + exact ON CONFLICT idempotency + stats + analyze-day check
    const hbRes = await httpJson(baseUrl, '/api/agent/heartbeat', { method: 'POST', headers: { 'X-Agent-Key': issued.apiKey }, body: JSON.stringify({ deviceIp: '192.168.16.201' }) });
    assert.equal(hbRes.status, 200);

    const statsAfterHb = (await httpJson(baseUrl, '/api/zkteco/stats', {}, tenantA.token)).body.data as { connectedAgentsCount: number; totalAgentsCount: number; lastHeartbeatAt: string | null };
    assert.equal(statsAfterHb.totalAgentsCount, 1);
    assert.equal(statsAfterHb.connectedAgentsCount, 1);
    assert.ok(Boolean(statsAfterHb.lastHeartbeatAt));

    const punchDate = '2026-11-26';
    const punches = [
      { deviceUserId: '101', badgeNumber: '101', checkTime: `${punchDate} 08:05:00`, checkType: 'I' },
      { deviceUserId: '101', badgeNumber: '101', checkTime: `${punchDate} 16:02:00`, checkType: 'O' },
    ];
    const batch1 = await httpJson(baseUrl, '/api/agent/attendance/batch', { method: 'POST', headers: { 'X-Agent-Key': issued.apiKey }, body: JSON.stringify({ records: punches }) });
    assert.equal(batch1.status, 200);
    assert.deepEqual(
      { insertedCount: (batch1.body.data as { insertedCount: number }).insertedCount, duplicateCount: (batch1.body.data as { duplicateCount: number }).duplicateCount },
      { insertedCount: 2, duplicateCount: 0 }
    );

    const batch2 = await httpJson(baseUrl, '/api/agent/attendance/batch', { method: 'POST', headers: { 'X-Agent-Key': issued.apiKey }, body: JSON.stringify({ records: punches }) });
    assert.equal(batch2.status, 200);
    assert.deepEqual(
      { insertedCount: (batch2.body.data as { insertedCount: number }).insertedCount, duplicateCount: (batch2.body.data as { duplicateCount: number }).duplicateCount },
      { insertedCount: 0, duplicateCount: 2 }
    );

    const analyzeRes = await httpJson(baseUrl, '/api/attendance/analyze-day', { method: 'POST', body: JSON.stringify({ date: punchDate, employeeId: 'EMP-AG-1' }) }, tenantA.token);
    assert.equal(analyzeRes.status, 200);
    const analysis = analyzeRes.body.data as { firstIn: string | null; lastOut: string | null; status: string };
    assert.ok(analysis.firstIn && analysis.lastOut && analysis.status !== 'absent', 'Uploaded agent punches must analyze cleanly');

    // Zod max 500 cap rejection
    const oversized = Array.from({ length: 501 }, (_, idx) => ({ deviceUserId: '101', checkTime: `${punchDate} 08:00:${String(idx % 60).padStart(2, '0')}` }));
    assert.equal((await httpJson(baseUrl, '/api/agent/attendance/batch', { method: 'POST', headers: { 'X-Agent-Key': issued.apiKey }, body: JSON.stringify({ records: oversized }) })).status, 400);

    // (c) Agent key & `'agent'` role strictly blocked from `/api/collection/*`, `/api/storage/*`, `/api/subscription/*`, `/api/admin/*`
    for (const p of ['/api/collection/customers', '/api/storage/presign?key=x', '/api/subscription/status', '/api/admin/billing/receipts']) {
      assert.equal((await httpJson(baseUrl, p, { headers: { 'X-Agent-Key': issued.apiKey } })).status, 401);
      assert.equal((await httpJson(baseUrl, p, { headers: { 'X-Agent-Key': issued.apiKey } }, tenantA.token)).status, 403);
    }
    const forgedAgentJwt = signAuthToken({ id: `agent:${issued.device.id}`, username: 'x', role: 'agent', tenantId: tenantA.tenant.id });
    assert.equal((await httpJson(baseUrl, '/api/collection/customers', {}, forgedAgentJwt)).status, 403);

    // (d) Key rotation invalidates old key immediately (401) & new key succeeds
    const rotRes = await httpJson(baseUrl, `/api/zkteco/agents/${issued.device.id}/rotate-key`, { method: 'POST' }, tenantA.token);
    assert.equal(rotRes.status, 200);
    const rotated = rotRes.body.data as IssuedAgentResp;
    assert.notEqual(rotated.apiKey, issued.apiKey);
    assert.equal((await httpJson(baseUrl, '/api/agent/heartbeat', { method: 'POST', headers: { 'X-Agent-Key': issued.apiKey }, body: JSON.stringify({}) })).status, 401);
    assert.equal((await httpJson(baseUrl, '/api/agent/heartbeat', { method: 'POST', headers: { 'X-Agent-Key': rotated.apiKey }, body: JSON.stringify({}) })).status, 200);

    // Static ZK_AGENT_KEY must be rejected in production (with AGENT_KEY_PEPPER configured)
    const prevNodeEnv = process.env.NODE_ENV;
    const prevZkKey = process.env.ZK_AGENT_KEY;
    const prevZkTenant = process.env.ZK_AGENT_TENANT_ID;
    const prevAgentPepper = process.env.AGENT_KEY_PEPPER;
    process.env.NODE_ENV = 'production';
    process.env.AGENT_KEY_PEPPER = 'verify-prod-agent-pepper';
    process.env.ZK_AGENT_KEY = 'static-prod-test';
    process.env.ZK_AGENT_TENANT_ID = tenantA.tenant.id;
    try {
      assert.equal((await httpJson(baseUrl, '/api/agent/heartbeat', { method: 'POST', headers: { 'X-Agent-Key': 'static-prod-test' }, body: JSON.stringify({}) })).status, 401);
    } finally {
      if (prevNodeEnv === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = prevNodeEnv;
      if (prevAgentPepper === undefined) delete process.env.AGENT_KEY_PEPPER; else process.env.AGENT_KEY_PEPPER = prevAgentPepper;
      if (prevZkKey === undefined) delete process.env.ZK_AGENT_KEY; else process.env.ZK_AGENT_KEY = prevZkKey;
      if (prevZkTenant === undefined) delete process.env.ZK_AGENT_TENANT_ID; else process.env.ZK_AGENT_TENANT_ID = prevZkTenant;
    }

    // (e2) Expired subscription blocks `/api/agent/attendance/batch` with 402; Starter downgrade blocks with 403
    await ownerPool.query("UPDATE public.subscriptions SET status = 'past_due' WHERE tenant_id = $1", [tenantA.tenant.id]);
    assert.equal((await httpJson(baseUrl, '/api/agent/attendance/batch', { method: 'POST', headers: { 'X-Agent-Key': rotated.apiKey }, body: JSON.stringify({ records: punches }) })).status, 402);
    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'starter', status = 'active' WHERE tenant_id = $1", [tenantA.tenant.id]);
    assert.equal((await httpJson(baseUrl, '/api/agent/attendance/batch', { method: 'POST', headers: { 'X-Agent-Key': rotated.apiKey }, body: JSON.stringify({ records: punches }) })).status, 403);
    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'pro', status = 'active' WHERE tenant_id = $1", [tenantA.tenant.id]);

    // (f) Cross-tenant RLS isolation on `agent_devices` + revoke/delete preserves logs while revoking key
    const regB = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ companyName: `شركة بصمة ب ${runSuffix}`, companyNameEn: `AgentB ${runSuffix}`, adminDisplayName: 'مدير ب', adminUsername: `agentb_${runSuffix}`, adminPassword: 'AgentPass#2026' }),
    });
    const tenantB = regB.body.data as { token: string; tenant: { id: string } };
    createdTenantIds.push(tenantB.tenant.id);
    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'pro', status = 'active' WHERE tenant_id = $1", [tenantB.tenant.id]);

    assert.equal(((await httpJson(baseUrl, '/api/zkteco/agents', {}, tenantB.token)).body.data as unknown[]).length, 0);
    assert.equal((await httpJson(baseUrl, `/api/zkteco/agents/${issued.device.id}/rotate-key`, { method: 'POST' }, tenantB.token)).status, 404);
    assert.equal((await httpJson(baseUrl, `/api/zkteco/agents/${issued.device.id}`, { method: 'DELETE' }, tenantB.token)).status, 404);

    // Assert `appPool` (`shams_app`) fails closed with 0 rows without tenant context
    const unauthAgentsRes = await appPool.query('SELECT id FROM public.agent_devices');
    assert.equal(unauthAgentsRes.rowCount, 0);

    // Revoke device -> old/rotated key gets 401; attendance logs remain intact
    assert.equal((await httpJson(baseUrl, `/api/zkteco/agents/${issued.device.id}?mode=revoke`, { method: 'DELETE' }, tenantA.token)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/agent/heartbeat', { method: 'POST', headers: { 'X-Agent-Key': rotated.apiKey }, body: JSON.stringify({}) })).status, 401);
    const logsCount = await ownerPool.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM public.hr_attendance_logs WHERE tenant_id = $1', [tenantA.tenant.id]);
    assert.equal(logsCount.rows[0]?.cnt, 2);

    console.log(
      '[Agent Verify] PASSED: secret-free device CRUD, ON CONFLICT idempotency (2->0), analyze-day compat, 401/403/402 guards, key rotation/revocation, and RLS isolation verified.'
    );
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    if (createdTenantIds.length > 0) {
      await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    }
    const leftover = await ownerPool.query<{ cnt: number }>("SELECT COUNT(*)::int AS cnt FROM public.tenants WHERE slug LIKE 'agenta-%' OR slug LIKE 'agentb-%'");
    console.log(`LEFTOVER_TENANTS=${leftover.rows[0]?.cnt ?? -1}`);
    assert.equal(leftover.rows[0]?.cnt ?? -1, 0);
    await ownerPool.end();
    await appPool.end();
    closeSseHub();
    await closePool();
  }
}

export async function verifyAgentIngestionCLI(): Promise<void> {
  try {
    await verifyAgentIngestion();
    process.exit(0);
  } catch (err) {
    console.error('[Agent Verify] FAILED:', err);
    process.exit(1);
  }
}
