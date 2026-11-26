import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import type http from 'node:http';
import net, { type AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createServerApp } from '../../server/app';
import { loadLocalEnvIfPresent } from '../../server/db/migrate';
import { closePool, createPool } from '../../server/db/pool';
import { closeSseHub } from '../../server/routes/eventsRoutes';
import { httpJson } from '../../server/verifyBillingHelpers';
import { AgentRunner } from './agentRunner.js';
import { SLOW_PAUSE_BACKOFF_MS } from './cloudUploader.js';
import { loadAgentConfig, maskAgentApiKey } from './config.js';
import { OfflineAttendanceBuffer } from './offlineBuffer.js';
import { ZK_CMD, encodeTcpZkPacket, encodeZkTimestamp, tryDecodeTcpZkFrame } from './zkProtocol.js';
import { TcpZkAttendanceSource } from './zkTcpClient.js';

function buildZkAttPayload(): Buffer {
  const payload = Buffer.alloc(4 + 40 * 2);
  payload.writeUInt32LE(80, 0);
  const entries: Array<[string, number, number]> = [
    ['101', encodeZkTimestamp(2026, 11, 26, 8, 5, 0), 0],
    ['101', encodeZkTimestamp(2026, 11, 26, 16, 2, 0), 1],
  ];
  entries.forEach(([pin, ts, state], idx) => {
    const rec = payload.subarray(4 + idx * 40, 4 + (idx + 1) * 40);
    rec.writeUInt16LE(idx + 1, 0);
    Buffer.from(pin, 'ascii').copy(rec, 2);
    rec[26] = 1;
    rec.writeUInt32LE(ts, 27);
    rec[31] = state;
  });
  return payload;
}

async function startSimZkServer(serialNumber: string): Promise<{ port: number; close: () => Promise<void> }> {
  const attPayload = buildZkAttPayload();
  const sockets: net.Socket[] = [];
  const server = net.createServer((socket) => {
    sockets.push(socket);
    let rx: Buffer = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      rx = Buffer.concat([rx, chunk]);
      while (true) {
        const decoded = tryDecodeTcpZkFrame(rx);
        if (!decoded) break;
        rx = decoded.rest;
        const { command, replyId } = decoded.packet;
        if (command === ZK_CMD.OPTIONS_RRQ) {
          socket.write(encodeTcpZkPacket(ZK_CMD.ACK_OK, 4242, replyId, Buffer.from(`~SerialNumber=${serialNumber}\x00`, 'ascii')));
        } else if (command === ZK_CMD.ATTLOG_RRQ) {
          const sizeBuf = Buffer.allocUnsafe(4);
          sizeBuf.writeUInt32LE(attPayload.length, 0);
          socket.write(encodeTcpZkPacket(ZK_CMD.PREPARE_DATA, 4242, replyId, sizeBuf));
          socket.write(encodeTcpZkPacket(ZK_CMD.DATA, 4242, replyId, attPayload));
        } else {
          socket.write(encodeTcpZkPacket(ZK_CMD.ACK_OK, 4242, replyId));
        }
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  return {
    port: (server.address() as AddressInfo).port,
    close: async () => {
      for (const s of sockets) s.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

async function startStallTcpServer(): Promise<{ port: number; close: () => Promise<void> }> {
  const sockets: net.Socket[] = [];
  const server = net.createServer((socket) => {
    sockets.push(socket);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  return {
    port: (server.address() as AddressInfo).port,
    close: async () => {
      for (const s of sockets) s.destroy();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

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
  const zkSim = await startSimZkServer(serial);
  const stallSim = await startStallTcpServer();
  let buffer: OfflineAttendanceBuffer | null = null;
  let tenantId = '';

  try {
    // 1) Pure TCP client timeout test against silent socket
    const tcpClient = new TcpZkAttendanceSource();
    await assert.rejects(
      () => tcpClient.fetchAttendanceLogs('127.0.0.1', stallSim.port, 500),
      /انتهت مهلة|تعذر الاتصال|أغلق/
    );

    // 2) Provision Tenant A (Pro) + Employee + Agent Device Key
    const reg = await httpJson(cloud.baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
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

    const devRes = await httpJson(
      cloud.baseUrl,
      '/api/zkteco/agents',
      { method: 'POST', body: JSON.stringify({ name: 'بوابة المخزن', serialNumber: serial, deviceIp: '127.0.0.1' }) },
      tenant.token
    );
    assert.equal(devRes.status, 201);
    const { apiKey } = devRes.body.data as { apiKey: string };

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
      zkDeviceIp: '127.0.0.1',
      zkDevicePort: zkSim.port,
      zkTimeoutMs: 4000,
      httpTimeoutMs: 4000,
      bufferDbPath: dbPath,
    });
    const runner = new AgentRunner({ config, zkSource: tcpClient, buffer, logger: captureLogger });

    // 4) Cloud Down -> TCP pull succeeds & persists in WAL pending queue
    await cloud.stop();
    const offlineReport = await runner.runSyncCycle();
    assert.equal(offlineReport.zkError, null);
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
    const onlineReport = await runner.runSyncCycle();
    assert.equal(onlineReport.flush.syncedRows, 2);
    assert.equal(buffer.getStats().pending, 0);
    assert.equal(buffer.getStats().synced, 2);

    assert.equal((await runner.runHeartbeatCycle()).ok, true);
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
    const dupReport = await runner.runSyncCycle();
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
    await runner.runSyncCycle();
    const pausedStats = buffer.getStats();
    assert.equal(pausedStats.pending, 1);
    assert.ok((pausedStats.nextRetryAt ?? 0) >= Date.now() + SLOW_PAUSE_BACKOFF_MS - 15_000);

    await ownerPool.query("UPDATE public.tenants SET status = 'active' WHERE id = $1", [tenantId]);
    await ownerPool.query("UPDATE public.subscriptions SET status = 'active' WHERE tenant_id = $1", [tenantId]);
    buffer.forceEligiblePendingForTest();
    await runner.runSyncCycle();
    assert.equal(buffer.getStats().pending, 0);
    assert.equal(buffer.getStats().synced, 3);

    buffer.enqueuePunches(serial, [
      { deviceUserId: 'X'.repeat(70), badgeNumber: '101', checkTime: '2026-11-27 09:00:00', checkType: 'I', verifyCode: '1', sn: serial, source: 'zkteco' },
    ]);
    await runner.runSyncCycle();
    const afterRecovery = buffer.getStats();
    assert.equal(afterRecovery.pending, 0);
    assert.equal(afterRecovery.synced, 3);
    assert.equal(afterRecovery.failedPermanent, 1);

    // 30-day retention prunes ONLY aged `synced` rows, never recent `synced` or `failed_permanent`
    const aged = buffer.enqueuePunches(serial, [
      { deviceUserId: '101', badgeNumber: '101', checkTime: '2026-10-01 08:00:00', checkType: 'I', verifyCode: '1', sn: serial, source: 'zkteco' },
    ]);
    assert.equal(aged.inserted, 1);
    const pendingRow = buffer.getPendingBatch(1);
    buffer.markSynced([pendingRow[0].id], Date.now() - 31 * 24 * 60 * 60 * 1000);
    assert.equal(buffer.pruneSyncedOlderThan(30), 1);
    assert.equal(buffer.getStats().synced, 3);

    // 8) Verify raw AGENT_API_KEY NEVER leaked into any log line
    const joinedLogs = capturedLogs.join('\n');
    assert.ok(!joinedLogs.includes(apiKey), 'Raw AGENT_API_KEY leaked in logs!');
    assert.ok(joinedLogs.includes(maskAgentApiKey(apiKey)), 'Masked key prefix missing from logs');

    console.log(
      '[agent-local:verify] PASS: ZKTeco TCP protocol, timeout disposal, WAL FULL buffer, outage replay, zero-dups, 402/400 backoff, 30d prune, masked keys.'
    );
  } finally {
    if (buffer) buffer.close();
    await zkSim.close();
    await stallSim.close();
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
