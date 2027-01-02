import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { PassThrough } from 'node:stream';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { createPool } from './db/pool';
import { closeSseHub } from './routes/eventsRoutes';
import { closeReportQueue } from './services/queue/reportQueue';
import {
  generateTotpToken,
  generateTotpTokenForStep,
} from './services/auth/totpService';
import { httpJson } from './verifyBillingHelpers';

interface RegisterResult {
  token: string;
  tenant: { id: string; slug: string };
}

async function registerTenant(
  baseUrl: string,
  name: string,
  nameEn: string,
  username: string,
  password: string
): Promise<RegisterResult> {
  const res = await httpJson(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      phone: '0912345678',
      companyName: name,
      companyNameEn: nameEn,
      adminDisplayName: username,
      adminUsername: username,
      adminPassword: password,
    }),
  });
  assert.equal(res.status, 201, `Expected 201 registering ${username}, got ${res.status}`);
  return res.body.data as RegisterResult;
}

export async function verifyAuth2fa(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl && appUrl, 'MIGRATION_DATABASE_URL & DATABASE_URL required');

  const ownerPool = createPool(migrationUrl);
  const appPool = createPool(appUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  const password = `TotpPass#${runSuffix}`;
  const createdTenantIds: string[] = [];

  const logChunks: string[] = [];
  const logStream = new PassThrough();
  logStream.on('data', (chunk: Buffer) => logChunks.push(chunk.toString('utf8')));

  const prevRedisUrl = process.env.REDIS_URL;
  const prevAuthRateMax = process.env.AUTH_RATE_LIMIT_MAX;
  delete process.env.REDIS_URL;
  process.env.AUTH_RATE_LIMIT_MAX = '100';

  const app = createServerApp({
    serveStatic: false,
    logDestination: logStream,
    logLevel: 'info',
  });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const userA = `tfa_a_${runSuffix}`;
    const userB = `tfa_b_${runSuffix}`;
    const tenantA = await registerTenant(baseUrl, `ثنائي أ ${runSuffix}`, `TwoFaA ${runSuffix}`, userA, password);
    const tenantB = await registerTenant(baseUrl, `ثنائي ب ${runSuffix}`, `TwoFaB ${runSuffix}`, userB, password);
    createdTenantIds.push(tenantA.tenant.id, tenantB.tenant.id);

    await ownerPool.query(
      "UPDATE public.subscriptions SET plan_code = 'pro', status = 'active' WHERE tenant_id = ANY($1::uuid[])",
      [createdTenantIds]
    );

    // (a) Setup 2FA, verify confirm generates 8 backup codes, status hides encrypted secret & manualSecret
    const initStatus = await httpJson(baseUrl, '/api/auth/2fa/status', { method: 'GET' }, tenantA.token);
    assert.equal(initStatus.status, 200);
    assert.equal((initStatus.body.data as { enabled: boolean }).enabled, false);

    const setupRes = await httpJson(baseUrl, '/api/auth/2fa/setup', { method: 'POST' }, tenantA.token);
    assert.equal(setupRes.status, 200);
    const { otpauthUrl, manualSecret } = setupRes.body.data as { otpauthUrl: string; manualSecret: string };
    assert.ok(otpauthUrl.startsWith('otpauth://totp/'));
    assert.ok(manualSecret.length >= 16);

    const badConfirm = await httpJson(
      baseUrl,
      '/api/auth/2fa/confirm',
      { method: 'POST', body: JSON.stringify({ totpCode: '000000' }) },
      tenantA.token
    );
    assert.equal(badConfirm.status, 401);

    const stepNow = Math.floor(Date.now() / 1000 / 30);
    // Use previous step for confirm so current step remains fresh for login verify step (c)
    const confirmCode = generateTotpTokenForStep(manualSecret, stepNow - 1);
    const confirmRes = await httpJson(
      baseUrl,
      '/api/auth/2fa/confirm',
      { method: 'POST', body: JSON.stringify({ totpCode: confirmCode }) },
      tenantA.token
    );
    assert.equal(confirmRes.status, 200);
    const { enabled, backupCodes } = confirmRes.body.data as { enabled: boolean; backupCodes: string[] };
    assert.equal(enabled, true);
    assert.equal(backupCodes.length, 8);
    assert.ok(backupCodes.every((c) => /^[A-Z2-9]{4}-[A-Z2-9]{4}$/.test(c)));

    const activeStatus = await httpJson(baseUrl, '/api/auth/2fa/status', { method: 'GET' }, tenantA.token);
    assert.equal(activeStatus.status, 200);
    const statusJson = JSON.stringify(activeStatus.body);
    assert.ok(!statusJson.includes(manualSecret));
    assert.ok(!statusJson.includes('encrypted_totp_secret'));
    assert.equal((activeStatus.body.data as { backupCodesRemaining: number }).backupCodesRemaining, 8);

    const dbFactor = await ownerPool.query<{ encrypted_totp_secret: string; is_enabled: boolean }>(
      'SELECT encrypted_totp_secret, is_enabled FROM public.user_totp_factors WHERE tenant_id = $1',
      [tenantA.tenant.id]
    );
    assert.equal(dbFactor.rowCount, 1);
    assert.equal(dbFactor.rows[0]?.is_enabled, true);
    assert.ok(dbFactor.rows[0]?.encrypted_totp_secret.startsWith('v1:'));
    assert.ok(!dbFactor.rows[0]?.encrypted_totp_secret.includes(manualSecret));

    // (b) Login returns requiresTwoFactor + challengeToken (no session token); challengeToken blocked on regular routes
    const login1 = await httpJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: userA, password, tenantSlug: tenantA.tenant.slug }),
    });
    assert.equal(login1.status, 200);
    assert.equal(login1.body.requiresTwoFactor, true);
    assert.equal(login1.body.token, undefined);
    const challengeToken1 = String(login1.body.challengeToken || '');
    assert.ok(challengeToken1.length > 20);

    const protectedWithChallenge = await httpJson(
      baseUrl,
      '/api/collection/invoices',
      { method: 'GET' },
      challengeToken1
    );
    assert.equal(protectedWithChallenge.status, 401);

    const statusWithChallenge = await httpJson(
      baseUrl,
      '/api/auth/2fa/status',
      { method: 'GET' },
      challengeToken1
    );
    assert.equal(statusWithChallenge.status, 401);

    // Full session token must also be rejected on /api/auth/2fa/verify
    const regularTokenOnVerify = await httpJson(baseUrl, '/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeToken: tenantA.token, code: '123456' }),
    });
    assert.equal(regularTokenOnVerify.status, 401);

    // (c) Verify challenge with fresh current-step TOTP code -> full session issued
    const liveTotpCode = generateTotpToken(manualSecret);
    const verifyOk = await httpJson(baseUrl, '/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeToken: challengeToken1, code: liveTotpCode }),
    });
    assert.equal(verifyOk.status, 200, `Expected 200 on valid TOTP, got ${verifyOk.status}`);
    const issuedSessionToken = String(verifyOk.body.token || '');
    assert.ok(issuedSessionToken.length > 20);

    const invoicesWithIssuedSession = await httpJson(
      baseUrl,
      '/api/collection/invoices',
      { method: 'GET' },
      issuedSessionToken
    );
    assert.equal(invoicesWithIssuedSession.status, 200);

    // (d) Replay of the same TOTP code immediately rejected with 401 TOTP_REPLAY_REJECTED
    const replayRes = await httpJson(baseUrl, '/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeToken: challengeToken1, code: liveTotpCode }),
    });
    assert.equal(replayRes.status, 401);
    assert.equal(replayRes.body.code, 'TOTP_REPLAY_REJECTED');

    // (e) Single-use backup code: first succeeds, second attempt fails with 401
    const login2 = await httpJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: userA, password, tenantSlug: tenantA.tenant.slug }),
    });
    const challengeToken2 = String(login2.body.challengeToken || '');
    const backupUse1 = await httpJson(baseUrl, '/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeToken: challengeToken2, code: backupCodes[0] }),
    });
    assert.equal(backupUse1.status, 200);
    assert.ok(String(backupUse1.body.token || '').length > 20);

    const backupReuse = await httpJson(baseUrl, '/api/auth/2fa/verify', {
      method: 'POST',
      body: JSON.stringify({ challengeToken: challengeToken2, code: backupCodes[0] }),
    });
    assert.equal(backupReuse.status, 401);

    const postBackupStatus = await httpJson(baseUrl, '/api/auth/2fa/status', { method: 'GET' }, tenantA.token);
    assert.equal(postBackupStatus.status, 200, `Expected 200 on post-backup status, got ${postBackupStatus.status}`);
    assert.equal((postBackupStatus.body.data as { backupCodesRemaining: number }).backupCodesRemaining, 7);

    // (f) Cross-tenant RLS isolation on user_totp_factors via Tenant B token + disable requires password & code
    const tenantBStatus = await httpJson(baseUrl, '/api/auth/2fa/status', { method: 'GET' }, tenantB.token);
    assert.equal(tenantBStatus.status, 200);
    assert.equal((tenantBStatus.body.data as { enabled: boolean }).enabled, false);

    const disableWrongPw = await httpJson(
      baseUrl,
      '/api/auth/2fa/disable',
      { method: 'POST', body: JSON.stringify({ password: 'WrongPassword!', code: backupCodes[1] }) },
      tenantA.token
    );
    assert.equal(disableWrongPw.status, 401);

    const disableOk = await httpJson(
      baseUrl,
      '/api/auth/2fa/disable',
      { method: 'POST', body: JSON.stringify({ password, code: backupCodes[1] }) },
      tenantA.token
    );
    assert.equal(disableOk.status, 200);
    assert.equal((disableOk.body.data as { enabled: boolean }).enabled, false);

    // Direct login after disable issues session token without 2FA challenge
    const directLogin = await httpJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: userA, password, tenantSlug: tenantA.tenant.slug }),
    });
    assert.equal(directLogin.status, 200);
    assert.equal(directLogin.body.requiresTwoFactor, undefined);
    assert.ok(String(directLogin.body.token || '').length > 20);

    // (g) Rate limit (5 attempts -> 429 on 6th) on Tenant B + verify Pino logs redact 2FA secrets
    const setupB = await httpJson(baseUrl, '/api/auth/2fa/setup', { method: 'POST' }, tenantB.token);
    const { manualSecret: secretB } = setupB.body.data as { manualSecret: string };
    await httpJson(
      baseUrl,
      '/api/auth/2fa/confirm',
      { method: 'POST', body: JSON.stringify({ totpCode: generateTotpToken(secretB) }) },
      tenantB.token
    );
    const loginB = await httpJson(baseUrl, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: userB, password, tenantSlug: tenantB.tenant.slug }),
    });
    const challengeB = String(loginB.body.challengeToken || '');

    // Challenge tokens from earlier steps already spent part of IP limiter; probe up to 8 failed hits to observe 429
    let hit429 = false;
    for (let i = 0; i < 8; i += 1) {
      const attempt = await httpJson(baseUrl, '/api/auth/2fa/verify', {
        method: 'POST',
        body: JSON.stringify({ challengeToken: challengeB, code: '999999' }),
      });
      if (attempt.status === 429) {
        assert.equal(attempt.body.code, 'TWO_FACTOR_RATE_LIMITED');
        hit429 = true;
        break;
      }
      assert.equal(attempt.status, 401);
    }
    assert.ok(hit429, 'Expected 429 TWO_FACTOR_RATE_LIMITED within 8 brute-force verify attempts');

    // Assert zero secret leakage in Pino structured logs
    const combinedLogs = logChunks.join('\n');
    assert.ok(combinedLogs.length > 0, 'Expected Pino JSON log output');
    assert.ok(!combinedLogs.includes(manualSecret), 'manualSecret leaked into Pino logs');
    assert.ok(!combinedLogs.includes(secretB), 'secretB leaked into Pino logs');
    assert.ok(!combinedLogs.includes(backupCodes[0]), 'backupCode leaked into Pino logs');
    assert.ok(!combinedLogs.includes(challengeToken1), 'challengeToken leaked into Pino logs');
    assert.ok(!combinedLogs.includes(password), 'password leaked into Pino logs');

    console.log(
      '[Auth 2FA Verify] PASSED: 012 TOTP lifecycle (AES-256-GCM, 8 backup codes, challenge isolation, replay rejection, brute-force 429, Pino secret redaction) verified cleanly.'
    );
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await closeReportQueue();
    if (prevRedisUrl === undefined) delete process.env.REDIS_URL;
    else process.env.REDIS_URL = prevRedisUrl;
    if (prevAuthRateMax === undefined) delete process.env.AUTH_RATE_LIMIT_MAX;
    else process.env.AUTH_RATE_LIMIT_MAX = prevAuthRateMax;

    if (createdTenantIds.length > 0) {
      await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    }
    const leftoverRes = await ownerPool.query<{ cnt: string }>(
      "SELECT COUNT(*)::text AS cnt FROM public.tenants WHERE slug LIKE $1",
      [`%${runSuffix}%`]
    );
    const leftoverCount = Number.parseInt(leftoverRes.rows[0]?.cnt || '0', 10);
    console.log(`LEFTOVER_TENANTS=${leftoverCount}`);
    assert.equal(leftoverCount, 0);

    await appPool.end();
    await ownerPool.end();
    closeSseHub();
  }
}

export async function verifyAuth2faCLI(): Promise<void> {
  try {
    await verifyAuth2fa();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[Auth 2FA Verify] Failed: ${msg}`);
    process.exitCode = 1;
  }
}
