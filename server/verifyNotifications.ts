import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { PassThrough } from 'node:stream';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { signAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';
import {
  normalizePhoneNumber,
  NotificationValidationError,
  sanitizeNotificationError,
} from './services/notifications/notificationCrypto';
import { assertSafeExternalUrl } from './services/notifications/ssrfGuard';
import { closeReportQueue, flushReportQueueForTest } from './services/queue/reportQueue';
import { httpJson } from './verifyBillingHelpers';

interface RegisterResult {
  token: string;
  tenant: { id: string; slug: string };
}

async function registerTenant(
  baseUrl: string,
  name: string,
  nameEn: string,
  username: string
): Promise<RegisterResult> {
  const res = await httpJson(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      phone: '0912345678',
      companyName: name,
      companyNameEn: nameEn,
      adminDisplayName: username,
      adminUsername: username,
      adminPassword: 'NotifPass#2026',
    }),
  });
  assert.equal(res.status, 201);
  return res.body.data as RegisterResult;
}

export async function verifyNotifications(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl && appUrl, 'MIGRATION_DATABASE_URL & DATABASE_URL required');

  const ownerPool = createPool(migrationUrl);
  const appPool = createPool(appUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  const createdTenantIds: string[] = [];

  const logChunks: string[] = [];
  const logStream = new PassThrough();
  logStream.on('data', (chunk: Buffer) => logChunks.push(chunk.toString('utf8')));

  const prevRedisUrl = process.env.REDIS_URL;
  delete process.env.REDIS_URL;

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
    const tenantA = await registerTenant(baseUrl, `إشعار أ ${runSuffix}`, `NotifA ${runSuffix}`, `na_${runSuffix}`);
    const tenantB = await registerTenant(baseUrl, `إشعار ب ${runSuffix}`, `NotifB ${runSuffix}`, `nb_${runSuffix}`);
    const tenantC = await registerTenant(baseUrl, `إشعار ج ${runSuffix}`, `NotifC ${runSuffix}`, `nc_${runSuffix}`);
    createdTenantIds.push(tenantA.tenant.id, tenantB.tenant.id, tenantC.tenant.id);

    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'starter', status = 'active' WHERE tenant_id = $1", [tenantA.tenant.id]);
    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'pro', status = 'active' WHERE tenant_id = ANY($1::uuid[])", [[tenantB.tenant.id, tenantC.tenant.id]]);

    // (a) AES-256-GCM credential encryption, masked response, secret retention, and zero leak in Pino
    const secretToken = `NotifSecretToken9876_${runSuffix}`;
    const saveRes = await httpJson(baseUrl, '/api/notifications/settings', {
      method: 'PUT',
      body: JSON.stringify({
        isEnabled: true,
        defaultChannel: 'whatsapp',
        providerType: 'mock',
        defaultAdminPhone: '0911234567',
        apiToken: secretToken,
      }),
    }, tenantB.token);
    assert.equal(saveRes.status, 200);
    const savedSettings = saveRes.body.data as {
      hasCredentials: boolean;
      maskedToken: string | null;
      defaultAdminPhone: string | null;
      encrypted_api_token?: unknown;
      apiToken?: unknown;
    };
    assert.equal(savedSettings.hasCredentials, true);
    assert.equal(savedSettings.maskedToken, `***${secretToken.slice(-4)}`);
    assert.equal(savedSettings.defaultAdminPhone, '+218911234567');
    assert.equal(savedSettings.encrypted_api_token, undefined);
    assert.equal(savedSettings.apiToken, undefined);
    assert.ok(!JSON.stringify(saveRes.body).includes(secretToken));

    const dbRow = await ownerPool.query<{ encrypted_api_token: string; token_last4: string }>(
      'SELECT encrypted_api_token, token_last4 FROM public.notification_settings WHERE tenant_id = $1',
      [tenantB.tenant.id]
    );
    const cipherText = dbRow.rows[0]?.encrypted_api_token ?? '';
    assert.ok(cipherText.startsWith('v1:'));
    assert.ok(!cipherText.includes(secretToken));

    // Updating settings with empty apiToken preserves the encrypted secret
    const retainRes = await httpJson(baseUrl, '/api/notifications/settings', {
      method: 'PUT',
      body: JSON.stringify({
        isEnabled: true,
        defaultChannel: 'whatsapp',
        providerType: 'mock',
        defaultAdminPhone: '0911234567',
        apiToken: '',
      }),
    }, tenantB.token);
    assert.equal(retainRes.status, 200);
    assert.equal((retainRes.body.data as { hasCredentials: boolean }).hasCredentials, true);
    const dbRowAfter = await ownerPool.query<{ encrypted_api_token: string }>(
      'SELECT encrypted_api_token FROM public.notification_settings WHERE tenant_id = $1',
      [tenantB.tenant.id]
    );
    assert.equal(dbRowAfter.rows[0]?.encrypted_api_token, cipherText);
    assert.ok(!sanitizeNotificationError(new Error(`Bearer ${secretToken} failed`), [secretToken]).includes(secretToken));

    // (b) Phone normalization, template interpolation, invoice insert trigger + dedup_key on edit
    assert.equal(normalizePhoneNumber('0911234567'), '+218911234567');
    assert.equal(normalizePhoneNumber('00218945556677'), '+218945556677');
    assert.equal(normalizePhoneNumber('+2180951112233'), '+218951112233');
    assert.throws(() => normalizePhoneNumber('invalid-abc'), (e) => e instanceof NotificationValidationError);

    const tplUpdate = await httpJson(baseUrl, '/api/notifications/templates', {
      method: 'PUT',
      body: JSON.stringify({
        templates: [{
          eventType: 'invoice_created',
          channel: 'whatsapp',
          isActive: true,
          bodyTemplate: 'عميل {{customer_name}} فاتورة {{invoice_number}} بمبلغ {{amount}}',
        }],
      }),
    }, tenantB.token);
    assert.equal(tplUpdate.status, 200);

    const custId = `CUST-${runSuffix}`;
    const invId = `INV-${runSuffix}`;
    await httpJson(baseUrl, '/api/collection/customers/upsert', {
      method: 'POST',
      body: JSON.stringify([{ id: custId, name: 'عميل الإشعارات', phone: '0927778899' }]),
    }, tenantB.token);

    const invInsert = await httpJson(baseUrl, '/api/collection/invoices/upsert', {
      method: 'POST',
      body: JSON.stringify([{
        id: invId,
        date: '2026-11-27',
        customerId: custId,
        customerName: 'عميل الإشعارات',
        type: 'final',
        total: 450,
        discount: 0,
        netTotal: 450,
      }]),
    }, tenantB.token);
    assert.equal(invInsert.status, 200);
    await new Promise((r) => setTimeout(r, 80));
    await flushReportQueueForTest();

    // Edit same invoice -> must NOT send a duplicate invoice_created notification
    const invEdit = await httpJson(baseUrl, '/api/collection/invoices/upsert', {
      method: 'POST',
      body: JSON.stringify([{
        id: invId,
        date: '2026-11-27',
        customerId: custId,
        customerName: 'عميل الإشعارات',
        type: 'final',
        total: 500,
        discount: 0,
        netTotal: 500,
      }]),
    }, tenantB.token);
    assert.equal(invEdit.status, 200);
    await new Promise((r) => setTimeout(r, 80));
    await flushReportQueueForTest();

    const logsBRes = await httpJson(baseUrl, '/api/notifications/logs', {}, tenantB.token);
    assert.equal(logsBRes.status, 200);
    const logsB = logsBRes.body.data as Array<{
      eventType: string;
      status: string;
      recipientPhone: string;
      renderedMessage: string;
      dedupKey: string | null;
      providerMessageId: string | null;
    }>;
    const invLogs = logsB.filter((l) => l.dedupKey === `invoice_created:${invId}`);
    assert.equal(invLogs.length, 1, 'Edited invoice must never trigger duplicate notification');
    assert.equal(invLogs[0].status, 'sent');
    assert.equal(invLogs[0].recipientPhone, '+218927778899');
    assert.ok(invLogs[0].renderedMessage.includes(invId) && invLogs[0].renderedMessage.includes('450.000'));
    assert.ok(invLogs[0].providerMessageId?.startsWith('mock-'));

    // (c) Strict SSRF rejection (`400`) on custom gateway URLs + DNS check
    for (const badUrl of [
      'http://sms.example.com/send',
      'https://127.0.0.1/send',
      'https://169.254.169.254/latest/meta-data/',
      'https://10.0.0.1/internal',
    ]) {
      const badRes = await httpJson(baseUrl, '/api/notifications/settings', {
        method: 'PUT',
        body: JSON.stringify({
          isEnabled: true,
          defaultChannel: 'sms',
          providerType: 'sms_http',
          smsGatewayUrl: badUrl,
          defaultAdminPhone: '0911234567',
        }),
      }, tenantB.token);
      assert.equal(badRes.status, 400, `SSRF URL must be blocked with 400: ${badUrl}`);
    }
    await assert.rejects(
      () => assertSafeExternalUrl('https://evil.example/send', { lookupAll: async () => [{ address: '192.168.1.50', family: 4 }] }),
      (e) => e instanceof NotificationValidationError && e.code === 'SSRF_BLOCKED_IP'
    );

    // (d) RBAC (`403`), starter plan guard (`403 FEATURE_NOT_IN_PLAN`), and test limiter (`429`)
    const starterRes = await httpJson(baseUrl, '/api/notifications/settings', {}, tenantA.token);
    assert.equal(starterRes.status, 403);
    assert.equal(starterRes.body.code, 'FEATURE_NOT_IN_PLAN');

    const regularUserToken = signAuthToken({
      id: `user-${runSuffix}`,
      username: `staff_${runSuffix}`,
      displayName: 'موظف',
      role: 'user',
      tenantId: tenantB.tenant.id,
    });
    assert.equal((await httpJson(baseUrl, '/api/notifications/settings', {}, regularUserToken)).status, 403);

    for (let i = 0; i < 5; i += 1) {
      const tRes = await httpJson(baseUrl, '/api/notifications/test', {
        method: 'POST',
        body: JSON.stringify({ recipientPhone: '0911234567', channel: 'sms', message: `Ping ${i}` }),
      }, tenantB.token);
      assert.equal(tRes.status, 202);
    }
    await flushReportQueueForTest();

    const rateLimitedRes = await httpJson(baseUrl, '/api/notifications/test', {
      method: 'POST',
      body: JSON.stringify({ recipientPhone: '0911234567', channel: 'sms', message: 'Overflow' }),
    }, tenantB.token);
    assert.equal(rateLimitedRes.status, 429);
    assert.equal(rateLimitedRes.body.code, 'NOTIFICATION_TEST_RATE_LIMITED');

    // (e) Cross-tenant RLS isolation across notification_settings / templates / logs
    const settingsC = (await httpJson(baseUrl, '/api/notifications/settings', {}, tenantC.token)).body.data as {
      hasCredentials: boolean;
      defaultAdminPhone: string | null;
    };
    assert.equal(settingsC.hasCredentials, false);
    assert.equal(settingsC.defaultAdminPhone, null);
    const logsC = (await httpJson(baseUrl, '/api/notifications/logs', {}, tenantC.token)).body.data as unknown[];
    assert.equal(logsC.length, 0);

    const directNoTenant = await appPool.query('SELECT id FROM public.notification_logs');
    assert.equal(directNoTenant.rowCount, 0);

    assert.ok(!logChunks.join('').includes(secretToken), 'Secret token must never appear in Pino logs');

    console.log(
      `[Notifications Verify] PASSED: AES-256-GCM encryption + masking, Libyan phone normalization, invoice dedup_key, SSRF 400 blocks, starter/user 403 guards, 429 test limiter, and cross-tenant isolation verified.`
    );
  } finally {
    await closeReportQueue().catch(() => undefined);
    if (prevRedisUrl !== undefined) {
      process.env.REDIS_URL = prevRedisUrl;
    } else {
      delete process.env.REDIS_URL;
    }
    await new Promise<void>((r) => server.close(() => r()));
    if (createdTenantIds.length > 0) {
      await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    }
    const leftover = await ownerPool.query<{ cnt: number }>(
      "SELECT COUNT(*)::int AS cnt FROM public.tenants WHERE slug LIKE 'notifa-%' OR slug LIKE 'notifb-%' OR slug LIKE 'notifc-%'"
    );
    console.log(`LEFTOVER_TENANTS=${leftover.rows[0]?.cnt ?? -1}`);
    assert.equal(leftover.rows[0]?.cnt ?? -1, 0);
    await ownerPool.end();
    await appPool.end();
    closeSseHub();
    await closePool();
  }
}

export async function verifyNotificationsCLI(): Promise<void> {
  try {
    await verifyNotifications();
    process.exit(0);
  } catch (err) {
    console.error('[Notifications Verify] FAILED:', err);
    process.exit(1);
  }
}
