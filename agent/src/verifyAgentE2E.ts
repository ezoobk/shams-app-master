import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import type http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createServerApp } from '../../server/app';
import { loadLocalEnvIfPresent } from '../../server/db/migrate';
import { closePool, createPool } from '../../server/db/pool';
import type { FingerprintSetupView } from '../../server/services/fingerprintDeviceService';
import { closeSseHub } from '../../server/routes/eventsRoutes';
import { linkAgentForVerify } from '../../server/verifyAgentHelpers';
import { httpJson } from '../../server/verifyBillingHelpers';
import { AgentRunner } from './agentRunner.js';
import { SLOW_PAUSE_BACKOFF_MS } from './cloudUploader.js';
import { loadAgentConfig, maskAgentApiKey } from './config.js';
import { OfflineAttendanceBuffer } from './offlineBuffer.js';
import { startZkSimulator } from './zkSimulator.js';
import { TcpZkAttendanceSource } from './zkTcpClient.js';

async function listenCloud(requestedPort = 0): Promise<{
  baseUrl: string;
  port: number;
  stop: () => Promise<void>;
}> {
  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(requestedPort, '127.0.0.1', () => resolve(s));
  });
  const port = (server.address() as AddressInfo).port;
  return {
    port,
    baseUrl: `http://127.0.0.1:${port}`,
    stop: async () => {
      server.closeAllConnections();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

/**
 * Gate 2C End-to-End Local ZKTeco Agent Verification (`npm run agent-local:verify`).
 */
export async function verifyAgentE2E(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL required');

  const ownerPool = createPool(migrationUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shams-agent-e2e-'));
  const dbPath = path.join(tmpDir, 'offline-buffer.sqlite');

  let cloud = await listenCloud(0);
  const cloudPort = cloud.port;
  const serial = `SN-ZK-${runSuffix}`;
  const zkSim = await startZkSimulator({
    serial,
    commKey: '2468',
    punches: [
      { user: '101', time: '2026-11-26 08:05:00' },
      { user: '101', time: '2026-11-26 16:02:00', state: 1 },
    ],
  });
  let buffer: OfflineAttendanceBuffer | null = null;
  let secondBuffer: OfflineAttendanceBuffer | null = null;
  let tenantId = '';

  try {
    // 2) Provision Tenant A (Pro) + Employee + Agent Device Key
    const reg = await httpJson(cloud.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: `مصنع الوكيل ${runSuffix}`,
        companyNameEn: `AgentFactory ${runSuffix}`,
        adminDisplayName: 'مدير الوكيل',
        adminUsername: `zk_admin_${runSuffix}`,
        adminPassword: 'AgentE2E#2026',
      }),
    });
    assert.equal(reg.status, 201);
    const tenant = reg.body.data as { token: string; tenant: { id: string } };
    tenantId = tenant.tenant.id;

    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'pro', status = 'active' WHERE tenant_id = $1", [tenantId]);
    await ownerPool.query("UPDATE public.tenants SET plan = 'pro', status = 'active', max_users = 10 WHERE id = $1", [tenantId]);
    await ownerPool.query(
      "INSERT INTO public.hr_shifts (tenant_id, id, name, start_time, end_time, work_hours, work_days, is_default) VALUES ($1, 'SH-E2E', 'صباحي', '08:00', '16:00', 8, '[\"Saturday\",\"Sunday\",\"Monday\",\"Tuesday\",\"Wednesday\",\"Thursday\"]'::jsonb, TRUE)",
      [tenantId]
    );
    await ownerPool.query(
      "INSERT INTO public.hr_employees (tenant_id, id, badge_number, name, shift_id, shift_ids, is_zk_linked, attendance_mode, salary_type, basic_salary, is_active) VALUES ($1, 'EMP-E2E-1', '101', 'طارق سالم', 'SH-E2E', '[\"SH-E2E\"]'::jsonb, TRUE, 'biometric', 'monthly', 3000, TRUE)",
      [tenantId]
    );

    const { apiKey } = await linkAgentForVerify(cloud.baseUrl, tenant.token);
    const admin = async (url: string, method = 'GET', body?: unknown) => {
      const res = await httpJson(cloud.baseUrl, url, { method, body: body ? JSON.stringify(body) : undefined }, tenant.token);
      assert.ok(res.status < 300, `${method} ${url}: ${JSON.stringify(res.body)}`);
      return res.body.data;
    };
    const deviceForm = { name: 'بوابة المخزن', ip: '127.0.0.1', port: zkSim.port };
    const { id: deviceId } = (await admin('/api/zkteco/devices', 'POST', deviceForm)) as { id: string };
    const deviceNow = async () => ((await admin('/api/zkteco/setup')) as FingerprintSetupView).devices[0];

    // 3) SQLite WAL + FULL durability PRAGMA check
    buffer = new OfflineAttendanceBuffer(dbPath);
    const pragmas = buffer.getPragmaState();
    assert.equal(pragmas.journalMode, 'wal');
    assert.equal(pragmas.synchronous, 2);
    assert.ok(pragmas.busyTimeout >= 5000);

    const capturedLogs: string[] = [];
    const captureLogger = {
      info: (m: string) => capturedLogs.push(m),
      warn: (m: string) => capturedLogs.push(m),
      error: (m: string) => capturedLogs.push(m),
    };

    const config = loadAgentConfig({
      cloudApiUrl: cloud.baseUrl,
      agentApiKey: apiKey,
      zkTimeoutMs: 4000,
      httpTimeoutMs: 4000,
      pollIntervalMs: 60_000,
      bufferDbPath: dbPath,
    });
    const runner = new AgentRunner({ config, zkSource: new TcpZkAttendanceSource(true), buffer, logger: captureLogger });

    // 3b) The device asks for its password: the admin sees why, adds it on the site, and tests from there
    await runner.runCycle();
    assert.equal((await deviceNow()).lastErrorCode, 'COMM_KEY_REQUIRED');
    assert.equal(buffer.getStats().pending, 0);
    await admin(`/api/zkteco/devices/${deviceId}`, 'PUT', { ...deviceForm, commKey: '2468' });
    await admin(`/api/zkteco/devices/${deviceId}/command`, 'POST', { command: 'test' });
    assert.equal((await runner.checkIn()).ok, true);

    // 4) Cloud Down -> TCP pull succeeds & persists in WAL pending queue
    await cloud.stop();
    const offlineReport = await runner.pullAll();
    assert.equal(offlineReport.fetchedCount, 2);
    assert.equal(offlineReport.enqueuedNew, 2);
    assert.equal(offlineReport.flush.deferredRows, 2);

    const statsOffline = buffer.getStats();
    assert.equal(statsOffline.pending, 2);
    assert.equal(statsOffline.synced, 0);
    assert.equal(statsOffline.maxRetryCount, 1);
    assert.ok((statsOffline.nextRetryAt ?? 0) > Date.now());

    const pgOfflineCnt = Number(
      (await ownerPool.query('SELECT COUNT(*) AS cnt FROM public.hr_attendance_logs WHERE tenant_id = $1', [tenantId])).rows[0].cnt
    );
    assert.equal(pgOfflineCnt, 0);

    // 5) Cloud Restored -> auto-flush + heartbeat + analyze-day + stats connectedAgentsCount === 1
    cloud = await listenCloud(cloudPort);
    buffer.forceEligiblePendingForTest();
    await runner.runCycle();
    assert.equal(buffer.getStats().pending, 0);
    assert.equal(buffer.getStats().synced, 2);

    const tested = await deviceNow();
    assert.deepEqual([tested.command?.ok, tested.lastErrorCode, tested.serialNumber, tested.model], [true, null, serial, 'F18/ID']);
    assert.equal(tested.lastPunchAt, '2026-11-26T14:02:00.000Z');
    const statsAfterHb = (await httpJson(cloud.baseUrl, '/api/zkteco/stats', {}, tenant.token)).body.data as {
      connectedAgentsCount: number;
    };
    assert.equal(statsAfterHb.connectedAgentsCount, 1);

    const analyzeRes = await httpJson(
      cloud.baseUrl,
      '/api/attendance/analyze-day',
      { method: 'POST', body: JSON.stringify({ date: '2026-11-26', employeeId: 'EMP-E2E-1' }) },
      tenant.token
    );
    assert.equal(analyzeRes.status, 200);
    const analysis = analyzeRes.body.data as { firstIn: string | null; lastOut: string | null; status: string };
    assert.ok(analysis.firstIn && analysis.lastOut && analysis.status !== 'absent');

    // 6) Re-pull same ZKTeco logs -> 0 duplicates locally or in PostgreSQL
    const dupReport = await runner.pullAll();
    assert.equal(dupReport.fetchedCount, 2);
    assert.equal(dupReport.enqueuedNew, 0);
    const pgAfterDupCnt = Number(
      (await ownerPool.query('SELECT COUNT(*) AS cnt FROM public.hr_attendance_logs WHERE tenant_id = $1', [tenantId])).rows[0].cnt
    );
    assert.equal(pgAfterDupCnt, 2);

    // 7) 402 Past Due retention (~15m pause, stays pending) -> Renew recovery -> 400 permanent failure -> 30d prune
    await ownerPool.query("UPDATE public.tenants SET status = 'past_due' WHERE id = $1", [tenantId]);
    await ownerPool.query("UPDATE public.subscriptions SET status = 'past_due' WHERE tenant_id = $1", [tenantId]);
    buffer.enqueuePunches(serial, [
      { deviceUserId: '101', badgeNumber: '101', checkTime: '2026-11-27 08:10:00', checkType: 'I', verifyCode: '1', sn: serial, source: 'zkteco' },
    ]);
    await runner.pullAll();
    const pausedStats = buffer.getStats();
    assert.equal(pausedStats.pending, 1);
    assert.ok((pausedStats.nextRetryAt ?? 0) >= Date.now() + SLOW_PAUSE_BACKOFF_MS - 15_000);

    await ownerPool.query("UPDATE public.tenants SET status = 'active' WHERE id = $1", [tenantId]);
    await ownerPool.query("UPDATE public.subscriptions SET status = 'active' WHERE tenant_id = $1", [tenantId]);
    buffer.forceEligiblePendingForTest();
    await runner.pullAll();
    assert.equal(buffer.getStats().pending, 0);
    assert.equal(buffer.getStats().synced, 3);

    buffer.enqueuePunches(serial, [
      ...['09:01', '09:02', '09:03'].map((t) => ({ deviceUserId: '101', badgeNumber: '101', checkTime: `2026-11-27 ${t}:00`, checkType: 'I' as const, verifyCode: '1', sn: serial, source: 'zkteco' })),
      { deviceUserId: 'X'.repeat(70), badgeNumber: '101', checkTime: '2026-11-27 09:00:00', checkType: 'I', verifyCode: '1', sn: serial, source: 'zkteco' },
      { deviceUserId: '101', badgeNumber: '101', checkTime: '2026-11-27 09:04:00', checkType: 'I', verifyCode: '1', sn: serial, source: 'zkteco' },
    ]);
    await runner.pullAll();
    const afterRecovery = buffer.getStats();
    assert.equal(afterRecovery.pending, 0);
    assert.equal(afterRecovery.synced, 7, 'one bad punch does not hold back the good ones around it');
    assert.equal(afterRecovery.failedPermanent, 1);

    // 30-day retention prunes ONLY aged `synced` rows, never recent `synced` or `failed_permanent`
    const aged = buffer.enqueuePunches(serial, [
      { deviceUserId: '101', badgeNumber: '101', checkTime: '2026-10-01 08:00:00', checkType: 'I', verifyCode: '1', sn: serial, source: 'zkteco' },
    ]);
    assert.equal(aged.inserted, 1);
    const pendingRow = buffer.getPendingBatch(1);
    buffer.markSynced([pendingRow[0].id], Date.now() - 31 * 24 * 60 * 60 * 1000);
    assert.equal(buffer.pruneSyncedOlderThan(30), 1);
    assert.equal(buffer.getStats().synced, 7);

    // 7b) «Pull now» brings a new punch at once; a second PC linked later finds nothing new to add
    zkSim.options.punches.push({ user: '101', time: '2026-11-28 08:00:30' });
    await admin(`/api/zkteco/devices/${deviceId}/command`, 'POST', { command: 'pull' });
    await runner.runCycle();
    assert.match((await deviceNow()).command?.message ?? '', /1 بصمة جديدة من 3/);
    const count = async () =>
      Number((await ownerPool.query('SELECT COUNT(*) AS cnt FROM public.hr_attendance_logs WHERE tenant_id = $1', [tenantId])).rows[0].cnt);
    const before = await count();
    const second = await linkAgentForVerify(cloud.baseUrl, tenant.token, 'SECOND-PC');
    secondBuffer = new OfflineAttendanceBuffer(path.join(tmpDir, 'second.sqlite'));
    const secondRunner = new AgentRunner({
      config: { ...config, agentApiKey: second.apiKey },
      zkSource: new TcpZkAttendanceSource(true),
      buffer: secondBuffer,
      logger: captureLogger,
    });
    await secondRunner.runCycle();
    assert.equal(secondBuffer.getStats().synced, 3);
    assert.equal(await count(), before, 'the second PC adds no copies');
    const readsBefore = zkSim.connections();
    await runner.runCycle();
    assert.equal((await runner.pullAll()).fetchedCount, 0);
    assert.equal(zkSim.connections(), readsBefore, 'the replaced PC stops reading the device');

    // 8) Verify raw AGENT_API_KEY NEVER leaked into any log line
    const joinedLogs = capturedLogs.join('\n');
    assert.ok(!joinedLogs.includes(apiKey), 'Raw AGENT_API_KEY leaked in logs!');
    assert.ok(joinedLogs.includes(maskAgentApiKey(apiKey)), 'Masked key prefix missing from logs');

    console.log(
      '[agent-local:verify] PASS: device password, test and pull commands, outage replay, no copies, 402/400 handling, second PC takes over, masked keys.'
    );
  } finally {
    buffer?.close();
    secondBuffer?.close();
    await zkSim.close();
    await cloud.stop();
    if (tenantId) await ownerPool.query('DELETE FROM public.tenants WHERE id = $1', [tenantId]);
    const leftovers = await ownerPool.query("SELECT COUNT(*) AS cnt FROM public.tenants WHERE name LIKE 'مصنع الوكيل %'");
    assert.equal(Number(leftovers.rows[0].cnt), 0);
    fs.rmSync(tmpDir, { recursive: true, force: true });
    await ownerPool.end();
    await closePool();
    closeSseHub();
  }
}

export async function verifyAgentE2ECLI(): Promise<void> {
  try {
    await verifyAgentE2E();
    process.exit(0);
  } catch (err) {
    console.error('[agent-local:verify] FAILED:', err);
    process.exit(1);
  }
}
