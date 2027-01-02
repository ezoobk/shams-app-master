import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { signAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';
import { registerTenantSchema } from './routes/onboardingSchemas';

const VALID_PNG_BYTES = new Uint8Array(
  Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64'
  )
);

interface HttpJsonResult {
  status: number;
  headers: Headers;
  body: Record<string, unknown>;
}

async function httpJson(
  baseUrl: string,
  path: string,
  init: RequestInit = {},
  token?: string
): Promise<HttpJsonResult> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body && !headers.has('Content-Type') && typeof init.body === 'string') {
    headers.set('Content-Type', 'application/json');
  }
  const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: res.status, headers: res.headers, body };
}

/**
 * Live verification suite for T2B.1 & T2B.1B:
 * - Reserved slug guard, duplicate slug 409, two-month trial, storage dehydration
 * - Global case-insensitive username uniqueness (409 within same tenant & across tenants)
 * - Auto-slug `{base}-{YYMMDD}-{HHMM}-{01|02}` in Africa/Tripoli + Arabic fallback `org`
 * - Password-only login (`username` + `password` without `tenantSlug`) + RLS isolation
 */
export async function verifyOnboarding(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL must be configured in .env');

  const ownerPool = createPool(migrationUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  const newSlug = `verify-co-${runSuffix}`;
  const adminUsername1 = `alnoor_adm_${runSuffix}`;
  const createdTenantIds: string[] = [];

  const app1 = createServerApp({ serveStatic: false });
  const app2 = createServerApp({ serveStatic: false });
  const server1 = await new Promise<ReturnType<typeof app1.listen>>((r) => {
    const s = app1.listen(0, '127.0.0.1', () => r(s));
  });
  const server2 = await new Promise<ReturnType<typeof app2.listen>>((r) => {
    const s = app2.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl1 = `http://127.0.0.1:${(server1.address() as AddressInfo).port}`;
    const baseUrl2 = `http://127.0.0.1:${(server2.address() as AddressInfo).port}`;

    // 1. Health capabilities & slug checks
    const health = await httpJson(baseUrl1, '/api/health');
    assert.equal(health.status, 200);
    const caps = health.body.capabilities as { nativePdf?: boolean; directZkSync?: boolean };
    assert.equal(caps?.nativePdf, false);
    assert.equal(caps?.directZkSync, false);

    for (const reserved of ['admin', 'api', 'login', 'register', 'billing', 'www']) {
      const res = await httpJson(baseUrl1, `/api/onboarding/check-slug?slug=${reserved}`);
      assert.equal(res.status, 400);
      assert.equal(res.body.reason, 'reserved');
    }
    assert.equal((await httpJson(baseUrl1, '/api/onboarding/check-slug?slug=AB')).status, 400);

    // A Libyan mobile number is required (the schema is checked directly to spare the request bucket)
    const noPhone = { companyName: 'شركة', adminDisplayName: 'مدير', adminUsername: 'nophone', adminPassword: 'StrongPassword123' };
    for (const phone of [undefined, '', 'abc12', '0812345678', '091234567', '09123456789']) {
      assert.equal(registerTenantSchema.safeParse({ ...noPhone, phone }).success, false, `phone ${phone}`);
    }
    assert.equal(registerTenantSchema.parse({ ...noPhone, phone: '091-234 5678' }).phone, '0912345678');

    // 2. Register validations (5 requests max bucket on app1)
    const shortPwRes = await httpJson(baseUrl1, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: 'شركة اختبار',
        slug: newSlug,
        adminDisplayName: 'مدير',
        adminUsername: `short_${runSuffix}`,
        adminPassword: 'short',
      }),
    });
    assert.equal(shortPwRes.status, 400);
    assert.ok(shortPwRes.headers.get('ratelimit-limit'));

    const reservedRegRes = await httpJson(baseUrl1, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: 'شركة محجوزة',
        slug: 'superadmin',
        adminDisplayName: 'مدير',
        adminUsername: `resv_${runSuffix}`,
        adminPassword: 'StrongPassword123',
      }),
    });
    assert.equal(reservedRegRes.status, 400);

    const registerRes = await httpJson(baseUrl1, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: 'شركة النور للصناعات المعدنية',
        companyNameEn: 'Al-Noor Steel Co.',
        slug: newSlug,
        adminDisplayName: 'محمد مدير النور',
        adminJobTitle: 'المدير العام',
        adminUsername: adminUsername1,
        adminPassword: 'NoorPassword#2026',
        invoicePrefix: 'NR',
        currency: 'د.ل',
        role: 'super_admin',
      }),
    });
    assert.equal(registerRes.status, 201);
    const regData = registerRes.body.data as {
      token: string;
      user: { id: string; role: string; tenantId: string };
      tenant: { id: string; slug: string; plan: string; status: string; maxUsers: number; trialEndsAt: string };
    };
    assert.equal(regData.user.role, 'admin');
    assert.equal(regData.tenant.status, 'trial');
    assert.equal(regData.tenant.plan, 'enterprise');
    assert.equal(regData.tenant.maxUsers, 1000);
    createdTenantIds.push(regData.tenant.id);

    // The phone reaches the platform's record of the company and the company's own settings
    const kept = await ownerPool.query<{ contact: string; phones: string }>(
      `SELECT t.settings->>'contactPhone' AS contact, s.value->>'phones' AS phones
       FROM public.tenants t JOIN public.store s ON s.tenant_id = t.id AND s.key = 'shams_appSettings' WHERE t.id = $1`,
      [regData.tenant.id]
    );
    assert.deepEqual(kept.rows[0], { contact: '0912345678', phones: '0912345678' });

    const diffDays = (new Date(regData.tenant.trialEndsAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000);
    assert.ok(diffDays > 58 && diffDays <= 62.2);

    // Reject duplicate slug (409) & global CI duplicate username across two companies (409)
    const dupSlugRes = await httpJson(baseUrl1, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: 'شركة مكررة',
        slug: newSlug,
        adminDisplayName: 'مستخدم مكرر',
        adminUsername: `other_${runSuffix}`,
        adminPassword: 'AnotherPassword#2026',
      }),
    });
    assert.equal(dupSlugRes.status, 409);

    const dupUserCrossTenant = await httpJson(baseUrl1, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: 'شركة أخرى',
        slug: `other-co-${runSuffix}`,
        adminDisplayName: 'مدير آخر',
        adminUsername: ` ${adminUsername1.toUpperCase()} `,
        adminPassword: 'AnotherPassword#2026',
      }),
    });
    assert.equal(dupUserCrossTenant.status, 409, 'Duplicate CI username across tenants must return 409');

    // Reject case-insensitive duplicate username within SAME tenant via users/upsert (409)
    const dupUserSameTenant = await httpJson(
      baseUrl1,
      '/api/collection/users/upsert',
      {
        method: 'POST',
        body: JSON.stringify([
          {
            id: 'u-dup-ci',
            username: ` ${adminUsername1.toUpperCase()} `,
            displayName: 'مكرر حالة أحرف',
            role: 'user',
            password: 'DupPassword#2026',
          },
        ]),
      },
      regData.token
    );
    assert.equal(dupUserSameTenant.status, 409, 'Case-insensitive duplicate username within tenant must return 409');

    // 3. Storage dehydration + onboarding settings PUT
    const logoUp = await httpJson(
      baseUrl1,
      '/api/storage/upload?category=logos',
      { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: VALID_PNG_BYTES },
      regData.token
    );
    assert.equal(logoUp.status, 200);
    const onboardingPut = await httpJson(
      baseUrl1,
      '/api/tenant/onboarding',
      {
        method: 'PUT',
        body: JSON.stringify({
          companyName: 'شركة النور الحديثة',
          address: 'طرابلس - ليبيا',
          logoBase64: (logoUp.body.data as { url: string }).url,
          invoicePrefix: 'AN',
          currency: 'د.ل',
        }),
      },
      regData.token
    );
    assert.equal(onboardingPut.status, 200);
    const dbBase64Count = await ownerPool.query<{ cnt: number }>(
      `SELECT COUNT(*)::int AS cnt FROM public.store WHERE tenant_id = $1 AND value::text LIKE '%data:image/%base64,%'`,
      [regData.tenant.id]
    );
    assert.equal(dbBase64Count.rows[0]?.cnt, 0);
    console.log('REMAINING_BASE64=0');

    // 4. Auto-slug `{base}-{YYMMDD}-{HHMM}-{01|02}` + Arabic fallback `org` + password-only login (app2)
    const autoBaseEn = `Auto${runSuffix} Metal`;
    const auto1 = await httpJson(baseUrl2, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: 'شركة التلقائي الأولى',
        companyNameEn: autoBaseEn,
        adminDisplayName: 'مدير تلقائي 1',
        adminUsername: `auto1_${runSuffix}`,
        adminPassword: 'AutoPassword#1',
      }),
    });
    assert.equal(auto1.status, 201);
    const auto1Data = auto1.body.data as { tenant: { id: string; slug: string } };
    createdTenantIds.push(auto1Data.tenant.id);
    const expectedSlugPattern = new RegExp(`^auto${runSuffix}-metal-\\d{6}-\\d{4}-01$`);
    assert.match(auto1Data.tenant.slug, expectedSlugPattern);

    const auto2 = await httpJson(baseUrl2, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: 'شركة التلقائي الثانية',
        companyNameEn: autoBaseEn,
        adminDisplayName: 'مدير تلقائي 2',
        adminUsername: `auto2_${runSuffix}`,
        adminPassword: 'AutoPassword#2',
      }),
    });
    assert.equal(auto2.status, 201);
    const auto2Data = auto2.body.data as { tenant: { id: string; slug: string } };
    createdTenantIds.push(auto2Data.tenant.id);
    const minuteBucket = auto1Data.tenant.slug.slice(0, -2);
    assert.equal(auto2Data.tenant.slug, `${minuteBucket}02`);

    const autoFallback = await httpJson(baseUrl2, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: 'مصنع عربي فقط',
        adminDisplayName: 'مدير عربي',
        adminUsername: `org_${runSuffix}`,
        adminPassword: 'AutoPassword#3',
      }),
    });
    assert.equal(autoFallback.status, 201);
    const autoOrgData = autoFallback.body.data as { tenant: { id: string; slug: string } };
    createdTenantIds.push(autoOrgData.tenant.id);
    assert.match(autoOrgData.tenant.slug, /^org-\d{6}-\d{4}-\d{2}$/);

    // Login ONLY with username + password (NO tenantSlug) including case-insensitive match
    const loginNoSlug1 = await httpJson(baseUrl2, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: ` AUTO1_${runSuffix.toUpperCase()} `, password: 'AutoPassword#1' }),
    });
    assert.equal(loginNoSlug1.status, 200);
    const loginData1 = loginNoSlug1.body.data as { tenantSlug?: string; user: { tenantId: string } };
    assert.equal(loginData1.user.tenantId, auto1Data.tenant.id);
    assert.equal(loginData1.tenantSlug, auto1Data.tenant.slug);

    // 5. Full multi-tenant isolation against `shams`
    const loginNoSlugMain = await httpJson(baseUrl2, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username: adminUsername1, password: 'NoorPassword#2026' }),
    });
    assert.equal(loginNoSlugMain.status, 200);
    const mainToken = String(loginNoSlugMain.body.token);
    await httpJson(
      baseUrl2,
      '/api/collection/customers/upsert',
      { method: 'POST', body: JSON.stringify([{ id: 'CUST-NOOR-1', name: 'عميل شركة النور' }]) },
      mainToken
    );
    const shamsTenant = await ownerPool.query<{ id: string }>(
      "SELECT id FROM public.tenants WHERE slug = 'shams' LIMIT 1"
    );
    if (shamsTenant.rows[0]?.id) {
      const shamsToken = signAuthToken({
        id: 'verify-shams-probe',
        username: `probe_${runSuffix}`,
        displayName: 'Verify Probe',
        role: 'admin',
        tenantId: shamsTenant.rows[0].id,
      });
      const shamsCust = await httpJson(baseUrl2, '/api/collection/customers', {}, shamsToken);
      assert.equal(
        (shamsCust.body.data as Array<{ id?: string }>).some((c) => c.id === 'CUST-NOOR-1'),
        false
      );
    }

    console.log('[Onboarding Verify] PASSED: global CI username 409, auto-slug 01/02 & org fallback, username-only login, two-month trial, and strict RLS isolation verified.');
  } finally {
    closeSseHub();
    await new Promise<void>((r) => server1.close(() => r()));
    await new Promise<void>((r) => server2.close(() => r()));
    if (createdTenantIds.length > 0) {
      await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]).catch(() => undefined);
    }
    const leftovers = await ownerPool.query<{ cnt: number }>(
      'SELECT COUNT(*)::int AS cnt FROM public.tenants WHERE id = ANY($1::uuid[])',
      [createdTenantIds]
    );
    console.log(`LEFTOVER_TENANTS=${leftovers.rows[0]?.cnt ?? 0}`);
    await ownerPool.end();
    await closePool();
  }
}

export async function verifyOnboardingCLI(): Promise<void> {
  try {
    await verifyOnboarding();
  } catch (err: unknown) {
    console.error('[Onboarding Verify] FAILED:', err);
    process.exitCode = 1;
  }
}
