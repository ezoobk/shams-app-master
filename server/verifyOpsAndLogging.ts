import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { Writable } from 'node:stream';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { closeSseHub } from './routes/eventsRoutes';
import { httpJson } from './verifyBillingHelpers';

function readRaw(relPath: string): string {
  const full = path.resolve(process.cwd(), relPath);
  assert.ok(fs.existsSync(full), `Missing required T3.4 file: ${relPath}`);
  return fs.readFileSync(full, 'utf8');
}

function assertPureLfScript(relPath: string): string {
  const content = readRaw(relPath);
  assert.ok(!content.includes('\r'), `${relPath} must use LF line endings only (zero CR)`);
  assert.match(content, /^#!\/usr\/bin\/env bash\nset -euo pipefail\numask 077/m);
  return content;
}

/**
 * Live verification suite for T3.4 (`npm run ops:verify`):
 * - Captures live Pino JSON log lines from `createServerApp()` without polluting stdout.
 * - Verifies `request_id` (`X-Request-Id`), `tenant_id`, `duration_ms`, `status_code`, and
 *   complete redaction of Bearer JWT, `X-Agent-Key`, `?ticket=...`, `?sig=...`, and `?key=...`.
 * - Verifies average internal HTTP response latency `< 150ms`.
 * - Verifies encrypted backup & restore drill shell scripts (LF, umask 077, trap, AES-256,
 *   `--passphrase-fd` without CLI passphrase leaks, sha256, 7d/4w retention after upload, `relforcerowsecurity`).
 */
export async function verifyOpsAndLogging(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl && appUrl, 'MIGRATION_DATABASE_URL & DATABASE_URL required');

  const capturedLines: string[] = [];
  let lineBuf = '';
  const logSink = new Writable({
    write(chunk: Buffer | string, _enc, cb) {
      lineBuf += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
      const parts = lineBuf.split('\n');
      lineBuf = parts.pop() ?? '';
      for (const p of parts) {
        if (p.trim()) capturedLines.push(p.trim());
      }
      cb();
    },
  });

  const ownerPool = createPool(migrationUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  let tenantId = '';

  const app = createServerApp({
    serveStatic: false,
    logDestination: logSink,
    logLevel: 'info',
  });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    // 1) Custom X-Request-Id echo + public latency sampling
    const reqIdCustom = `ops-verify-${runSuffix}`;
    const healthRes = await fetch(`${baseUrl}/api/health`, {
      headers: { 'X-Request-Id': reqIdCustom },
    });
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-request-id'), reqIdCustom);

    // 2) Register ephemeral tenant to verify authenticated `tenant_id` in Pino logs
    const regRes = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: `شركة السجلات ${runSuffix}`,
        companyNameEn: `OpsVerify ${runSuffix}`,
        adminDisplayName: 'مدير العمليات',
        adminUsername: `ops_admin_${runSuffix}`,
        adminPassword: 'OpsVerifyPass#2026',
      }),
    });
    assert.equal(regRes.status, 201);
    const tenant = regRes.body.data as { token: string; tenant: { id: string } };
    tenantId = tenant.tenant.id;

    // 3) Measure standard API response latency (< 150ms average target per Gate 3)
    const latenciesMs: number[] = [];
    for (let i = 0; i < 6; i++) {
      const t0 = process.hrtime.bigint();
      const custRes = await httpJson(baseUrl, '/api/collection/customers', {
        headers: { 'X-Request-Id': `ops-lat-${i}-${runSuffix}` },
      }, tenant.token);
      assert.equal(custRes.status, 200);
      latenciesMs.push(Number(process.hrtime.bigint() - t0) / 1_000_000);
    }
    const avgLatencyMs = latenciesMs.reduce((a, b) => a + b, 0) / latenciesMs.length;
    assert.ok(avgLatencyMs < 150, `Expected avg response time < 150ms, got ${avgLatencyMs.toFixed(2)}ms`);

    // 4) Secret redaction tests: SSE ticket URL, storage signed URL & Agent key header
    const secretTicket = `TICKET_SECRET_${runSuffix}`;
    const secretSig = `SIG_SECRET_${runSuffix}`;
    const secretStorageKey = `tenants/${tenantId}/secret_${runSuffix}.png`;
    const secretAgentKey = `shms_ag_SECRET_DO_NOT_LOG_${runSuffix}`;

    const sseAttempt = await fetch(`${baseUrl}/api/events?ticket=${secretTicket}`);
    assert.equal(sseAttempt.status, 401);

    const signedAttempt = await fetch(
      `${baseUrl}/api/storage/signed?key=${encodeURIComponent(secretStorageKey)}&exp=999999&sig=${secretSig}`
    );
    assert.ok(signedAttempt.status >= 400);

    const agentAttempt = await fetch(`${baseUrl}/api/agent/heartbeat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Agent-Key': secretAgentKey },
      body: JSON.stringify({}),
    });
    assert.equal(agentAttempt.status, 401);

    // Allow final stream chunks to flush cleanly
    await new Promise((r) => setTimeout(r, 40));

    // Parse Pino NDJSON records & prove required structure + zero leaked secrets
    const parsedLogs = capturedLines.map((line) => JSON.parse(line) as Record<string, unknown>);
    assert.ok(parsedLogs.length >= 8, `Expected >= 8 captured Pino JSON logs, got ${parsedLogs.length}`);

    const healthLog = parsedLogs.find((l) => l.request_id === reqIdCustom);
    assert.ok(healthLog && typeof healthLog.duration_ms === 'number' && healthLog.status_code === 200);

    const authCustomerLog = parsedLogs.find(
      (l) => l.request_id === `ops-lat-0-${runSuffix}`
    );
    assert.ok(authCustomerLog, 'Authenticated customer request must appear in Pino logs');
    assert.equal(authCustomerLog.tenant_id, tenantId);
    assert.ok(typeof authCustomerLog.duration_ms === 'number');

    const fullLogText = capturedLines.join('\n');
    for (const secret of [tenant.token, secretTicket, secretSig, secretStorageKey, secretAgentKey]) {
      assert.ok(!fullLogText.includes(secret), `Secret value leaked in Pino logs: ${secret.slice(0, 12)}...`);
    }
    assert.ok(fullLogText.includes('ticket=[REDACTED]'));
    assert.ok(fullLogText.includes('sig=[REDACTED]'));

    // 5) Backup & Restore Drill static & LF verification
    const backupSh = assertPureLfScript('deploy/vps/backup-db.sh');
    const restoreSh = assertPureLfScript('deploy/vps/restore-drill.sh');
    assert.match(backupSh, /trap cleanup EXIT/);
    assert.match(backupSh, /pg_dump -Fc/);
    assert.match(backupSh, /pg_restore --list/);
    assert.match(backupSh, /--cipher-algo AES256/);
    assert.match(backupSh, /--passphrase-fd 3/);
    assert.doesNotMatch(backupSh, /--passphrase\s+["'$]/, 'Must not pass GPG passphrase on CLI argv');
    assert.match(backupSh, /sha256sum/);
    assert.match(backupSh, /rclone copy/);
    assert.match(backupSh, /RETENTION_DAILY="\$\{BACKUP_RETENTION_DAILY:-7\}"/);
    assert.match(backupSh, /RETENTION_WEEKLY="\$\{BACKUP_RETENTION_WEEKLY:-4\}"/);
    const uploadIdx = backupSh.indexOf('rclone lsf');
    const pruneIdx = backupSh.indexOf('prune_remote_tier "${RCLONE_REMOTE}/daily"');
    assert.ok(uploadIdx > 0 && pruneIdx > uploadIdx, 'Retention pruning must run strictly AFTER remote upload verify');

    assert.match(restoreSh, /trap cleanup EXIT/);
    assert.match(restoreSh, /shams_restore_drill_/);
    assert.match(restoreSh, /DROP DATABASE IF EXISTS/);
    assert.match(restoreSh, /sha256sum -c/);
    assert.match(restoreSh, /--passphrase-fd 3/);
    assert.doesNotMatch(restoreSh, /--passphrase\s+["'$]/);
    assert.match(restoreSh, /pg_restore/);
    assert.match(restoreSh, /relforcerowsecurity = TRUE/);
    assert.match(restoreSh, /public\.tenants/);
    assert.match(restoreSh, /public\._migrations/);

    const gitignore = readRaw('.gitignore');
    const prodEnv = readRaw('.env.production.example');
    const deployReadme = readRaw('deploy/README.md');
    assert.match(gitignore, /^deploy\/backups\//m);
    for (const k of ['LOG_LEVEL=', 'BACKUP_GPG_PASSPHRASE=', 'BACKUP_GPG_RECIPIENT=', 'BACKUP_RCLONE_REMOTE=', 'BACKUP_RETENTION_DAILY=7', 'BACKUP_RETENTION_WEEKLY=4']) {
      assert.ok(prodEnv.includes(k), `.env.production.example missing ${k}`);
    }
    assert.ok(deployReadme.includes('backup-db.sh') && deployReadme.includes('restore-drill.sh'));

    let bashChecked = false;
    try {
      execFileSync('bash', ['-n', 'deploy/vps/backup-db.sh', 'deploy/vps/restore-drill.sh'], { stdio: 'pipe' });
      bashChecked = true;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code !== 'ENOENT') throw err;
    }

    console.log(
      `[ops:verify] PASS: Pino JSON redaction & ALS tenant_id verified, avgLatency=${avgLatencyMs.toFixed(2)}ms (<150ms), LF backup/restore scripts valid (bashSyntax=${bashChecked ? 'checked' : 'skipped-no-bash-on-host'}).`
    );
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    if (tenantId) {
      await ownerPool.query('DELETE FROM public.tenants WHERE id = $1', [tenantId]);
    }
    const leftovers = await ownerPool.query("SELECT COUNT(*) AS cnt FROM public.tenants WHERE name LIKE 'شركة السجلات %'");
    assert.equal(Number(leftovers.rows[0].cnt), 0);
    console.log(`LEFTOVER_TENANTS=${Number(leftovers.rows[0].cnt)}`);
    await ownerPool.end();
    await closePool();
    closeSseHub();
  }
}

export async function verifyOpsAndLoggingCLI(): Promise<void> {
  try {
    await verifyOpsAndLogging();
    process.exit(0);
  } catch (err) {
    console.error('[ops:verify] FAILED:', err);
    process.exit(1);
  }
}
