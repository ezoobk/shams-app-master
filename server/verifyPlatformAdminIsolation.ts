import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { signAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';

interface HttpJsonResult {
  status: number;
  body: Record<string, unknown>;
}

async function httpJson(baseUrl: string, reqPath: string, token: string, init: RequestInit = {}): Promise<HttpJsonResult> {
  const headers = new Headers(init.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (init.body) headers.set('Content-Type', 'application/json');
  const res = await fetch(`${baseUrl}${reqPath}`, { ...init, headers });
  return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
}

const send = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

/**
 * Live verification that a platform admin on ordinary company pages is held to their own company.
 * Voucher numbers restart per company, so two companies hold the same RCV number: reading, listing or
 * deleting one must never reach the other.
 *
 * If isolation is broken, writes made here could reach other companies in the same database. So the voucher
 * number and customer id are unique to this run, and nothing is deleted unless the reads passed.
 */
export async function verifyPlatformAdminIsolation(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL must be configured');
  const ownerPool = createPool(migrationUrl);
  const run = crypto.randomUUID().slice(0, 8);
  const createdTenantIds: string[] = [];
  const problems: string[] = [];
  const check = (ok: boolean, label: string): void => {
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
    if (!ok) problems.push(label);
  };

  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const register = async (label: string) => {
      const res = await httpJson(baseUrl, '/api/auth/register', '', send('POST', {
        phone: '0912345678',
        companyName: `شركة ${label}`,
        companyNameEn: `IsoCo ${label} ${run}`,
        adminDisplayName: 'المدير',
        adminUsername: `iso${label}_${run}`,
        adminPassword: 'IsolationPass#2026',
      }));
      assert.equal(res.status, 201, JSON.stringify(res.body));
      const data = res.body.data as { token: string; tenant: { id: string } };
      createdTenantIds.push(data.tenant.id);
      return { token: data.token, id: data.tenant.id };
    };
    // `home` is the platform admin's own company, `other` belongs to a customer.
    const other = await register('b');
    const home = await register('a');

    // Both companies start at the same high voucher number, which no other company holds.
    const start = 100_000_000 + crypto.randomInt(800_000_000);
    await ownerPool.query(
      `INSERT INTO public.tenant_counters (tenant_id, counter_key, current_value)
       SELECT unnest($1::uuid[]), 'payment_receipt', $2
       ON CONFLICT (tenant_id, counter_key) DO UPDATE SET current_value = EXCLUDED.current_value`,
      [createdTenantIds, start]
    );
    const taken = await ownerPool.query('SELECT 1 FROM public.payments WHERE id LIKE $1 LIMIT 1', [`%${start + 1}`]);
    assert.equal(taken.rowCount, 0, 'the voucher number must be free in every company');
    const customerId = `C-${run}`;

    const adminId = `sa-iso-${run}`;
    await ownerPool.query(
      `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, data, is_active, is_owner)
       VALUES ($1, $2, $3, 'مشرف تحقق', 'x', 'super_admin', '{}'::jsonb, '{}'::jsonb, TRUE, FALSE)`,
      [home.id, adminId, `sa_iso_${run}`]
    );
    const claims = { id: adminId, username: `sa_iso_${run}`, displayName: 'مشرف تحقق', role: 'super_admin' as const };
    const admin = signAuthToken({ ...claims, tenantId: home.id });
    const adminNoCompany = signAuthToken({ ...claims, tenantId: null });

    const seedCompany = async (token: string, name: string, invoiceId: string) => {
      const customer = await httpJson(baseUrl, '/api/collection/customers/upsert', token, send('POST', [{ id: customerId, name }]));
      assert.equal(customer.status, 200, JSON.stringify(customer.body));
      const invoice = await httpJson(baseUrl, '/api/collection/invoices/upsert', token, send('POST', [{
        id: invoiceId, date: '2026-01-05', customerId, customerName: name, type: 'نهائية',
        items: [{ desc: 'بند', qty: 1, unitPrice: 100, total: 100 }], total: 100, netTotal: 100,
      }]));
      assert.equal(invoice.status, 200, JSON.stringify(invoice.body));
    };
    const pay = async (token: string, invoiceId: string, amount: number) => {
      const res = await httpJson(baseUrl, '/api/payments', token, send('POST', { partyType: 'customer', partyId: customerId, invoiceId, amount }));
      assert.equal(res.status, 201, JSON.stringify(res.body));
      return (res.body.data as { id: string }).id;
    };
    const otherInvoice = `INV-OTHER-${run}`;
    const homeInvoice = `INV-HOME-${run}`;
    await seedCompany(other.token, 'زبون الشركة الأخرى', otherInvoice);
    await seedCompany(home.token, 'زبون شركة المسؤول', homeInvoice);

    const otherReceipt = await pay(other.token, otherInvoice, 40);
    const homeReceipt = await pay(admin, homeInvoice, 30);
    assert.equal(homeReceipt, otherReceipt, 'both companies hold the same voucher number');

    // 1. Reading: the receipt that was just created, the ledger, statements and balances
    const receiptText = async (token: string) => JSON.stringify((await httpJson(baseUrl, `/api/payments/${homeReceipt}/receipt`, token)).body);
    const shown = await receiptText(admin);
    check(shown.includes(homeInvoice) && !shown.includes(otherInvoice) && !shown.includes('زبون الشركة الأخرى'), 'admin receipt shows the own company invoice and customer');
    const otherShown = await receiptText(other.token);
    check(otherShown.includes(otherInvoice) && !otherShown.includes(homeInvoice), 'ordinary user receipt shows the own company only');

    const count = async (path: string, token: string) => {
      const res = await httpJson(baseUrl, path, token);
      return Array.isArray(res.body.data) ? res.body.data.length : -res.status;
    };
    check((await count('/api/payments', admin)) === 1, 'admin ledger lists the own company vouchers only');
    check((await count('/api/payments', other.token)) === 1, 'ordinary user ledger lists the own company vouchers only');
    const statement = await httpJson(baseUrl, `/api/statements/customer/${customerId}`, admin);
    check(statement.status === 200 && !JSON.stringify(statement.body).includes(otherInvoice), 'admin customer statement has the own company documents only');
    const balances = await httpJson(baseUrl, '/api/balances/customer', admin);
    const adminBalance = JSON.stringify(balances.body.data);
    const homeBalance = JSON.stringify((await httpJson(baseUrl, '/api/balances/customer', home.token)).body.data);
    check(balances.status === 200 && adminBalance === homeBalance, 'admin balances equal what the own company manager sees');

    // 2. Other ordinary pages behind the same middleware
    const users = (await httpJson(baseUrl, '/api/collection/users', admin)).body.data as Array<{ username: string }>;
    check(users.length === 1 && users[0].username === `isoa_${run}`, 'admin users page lists the own company users only');
    assert.equal((await httpJson(baseUrl, '/api/general-accounts', other.token, send('POST', { name: 'حساب الشركة الأخرى' }))).status, 201);
    check((await count('/api/general-accounts', admin)) === 0, 'admin general accounts list the own company only');
    const otherOrder = await httpJson(baseUrl, '/api/open-work-orders', other.token, send('POST', { title: 'أمر الشركة الأخرى', customerId }));
    assert.equal(otherOrder.status, 201, JSON.stringify(otherOrder.body));
    check((await count('/api/open-work-orders', admin)) === 0, 'admin open work orders list the own company only');

    // 3. Without a company the ordinary pages show nothing
    check((await count('/api/payments', adminNoCompany)) <= 0, 'admin without a company sees no vouchers');
    check((await httpJson(baseUrl, `/api/payments/${homeReceipt}/receipt`, adminNoCompany)).status >= 400, 'admin without a company cannot open a receipt by number');

    // 4. Deleting, only once the reads above proved isolation
    if (problems.length === 0) {
      assert.equal((await httpJson(baseUrl, `/api/payments/${homeReceipt}`, admin, { method: 'DELETE' })).status, 200);
      const left = await ownerPool.query<{ tenant_id: string }>('SELECT tenant_id FROM public.payments WHERE id = $1', [homeReceipt]);
      check(left.rows.length === 1 && left.rows[0].tenant_id === other.id, 'deleting a voucher leaves the same number in the other company');
    } else {
      console.log('skip deleting: isolation is broken');
    }

    // 5. What the platform admin still needs
    const me = await httpJson(baseUrl, '/api/auth/me', admin);
    check(me.status === 200 && (me.body.user as { id?: string })?.id === adminId, 'admin reads the own profile');
    check((await httpJson(baseUrl, '/api/auth/me/nav-preferences', admin, send('PUT', {}))).status === 200, 'admin saves the own menu preferences');
    // First-use guide: each account keeps its own, and an older device cannot make it repeat
    const guidePut = async (token: string, body: unknown) => (await httpJson(baseUrl, '/api/auth/me/guide-state', token, send('PUT', body))).body.data;
    const guideGet = async (token: string) => (await httpJson(baseUrl, '/api/auth/me/guide-state', token)).body.data;
    await guidePut(admin, { seen: ['welcome'], autoPages: true });
    assert.deepEqual(await guidePut(admin, { seen: ['pos', 'bad key'], autoPages: false }), { seen: ['welcome', 'pos'], autoPages: false });
    assert.deepEqual(await guideGet(admin), { seen: ['welcome', 'pos'], autoPages: false });
    assert.deepEqual(await guideGet(other.token), { seen: [], autoPages: false }, 'guide state stays with its own account');
    check((await httpJson(baseUrl, '/api/auth/me/guide-state', '')).status === 401, 'guide state needs a signed-in user');
    const signature = await httpJson(baseUrl, '/api/tenant/onboarding', admin, send('PUT', { signature: null, markCompleted: false }));
    check(signature.status === 200, `admin saves the own signature (${signature.status} ${String(signature.body.error ?? '')})`);
    check((await httpJson(baseUrl, '/api/subscription/status', admin)).status === 200, 'admin reads the own company subscription');
    const tenants = (await httpJson(baseUrl, '/api/admin/tenants', admin)).body.data as Array<{ id: string }>;
    check([home.id, other.id].every((id) => tenants.some((t) => t.id === id)), 'platform pages still list every company');
    check((await httpJson(baseUrl, '/api/admin/tenants', other.token)).status === 403, 'ordinary user cannot open platform pages');

    assert.deepEqual(problems, [], 'platform admin isolation');
    console.log('[Platform Admin Isolation Verify] PASSED');
  } finally {
    closeSseHub();
    await new Promise<void>((r) => server.close(() => r()));
    if (createdTenantIds.length > 0) {
      await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    }
    const leftover = await ownerPool.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    console.log(`LEFTOVER_TENANTS=${leftover.rows[0]?.cnt ?? -1}`);
    await ownerPool.end();
    await closePool();
  }
}

export async function verifyPlatformAdminIsolationCLI(): Promise<void> {
  try {
    await verifyPlatformAdminIsolation();
  } catch (err) {
    console.error('[Platform Admin Isolation Verify] FAILED:', err);
    process.exitCode = 1;
  }
}
