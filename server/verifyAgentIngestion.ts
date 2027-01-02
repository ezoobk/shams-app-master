import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { signAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';
import { linkAgentForVerify } from './verifyAgentHelpers';
import { httpJson } from './verifyBillingHelpers';
import type { FingerprintDeviceView, FingerprintSetupView } from './services/fingerprintDeviceService';

/**
 * Live verification suite (`npm run agent:verify`): linking by one-time code, one active agent per company,
 * the settings page for admins only, devices and commands, each punch saved once whatever brought the
 * saved copy, the `/api/agent/*` boundary, plan and expiry rules, alerts, and isolation between companies.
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
  process.env.AGENT_PAIRING_RATE_LIMIT_MAX = '100';

  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    // Register Tenant A (moved to Starter first) & upgrade to Pro via ownerPool; also Tenant B (Pro)
    const regA = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ phone: '0912345678', companyName: `شركة بصمة أ ${runSuffix}`, companyNameEn: `AgentA ${runSuffix}`, adminDisplayName: 'مدير أ', adminUsername: `agenta_${runSuffix}`, adminPassword: 'AgentPass#2026' }),
    });
    assert.equal(regA.status, 201);
    const tenantA = regA.body.data as { token: string; tenant: { id: string } };
    createdTenantIds.push(tenantA.tenant.id);

    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'starter' WHERE tenant_id = $1", [tenantA.tenant.id]);

    // (e1) Starter plan rejected with 403 FEATURE_NOT_IN_PLAN on `/api/zkteco/*`
    const starterCreate = await httpJson(baseUrl, '/api/zkteco/pairing-code', { method: 'POST' }, tenantA.token);
    assert.equal(starterCreate.status, 403);
    assert.equal(starterCreate.body.code, 'FEATURE_NOT_IN_PLAN');

    // Upgrade Tenant A & create regular employee to verify ADMIN_ROLE_REQUIRED
    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'pro', status = 'active' WHERE tenant_id = $1", [tenantA.tenant.id]);
    await ownerPool.query("UPDATE public.tenants SET plan = 'pro', status = 'active', max_users = 10 WHERE id = $1", [tenantA.tenant.id]);
    const staffToken = signAuthToken({ id: `staff-${runSuffix}`, username: `stf_${runSuffix}`, displayName: 'موظف', role: 'user', tenantId: tenantA.tenant.id });
    const setupCalls: Array<[string, string]> = [
      ['GET', '/api/zkteco/setup'], ['GET', '/api/zkteco/alert'], ['POST', '/api/zkteco/pairing-code'], ['POST', '/api/zkteco/installer-link'],
      ['POST', '/api/zkteco/agent/stop'], ['POST', '/api/zkteco/devices'], ['PUT', '/api/zkteco/devices/x'], ['DELETE', '/api/zkteco/devices/x'],
      ['POST', '/api/zkteco/devices/x/command'],
    ];
    // An admin whose role was changed keeps an old token: the role saved now decides.
    await ownerPool.query(
      `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, is_active)
       VALUES ($1, $2, $3, 'مدير سابق', 'x', 'user', '{"hr":["view","edit","create","delete","sync"]}'::jsonb, TRUE)`,
      [tenantA.tenant.id, `former-${runSuffix}`, `former_${runSuffix}`]
    );
    const formerAdminToken = signAuthToken({ id: `former-${runSuffix}`, username: `former_${runSuffix}`, displayName: 'مدير سابق', role: 'admin', tenantId: tenantA.tenant.id });
    for (const token of [staffToken, formerAdminToken]) {
      for (const [method, url] of setupCalls) {
        const res = await httpJson(baseUrl, url, { method }, token);
        assert.deepEqual([res.status, res.body.code], [403, 'ADMIN_ROLE_REQUIRED'], `${method} ${url} is for company admins only`);
      }
    }

    // Seed shift & employee for analyze-day compatibility verification
    await ownerPool.query(
      "INSERT INTO public.hr_shifts (tenant_id, id, name, start_time, end_time, work_hours, work_days, is_default) VALUES ($1, 'SH-AG', 'صباحي', '08:00', '16:00', 8, '[\"Saturday\",\"Sunday\",\"Monday\",\"Tuesday\",\"Wednesday\",\"Thursday\"]'::jsonb, TRUE)",
      [tenantA.tenant.id]
    );
    await ownerPool.query(
      "INSERT INTO public.hr_employees (tenant_id, id, badge_number, name, shift_id, shift_ids, is_zk_linked, attendance_mode, salary_type, basic_salary, is_active) VALUES ($1, 'EMP-AG-1', '101', 'علي سالم', 'SH-AG', '[\"SH-AG\"]'::jsonb, TRUE, 'biometric', 'monthly', 2500, TRUE)",
      [tenantA.tenant.id]
    );

    // (a) Linking: the code works once, its hash alone is stored, and a wrong or old code is refused
    const setupOf = async (token: string) =>
      (await httpJson(baseUrl, '/api/zkteco/setup', {}, token)).body.data as FingerprintSetupView;
    const claim = (code: string) =>
      httpJson(baseUrl, '/api/public/agent-pairing/claim', { method: 'POST', body: JSON.stringify({ code, hostName: 'PC' }) });
    const newCode = async () =>
      ((await httpJson(baseUrl, '/api/zkteco/pairing-code', { method: 'POST' }, tenantA.token)).body.data as { code: string }).code;
    assert.deepEqual([(await claim('AAAA-AAAA')).status, (await claim('')).status], [400, 400]);
    const replacedCode = await newCode();
    const expiredCode = await newCode();
    const stored = await ownerPool.query('SELECT code_hash FROM public.agent_pairing_codes WHERE tenant_id = $1', [tenantA.tenant.id]);
    assert.ok(stored.rowCount === 1 && !stored.rows[0].code_hash.includes(expiredCode.replace('-', '')));
    assert.equal((await claim(replacedCode)).status, 400, 'a new code replaces the previous one');
    await ownerPool.query("UPDATE public.agent_pairing_codes SET expires_at = NOW() - INTERVAL '1 second' WHERE tenant_id = $1", [tenantA.tenant.id]);
    assert.equal((await claim(expiredCode)).body.code, 'PAIRING_CODE_INVALID');
    const raceCode = await newCode();
    const race = await Promise.all([claim(raceCode), claim(raceCode.toLowerCase())]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 400], 'a code links exactly one PC');

    const issued = await linkAgentForVerify(baseUrl, tenantA.token);
    assert.ok(issued.apiKey.startsWith('shms_ag_'));
    assert.equal(issued.tenantId, tenantA.tenant.id);
    const linked = await setupOf(tenantA.token);
    assert.deepEqual([linked.agent?.id, linked.agent?.hostName, linked.agent?.isConnected], [issued.agentId, 'FACTORY-PC', false]);
    assert.ok(!JSON.stringify(linked).includes('hash') && !JSON.stringify(linked).includes(issued.apiKey));

    // (a2) Devices: local addresses only, one per address, and the password is never sent back
    const device = (body: unknown, method = 'POST', id = '') =>
      httpJson(baseUrl, `/api/zkteco/devices${id && `/${id}`}`, { method, body: JSON.stringify(body) }, tenantA.token);
    assert.equal((await device({ name: 'خارجي', ip: '8.8.8.8' })).body.code, 'DEVICE_IP_NOT_LOCAL');
    assert.equal((await device({ name: 'كلمة مرور خاطئة', ip: '192.168.16.200', commKey: 'abc' })).status, 400);
    const added = await device({ name: 'البوابة', ip: '192.168.16.200', commKey: '4321' });
    assert.equal(added.status, 201);
    const gate = added.body.data as FingerprintDeviceView;
    assert.deepEqual([gate.port, gate.hasCommKey], [4370, true]);
    assert.ok(!JSON.stringify(added.body).includes('4321'));
    assert.equal((await device({ name: 'مكرر', ip: '192.168.16.200' })).body.code, 'DEVICE_ALREADY_ADDED');
    const secret = await ownerPool.query('SELECT comm_key_enc FROM public.fingerprint_devices WHERE id = $1', [gate.id]);
    assert.ok(!String(secret.rows[0].comm_key_enc).includes('4321'), 'the device password is stored encrypted');
    const command = (kind: string) =>
      httpJson(baseUrl, `/api/zkteco/devices/${gate.id}/command`, { method: 'POST', body: JSON.stringify({ command: kind }) }, tenantA.token);
    assert.equal((await command('test')).body.code, 'AGENT_NOT_CONNECTED');

    // (b) Heartbeat + attendance/batch + exact ON CONFLICT idempotency + stats + analyze-day check
    const hbRes = await httpJson(baseUrl, '/api/agent/heartbeat', { method: 'POST', headers: { 'X-Agent-Key': issued.apiKey }, body: JSON.stringify({ hostName: 'FACTORY-PC', networks: ['192.168.0.102/24'] }) });
    assert.equal(hbRes.status, 200);

    const statsAfterHb = (await httpJson(baseUrl, '/api/zkteco/stats', {}, tenantA.token)).body.data as { connectedAgentsCount: number; totalAgentsCount: number; lastHeartbeatAt: string | null };
    assert.equal(statsAfterHb.totalAgentsCount, 1);
    assert.equal(statsAfterHb.connectedAgentsCount, 1);
    assert.ok(Boolean(statsAfterHb.lastHeartbeatAt));

    // (b1) The agent gets the devices with their passwords, runs a command and answers it once
    type AgentConfig = { devices: Array<{ id: string; commKey: string; command: { id: string; kind: string } | null }> };
    const beat = async (devices: unknown[] = [], key = issued.apiKey) => {
      const res = await httpJson(baseUrl, '/api/agent/heartbeat', { method: 'POST', headers: { 'X-Agent-Key': key }, body: JSON.stringify({ hostName: 'FACTORY-PC', devices }) });
      assert.equal(res.status, 200, JSON.stringify(res.body));
      return (res.body.data as { config: AgentConfig }).config;
    };
    assert.deepEqual((hbRes.body.data as { config: AgentConfig }).config.devices.map((d) => [d.id, d.commKey, d.command]), [[gate.id, '4321', null]]);
    assert.equal((await command('test')).status, 200);
    const asked = (await beat()).devices[0].command;
    assert.equal(asked?.kind, 'test');
    assert.equal((await beat([{ id: gate.id, ok: false, errorCode: 'UNREACHABLE', error: 'لا يصل', commandId: asked?.id }])).devices[0].command, null);
    let seen = (await setupOf(tenantA.token)).devices[0];
    assert.deepEqual([seen.lastErrorCode, seen.command?.ok, seen.command?.message, seen.lastOkAt], ['UNREACHABLE', false, 'لا يصل', null]);
    await beat([{ id: gate.id, ok: true, serialNumber: 'SN-1', model: 'F18/ID', logCount: 9, lastPunchAt: '2026-11-26 16:02:00' }]);
    seen = (await setupOf(tenantA.token)).devices[0];
    assert.deepEqual([seen.lastErrorCode, seen.serialNumber, seen.logCount, seen.lastPunchAt], [null, 'SN-1', 9, '2026-11-26T14:02:00.000Z']);
    // Editing without typing the password keeps it; an empty one removes it
    assert.equal((await device({ name: 'البوابة', ip: '192.168.16.201' }, 'PUT', gate.id)).status, 200);
    assert.equal((await beat()).devices[0].commKey, '4321');
    assert.equal(((await device({ name: 'البوابة', ip: '192.168.16.201', commKey: '' }, 'PUT', gate.id)).body.data as FingerprintDeviceView).hasCommKey, false);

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

    // (b2) A punch already saved by the old program or an earlier agent is not saved again; a hand-typed one is not a copy
    const imported = `${punchDate}T12:30:15+02:00`;
    await ownerPool.query(
      `INSERT INTO public.hr_attendance_logs (tenant_id, id, user_id, badge_number, log_date, check_time, check_type, sn, source)
       VALUES ($1, 'OLD-1', '101', '101', $2::date, $3::timestamptz, 'I', 'OTHER-SN', 'zkteco_direct'),
              ($1, 'HAND-1', '101', '101', $2::date, $3::timestamptz + INTERVAL '1 hour', 'I', NULL, 'manual')`,
      [tenantA.tenant.id, punchDate, imported]
    );
    const mixed = await httpJson(baseUrl, '/api/agent/attendance/batch', { method: 'POST', headers: { 'X-Agent-Key': issued.apiKey }, body: JSON.stringify({ records: [
      ...punches,
      { deviceUserId: '101', checkTime: `${punchDate} 12:30:15` },
      { deviceUserId: '101', checkTime: `${punchDate} 13:30:15` },
      { deviceUserId: '101', checkTime: `${punchDate} 13:30:15` },
    ] }) });
    assert.deepEqual([(mixed.body.data as { insertedCount: number }).insertedCount, (mixed.body.data as { duplicateCount: number }).duplicateCount], [1, 4]);
    await ownerPool.query("DELETE FROM public.hr_attendance_logs WHERE tenant_id = $1 AND check_time BETWEEN $2::timestamptz AND $2::timestamptz + INTERVAL '2 hours'", [tenantA.tenant.id, imported]);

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
    const forgedAgentJwt = signAuthToken({ id: `agent:${issued.agentId}`, username: 'x', role: 'agent', tenantId: tenantA.tenant.id });
    assert.equal((await httpJson(baseUrl, '/api/collection/customers', {}, forgedAgentJwt)).status, 403);

    // (d) Linking another PC stops the first one at once: one active agent per company
    const rotated = await linkAgentForVerify(baseUrl, tenantA.token, 'NEW-PC');
    assert.notEqual(rotated.apiKey, issued.apiKey);
    assert.equal((await httpJson(baseUrl, '/api/agent/heartbeat', { method: 'POST', headers: { 'X-Agent-Key': issued.apiKey }, body: JSON.stringify({}) })).status, 401);
    await beat([], rotated.apiKey);
    const activeAgents = await ownerPool.query("SELECT id FROM public.agent_devices WHERE tenant_id = $1 AND status = 'active'", [tenantA.tenant.id]);
    assert.deepEqual(activeAgents.rows.map((r) => r.id), [rotated.agentId]);

    // (d2) The alert: silent for a working day, with the reason; quiet when punches are recent
    const alertOf = async () => (await httpJson(baseUrl, '/api/zkteco/alert', {}, tenantA.token)).body.data as { reason: string } | null;
    assert.equal(await alertOf(), null, 'a device added today is given time');
    await ownerPool.query("UPDATE public.fingerprint_devices SET created_at = NOW() - INTERVAL '30 days' WHERE tenant_id = $1", [tenantA.tenant.id]);
    assert.equal((await alertOf())?.reason, 'no_punches');
    await beat([{ id: gate.id, ok: false, errorCode: 'UNREACHABLE', error: 'x' }], rotated.apiKey);
    assert.equal((await alertOf())?.reason, 'device_error');
    await ownerPool.query("UPDATE public.agent_devices SET last_heartbeat_at = NOW() - INTERVAL '1 hour' WHERE id = $1", [rotated.agentId]);
    assert.equal((await alertOf())?.reason, 'agent_offline');
    await ownerPool.query("INSERT INTO public.hr_attendance_logs (tenant_id, id, user_id, badge_number, log_date, check_time, source) VALUES ($1, 'NOW-1', '999', '999', CURRENT_DATE, NOW(), 'zkteco')", [tenantA.tenant.id]);
    assert.equal(await alertOf(), null);
    await ownerPool.query("DELETE FROM public.hr_attendance_logs WHERE tenant_id = $1 AND id = 'NOW-1'", [tenantA.tenant.id]);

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
      body: JSON.stringify({ phone: '0912345678', companyName: `شركة بصمة ب ${runSuffix}`, companyNameEn: `AgentB ${runSuffix}`, adminDisplayName: 'مدير ب', adminUsername: `agentb_${runSuffix}`, adminPassword: 'AgentPass#2026' }),
    });
    const tenantB = regB.body.data as { token: string; tenant: { id: string } };
    createdTenantIds.push(tenantB.tenant.id);
    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'pro', status = 'active' WHERE tenant_id = $1", [tenantB.tenant.id]);

    const setupB = await setupOf(tenantB.token);
    assert.deepEqual([setupB.agent, setupB.devices], [null, []]);
    for (const [method, url] of [['PUT', ''], ['DELETE', ''], ['POST', '/command']]) {
      const res = await httpJson(baseUrl, `/api/zkteco/devices/${gate.id}${url}`, { method, body: JSON.stringify({ name: 'اختراق', ip: '10.0.0.1', command: 'pull' }) }, tenantB.token);
      assert.ok([404, 409].includes(res.status), `${method} on another company's device`);
    }
    const agentB = await linkAgentForVerify(baseUrl, tenantB.token);
    assert.deepEqual((await beat([{ id: gate.id, ok: false, errorCode: 'HACK', error: 'x' }], agentB.apiKey)).devices, []);
    assert.equal((await httpJson(baseUrl, `/api/zkteco/devices/${gate.id}/command`, { method: 'POST', body: JSON.stringify({ command: 'pull' }) }, tenantB.token)).status, 404);
    seen = (await setupOf(tenantA.token)).devices[0];
    assert.deepEqual([seen.name, seen.lastErrorCode], ['البوابة', 'UNREACHABLE'], 'one company cannot touch another company’s device');
    assert.equal((await setupOf(tenantA.token)).agent?.id, rotated.agentId, 'linking in one company leaves the other linked');

    // Assert `appPool` (`shams_app`) fails closed with 0 rows without tenant context
    const unauthAgentsRes = await appPool.query('SELECT id FROM public.agent_devices');
    assert.equal(unauthAgentsRes.rowCount, 0);
    assert.equal((await appPool.query('SELECT id FROM public.fingerprint_devices')).rowCount, 0);
    assert.equal((await appPool.query('SELECT tenant_id FROM public.agent_pairing_codes')).rowCount, 0);

    // Stopping the agent ends its key; attendance logs remain intact
    assert.equal((await httpJson(baseUrl, '/api/zkteco/agent/stop', { method: 'POST' }, tenantA.token)).status, 200);
    assert.equal((await setupOf(tenantA.token)).agent, null);
    assert.equal((await httpJson(baseUrl, '/api/agent/heartbeat', { method: 'POST', headers: { 'X-Agent-Key': rotated.apiKey }, body: JSON.stringify({}) })).status, 401);
    const logsCount = await ownerPool.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM public.hr_attendance_logs WHERE tenant_id = $1', [tenantA.tenant.id]);
    assert.equal(logsCount.rows[0]?.cnt, 2);

    console.log(
      '[Agent Verify] PASSED: one-time linking, one active agent, admin-only setup, devices and commands, no copied punches, 401/403/402 guards, alerts and RLS isolation verified.'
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
