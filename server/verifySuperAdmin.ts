import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import bcrypt from 'bcrypt';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { ensurePlatformTenant, seedSuperAdmin } from './db/seedSuperAdmin';
import { signAuthToken, verifyAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';
import { uploadTenantFileBuffer } from './services/storage/storageService';
import { linkAgentForVerify } from './verifyAgentHelpers';
import { httpJson } from './verifyBillingHelpers';

const PNG_1X1_BYTES = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
const SAMPLE_PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF\n', 'utf8');

async function registerTestTenant(baseUrl: string, label: string, runSuffix: string, pass: string) {
  const res = await httpJson(baseUrl, '/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      phone: '0912345678',
      companyName: `شركة الاختبار ${label} ${runSuffix}`,
      companyNameEn: `SupAdmin${label} ${runSuffix}`,
      adminDisplayName: `مدير ${label}`,
      adminUsername: `sup_${label.toLowerCase()}_${runSuffix}`,
      adminPassword: pass,
    }),
  });
  assert.equal(res.status, 201);
  return res.body.data as { token: string; tenant: { id: string; slug: string } };
}

/**
 * Live Super Admin verification suite (`npm run superadmin:verify`).
 */
export async function verifySuperAdmin(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl && appUrl, 'MIGRATION_DATABASE_URL & DATABASE_URL required');

  const ownerPool = createPool(migrationUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  const createdTenantIds: string[] = [];
  const createdVoucherIds: string[] = [];
  let createdTempSuperUid: string | null = null;

  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    // 1) Resolve `shams` platform tenant & verify seedSuperAdmin safety guards
    // (on a fresh database the seeder itself creates the platform tenant)
    const shamsId = (await ensurePlatformTenant(ownerPool)).id;

    await assert.rejects(() => seedSuperAdmin({ username: `sa_${runSuffix}`, password: 'short123' }), /12/);

    const existingSuper = await ownerPool.query<{ uid: string }>("SELECT uid FROM public.users WHERE role = 'super_admin' LIMIT 1");
    const superUsername = `sa_verify_${runSuffix}`;
    const superPass = `SuperPass#${runSuffix}99`;
    let superToken = '';

    if ((existingSuper.rowCount ?? 0) === 0) {
      const created = await seedSuperAdmin({ username: superUsername, password: superPass });
      assert.equal(created.action, 'created');
      const updated = await seedSuperAdmin({ username: superUsername, password: `${superPass}!` });
      assert.equal(updated.action, 'updated');
      createdTempSuperUid = (await ownerPool.query<{ uid: string }>('SELECT uid FROM public.users WHERE id = $1 LIMIT 1', [updated.userId])).rows[0]?.uid ?? null;

      const loginRes = await httpJson(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username: superUsername, password: `${superPass}!` }),
      });
      assert.equal(loginRes.status, 200);
      superToken = (loginRes.body.data as { token: string }).token;
    } else {
      const tempHash = await bcrypt.hash(superPass, 10);
      const ins = await ownerPool.query<{ uid: string }>(
        `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, data, is_active, is_owner)
         VALUES ($1, $2, $3, 'مشرف تحقق', $4, 'super_admin', '{}'::jsonb, '{}'::jsonb, TRUE, FALSE) RETURNING uid`,
        [shamsId, `sa-tmp-${runSuffix}`, superUsername, tempHash]
      );
      createdTempSuperUid = ins.rows[0].uid;
      superToken = signAuthToken({ id: `sa-tmp-${runSuffix}`, uid: createdTempSuperUid, username: superUsername, displayName: 'مشرف تحقق', role: 'super_admin', tenantId: shamsId });
    }

    // Confirm admin-root on shams stays is_owner = TRUE
    const ownerRow = (await ownerPool.query<{ is_owner: boolean; role: string }>("SELECT is_owner, role FROM public.users WHERE tenant_id = $1 AND id = 'admin-root' LIMIT 1", [shamsId])).rows[0];
    if (ownerRow) {
      assert.equal(ownerRow.is_owner, true);
      assert.equal(ownerRow.role, 'admin');
    }

    // Payment settings: only the platform owner writes them; subscribers see them on their payment page
    const accountFull = { id: 'a1', bankName: 'مصرف التحقق', accountName: 'المنصة', accountNumber: '000111', iban: '', branch: '', currency: 'د.ل', notes: '' };
    const savedBefore = (await ownerPool.query('SELECT bank_accounts, whatsapp, updated_by FROM public.platform_billing_settings')).rows[0];
    try {
      const payer = await registerTestTenant(baseUrl, 'Pay', runSuffix, 'TenantPayPass#2026');
      createdTenantIds.push(payer.tenant.id);
      const put = (body: unknown, t: string) =>
        httpJson(baseUrl, '/api/admin/billing-settings', { method: 'POST', body: JSON.stringify(body) }, t);
      const methods = async () =>
        (await httpJson(baseUrl, '/api/subscription/payment-methods', {}, payer.token)).body.data as {
          bankAccounts: Array<{ accountNumber: string }>;
          providers: Array<{ id: string; isConfigured: boolean }>;
          whatsapp: string;
        };
      assert.equal((await put({ bankAccounts: [], whatsapp: '218910000000' }, payer.token)).status, 403);
      assert.equal((await httpJson(baseUrl, '/api/admin/billing-settings', {}, payer.token)).status, 403);
      assert.equal((await put({ bankAccounts: [], whatsapp: 'abc' }, superToken)).status, 400);
      assert.equal((await put({ bankAccounts: [], whatsapp: '0910000000' }, superToken)).status, 200);
      assert.equal((await methods()).whatsapp, '218910000000');
      assert.equal((await put({ bankAccounts: [accountFull], whatsapp: '218910000000' }, superToken)).status, 200);
      const shown = await methods();
      assert.deepEqual(shown.bankAccounts.map((a) => a.accountNumber), ['000111']);
      assert.ok(shown.providers.every((p) => p.isConfigured), 'gateways that do not work yet are not listed');
    } finally {
      await ownerPool.query('UPDATE public.platform_billing_settings SET bank_accounts = $1::jsonb, whatsapp = $2, updated_by = $3', [
        JSON.stringify(savedBefore.bank_accounts),
        savedBefore.whatsapp,
        savedBefore.updated_by,
      ]);
    }

    // 2) Provision Tenant B & Tenant C
    const tenantB = await registerTestTenant(baseUrl, 'B', runSuffix, 'TenantBPass#2026');
    const tenantC = await registerTestTenant(baseUrl, 'C', runSuffix, 'TenantCPass#2026');
    createdTenantIds.push(tenantB.tenant.id, tenantC.tenant.id);

    // The seeder never takes over a username that belongs to a company account
    const takenName = (await ownerPool.query<{ username: string }>('SELECT username FROM public.users WHERE tenant_id = $1 LIMIT 1', [tenantB.tenant.id])).rows[0].username;
    await assert.rejects(() => seedSuperAdmin({ username: takenName, password: 'StrongSuperPass#2026!' }), /محجوز بالفعل/);

    // 3) Strict 403 SUPER_ADMIN_REQUIRED across all `/api/admin/*` endpoints for tenant admin
    for (const ep of ['/api/admin/tenants', '/api/admin/agents', '/api/admin/system-health', '/api/admin/audit-logs', '/api/admin/billing/receipts', '/api/admin/vouchers', '/api/admin/password-resets', '/api/admin/plans', '/api/admin/users']) {
      const r = await httpJson(baseUrl, ep, {}, tenantB.token);
      assert.equal(r.status, 403, `Expected 403 on GET ${ep}`);
      assert.equal(r.body.code, 'SUPER_ADMIN_REQUIRED');
    }
    const guardedPosts: Array<[string, Record<string, unknown>]> = [
      [`/api/admin/tenants/${tenantB.tenant.id}/status`, { status: 'suspended', reason: 'hack' }],
      [`/api/admin/tenants/${tenantB.tenant.id}/plan`, { planCode: 'pro' }],
      [`/api/admin/tenants/${tenantB.tenant.id}/features`, { add: ['hr'] }],
      ['/api/admin/vouchers', { planCode: 'pro', count: 1 }],
      ['/api/admin/plans/pro', { priceMonthly: 1 }],
    ];
    for (const [ep, payload] of guardedPosts) {
      assert.equal((await httpJson(baseUrl, ep, { method: 'POST', body: JSON.stringify(payload) }, tenantB.token)).status, 403);
    }

    // 4) Self-lockout prevention (409) & suspend/reactivate flow
    const selfLockRes = await httpJson(baseUrl, `/api/admin/tenants/${shamsId}/status`, { method: 'POST', body: JSON.stringify({ status: 'suspended', reason: 'قفل النفس' }) }, superToken);
    assert.equal(selfLockRes.status, 409);
    assert.equal(selfLockRes.body.code, 'SELF_TENANT_SUSPEND_FORBIDDEN');

    const emptyReasonRes = await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'suspended', reason: ' ' }) }, superToken);
    assert.equal(emptyReasonRes.status, 400);
    assert.equal(emptyReasonRes.body.code, 'STATUS_REASON_REQUIRED');

    assert.equal((await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'suspended', reason: 'تجميد اختباري' }) }, superToken)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/auth/login', { method: 'POST', body: JSON.stringify({ username: `sup_b_${runSuffix}`, password: 'TenantBPass#2026' }) })).status, 403);
    assert.equal((await httpJson(baseUrl, '/api/subscription/status', {}, tenantB.token)).body.code, 'SESSION_REVOKED', 'freezing ends the open session');
    assert.equal((await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'active' }) }, superToken)).status, 200);
    // After un-freezing, the company signs in again (a fresh token, as a new sign-in would issue).
    await new Promise((r) => setTimeout(r, 1100));
    tenantB.token = signAuthToken(verifyAuthToken(tenantB.token) as NonNullable<ReturnType<typeof verifyAuthToken>>);
    assert.equal((await httpJson(baseUrl, '/api/subscription/status', {}, tenantB.token)).status, 200);

    // 5) Plan downgrade seat conflict (409) + open-ended enterprise plan override
    assert.equal((await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/plan`, { method: 'POST', body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly', durationDays: 45, reason: 'ترقية اختبارية' }) }, superToken)).status, 200);

    const pwHash = await bcrypt.hash('StaffPass#2026', 10);
    for (let i = 1; i <= 3; i++) {
      await ownerPool.query(
        `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, data, is_active, is_owner)
         VALUES ($1, $2, $3, $4, $5, 'user', '{}'::jsonb, '{}'::jsonb, TRUE, FALSE)`,
        [tenantB.tenant.id, `u-seat-${i}-${runSuffix}`, `seat_${i}_${runSuffix}`, `موظف ${i}`, pwHash]
      );
    }

    const conflictDowngrade = await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/plan`, { method: 'POST', body: JSON.stringify({ planCode: 'starter', billingCycle: 'monthly' }) }, superToken);
    assert.equal(conflictDowngrade.status, 409);
    assert.equal(conflictDowngrade.body.code, 'PLAN_USER_SEAT_CONFLICT');

    const openEnterprise = await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/plan`, { method: 'POST', body: JSON.stringify({ planCode: 'enterprise', billingCycle: 'yearly', durationDays: null, reason: 'اشتراك مفتوح' }) }, superToken);
    assert.equal(openEnterprise.status, 200);
    assert.equal((openEnterprise.body.data as { currentPeriodEnd: string | null }).currentPeriodEnd, null);

    // Phase 2: per-tenant module overrides (unknown keys rejected, effective features returned, survive plan change)
    const badFeatures = await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/features`, { method: 'POST', body: JSON.stringify({ add: ['bogus'] }) }, superToken);
    assert.equal(badFeatures.status, 400);
    const featuresRes = await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/features`, { method: 'POST', body: JSON.stringify({ add: [], remove: ['shipping', 'invoices'], reason: 'وحدات مخصّصة' }) }, superToken);
    assert.equal(featuresRes.status, 200);
    const featuresData = featuresRes.body.data as { features: string[]; featureOverrides: { remove: string[] } };
    assert.deepEqual(featuresData.featureOverrides.remove, ['shipping', 'invoices']);
    assert.ok(!featuresData.features.includes('shipping') && !featuresData.features.includes('invoices'));
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices', {}, tenantB.token)).status, 403);
    const tenantBStatus = (await httpJson(baseUrl, '/api/subscription/status', {}, tenantB.token)).body.data as { features: string[] };
    assert.ok(tenantBStatus.features.includes('executive_reports') && !tenantBStatus.features.includes('shipping'));
    assert.equal((await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/features`, { method: 'POST', body: JSON.stringify({}) }, superToken)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices', {}, tenantB.token)).status, 200);

    // Starter opens open work orders for contracting companies only; the platform owner sets the activity
    const setTenantB = (path: string, body: object) =>
      httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/${path}`, { method: 'POST', body: JSON.stringify(body) }, superToken);
    const openOrdersStatus = async () => (await httpJson(baseUrl, '/api/open-work-orders', {}, tenantB.token)).status;
    const sqlSaysOpen = async () =>
      (await ownerPool.query<{ on: boolean }>("SELECT public.tenant_has_feature($1, 'work_orders') AS on", [tenantB.tenant.id])).rows[0].on;
    assert.equal(await openOrdersStatus(), 200);
    // Set in the database: this company has more users than Starter allows.
    const planOfB = (code: string) => ownerPool.query('UPDATE public.subscriptions SET plan_code = $2 WHERE tenant_id = $1', [tenantB.tenant.id, code]);
    await planOfB('starter');
    assert.deepEqual([await openOrdersStatus(), await sqlSaysOpen()], [403, false]);
    assert.equal((await httpJson(baseUrl, '/api/collection/invoices', {}, tenantB.token)).status, 200);
    assert.equal((await setTenantB('features', { industry: 'bogus' })).status, 400);
    const contracting = await setTenantB('features', { industry: 'contracting' });
    assert.equal((contracting.body.data as { industry: string }).industry, 'contracting');
    assert.ok((contracting.body.data as { features: string[] }).features.includes('work_orders'));
    assert.deepEqual([await openOrdersStatus(), await sqlSaysOpen()], [200, true]);
    // Leaving the activity out keeps it; the owner's «off» for one company wins over it.
    assert.equal((await setTenantB('features', { remove: ['work_orders'] })).status, 200);
    assert.deepEqual([await openOrdersStatus(), await sqlSaysOpen()], [403, false]);
    assert.equal((await setTenantB('features', {})).status, 200);
    assert.equal(await openOrdersStatus(), 200);
    // The company cannot give itself the activity: its own settings only rename product fields.
    assert.equal((await setTenantB('features', { industry: 'general' })).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/store/shams_appSettings', { method: 'POST', body: JSON.stringify({ industry: 'contracting' }) }, tenantB.token)).status, 200);
    assert.equal(await openOrdersStatus(), 403);
    await planOfB('enterprise');

    // 5b) Plan editor: validated, versioned, applied to subscribers at once, audited; the original plan is put back
    const planBefore = (await ownerPool.query("SELECT * FROM public.plans WHERE code = 'enterprise'")).rows[0];
    const seatsBefore = (await ownerPool.query<{ id: string; max_users: number }>("SELECT id, max_users FROM public.tenants")).rows;
    try {
      const readPlans = async () => (await httpJson(baseUrl, '/api/admin/plans', {}, superToken)).body.data as Array<Record<string, unknown> & { code: string; features: string[]; updatedAt: string; usage: { tenantsCount: number; peakUsers: number } }>;
      const original = (await readPlans()).find((p) => p.code === 'enterprise')!;
      assert.ok(original.usage.tenantsCount >= 1 && original.usage.peakUsers >= 4);
      const savePlan = (patch: Record<string, unknown>) => {
        const { nameAr, nameEn, priceMonthly, priceQuarterly, priceSemiannual, priceYearly, maxUsers, maxEmployees, maxDevices, maxStorageMb, updatedAt } = original;
        const features = original.features.filter((f) => !['core', 'customers', 'suppliers'].includes(f));
        const body = { nameAr, nameEn, priceMonthly, priceQuarterly, priceSemiannual, priceYearly, maxUsers, maxEmployees, maxDevices, maxStorageMb, updatedAt, features, ...patch };
        return httpJson(baseUrl, '/api/admin/plans/enterprise', { method: 'POST', body: JSON.stringify(body) }, superToken);
      };
      for (const bad of [{ priceMonthly: 0 }, { priceMonthly: 10.1234 }, { maxUsers: 0 }, { features: ['bogus'] }, { features: ['zkteco'] }]) {
        assert.equal((await savePlan(bad)).status, 400, `must reject ${JSON.stringify(bad)}`);
      }
      // executive_reports is an editable (advertised) feature since the feature split, so it is sent explicitly.
      const edited = await savePlan({ priceMonthly: 765.125, maxUsers: 4, features: ['invoices', 'hr', 'zkteco', 'executive_reports'] });
      assert.equal(edited.status, 200, String(edited.body.error));
      const stale = await savePlan({ priceMonthly: 999 });
      assert.equal(stale.status, 409);
      assert.equal(stale.body.code, 'PLAN_CHANGED');

      const published = ((await httpJson(baseUrl, '/api/plans')).body.data as Array<{ code: string; priceMonthly: number }>).find((p) => p.code === 'enterprise');
      assert.equal(published?.priceMonthly, 765.125);
      const subB = (await httpJson(baseUrl, '/api/subscription/status', {}, tenantB.token)).body.data as { features: string[]; maxUsers: number };
      assert.equal(subB.maxUsers, 4);
      assert.ok(subB.features.includes('core') && subB.features.includes('executive_reports') && !subB.features.includes('shipping'));
      const rowB = ((await httpJson(baseUrl, '/api/admin/tenants', {}, superToken)).body.data as Array<{ id: string; maxUsers: number }>).find((t) => t.id === tenantB.tenant.id);
      assert.equal(rowB?.maxUsers, 4);
      const planAudit = (await httpJson(baseUrl, '/api/admin/audit-logs?actionType=PLAN_UPDATED&limit=1', {}, superToken)).body.data as Array<{ details: { changes: Record<string, { from: unknown; to: unknown }> } }>;
      assert.deepEqual(planAudit[0].details.changes.maxUsers, { from: original.maxUsers, to: 4 });

      // Without a super admin transaction the application role cannot change a plan
      const appPool = createPool(appUrl);
      try {
        assert.equal((await appPool.query("UPDATE public.plans SET price_monthly = 1 WHERE code = 'enterprise'")).rowCount, 0);
        assert.equal((await appPool.query("UPDATE public.plans SET is_active = FALSE WHERE code = 'enterprise'")).rowCount, 0);
        await assert.rejects(() => appPool.query("UPDATE public.plans SET currency = 'USD' WHERE code = 'enterprise'"), (err: unknown) => (err as { code?: string })?.code === '42501');
        await assert.rejects(
          () => appPool.query("INSERT INTO public.plans (code, name_ar, name_en) VALUES ('rogue', 'x', 'x')"),
          (err: unknown) => (err as { code?: string })?.code === '42501'
        );
      } finally {
        await appPool.end();
      }
    } finally {
      await ownerPool.query(
        `UPDATE public.plans SET name_ar = $1, name_en = $2, price_monthly = $3, max_users = $4, features = $5::jsonb, updated_at = $6 WHERE code = 'enterprise'`,
        [planBefore.name_ar, planBefore.name_en, planBefore.price_monthly, planBefore.max_users, JSON.stringify(planBefore.features), planBefore.updated_at]
      );
      for (const t of seatsBefore) await ownerPool.query('UPDATE public.tenants SET max_users = $2 WHERE id = $1 AND max_users <> $2', [t.id, t.max_users]);
    }

    // 6) Cross-tenant PNG & PDF receipt inspection + approve/reject + isolation preserved
    const upPng = await uploadTenantFileBuffer(tenantB.tenant.id, 'receipts', PNG_1X1_BYTES, 'image/png');
    const upPdf = await uploadTenantFileBuffer(tenantB.tenant.id, 'receipts', SAMPLE_PDF_BYTES, 'application/pdf');

    const subPng = await httpJson(baseUrl, '/api/subscription/receipts', { method: 'POST', body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly', bankName: 'مصرف الجمهورية', bankReference: `REF-PNG-${runSuffix}`, amount: 350, receiptStorageKey: upPng.storageKey }) }, tenantB.token);
    const subPdf = await httpJson(baseUrl, '/api/subscription/receipts', { method: 'POST', body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly', bankName: 'التجاري الوطني', bankReference: `REF-PDF-${runSuffix}`, amount: 350, receiptStorageKey: upPdf.storageKey }) }, tenantB.token);
    assert.equal(subPng.status, 201);
    assert.equal(subPdf.status, 201);
    const pngId = (subPng.body.data as { id: string }).id;
    const pdfId = (subPdf.body.data as { id: string }).id;

    assert.equal((await httpJson(baseUrl, `/api/storage/presign?key=${encodeURIComponent(upPng.storageKey)}`, {}, tenantC.token)).status, 403);

    const adminReceipts = await httpJson(baseUrl, '/api/admin/billing/receipts', {}, superToken);
    assert.equal(adminReceipts.status, 200);
    const rows = adminReceipts.body.data as Array<{ id: string; receiptUrl: string | null }>;
    const pngRow = rows.find((r) => r.id === pngId);
    const pdfRow = rows.find((r) => r.id === pdfId);
    assert.ok(pngRow?.receiptUrl && pdfRow?.receiptUrl);

    assert.equal((await fetch(`${baseUrl}${pngRow.receiptUrl}`)).status, 200);
    const fetchPdf = await fetch(`${baseUrl}${pdfRow.receiptUrl}`);
    assert.equal(fetchPdf.status, 200);
    assert.equal(fetchPdf.headers.get('content-type'), 'application/pdf');

    assert.equal((await httpJson(baseUrl, `/api/admin/billing/receipts/${pngId}/approve`, { method: 'POST', body: JSON.stringify({}) }, superToken)).status, 200);
    assert.equal((await httpJson(baseUrl, `/api/admin/billing/receipts/${pdfId}/reject`, { method: 'POST', body: JSON.stringify({ rejectionReason: 'رقم الإشعار غير واضح' }) }, superToken)).status, 200);

    // 7) Voucher generation + Audit Log verification (ZERO raw voucher codes stored!)
    const genVoucherRes = await httpJson(baseUrl, '/api/admin/vouchers', { method: 'POST', body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly', count: 1 }) }, superToken);
    assert.equal(genVoucherRes.status, 201);
    const issuedVoucher = (genVoucherRes.body.data as Array<{ id: string; code: string }>)[0];
    createdVoucherIds.push(issuedVoucher.id);

    const auditLogsRes = await httpJson(baseUrl, '/api/admin/audit-logs?limit=50', {}, superToken);
    assert.equal(auditLogsRes.status, 200);
    const auditLogs = auditLogsRes.body.data as Array<{ actionType: string }>;
    const types = new Set(auditLogs.map((l) => l.actionType));
    for (const expectedAction of ['TENANT_STATUS_CHANGED', 'TENANT_PLAN_CHANGED', 'TENANT_FEATURES_CHANGED', 'RECEIPT_APPROVED', 'RECEIPT_REJECTED', 'VOUCHERS_GENERATED']) {
      assert.ok(types.has(expectedAction), `Missing audit action: ${expectedAction}`);
    }
    assert.ok(!JSON.stringify(auditLogs).includes(issuedVoucher.code), 'Raw voucher code leaked in audit logs!');

    // 7b) Password recovery: generic answer, super-admin-issued single-use link, no token leaks
    const resetUser = `sup_c_${runSuffix}`;
    const resetPost = (path: string, body: unknown, token?: string) =>
      httpJson(baseUrl, path, { method: 'POST', body: JSON.stringify(body) }, token);
    const knownReq = await resetPost('/api/auth/password-reset/request', { username: ` ${resetUser.toUpperCase()} `, contact: '0912345678' });
    const unknownReq = await resetPost('/api/auth/password-reset/request', { username: `ghost_${runSuffix}`, contact: '0912345678' });
    const superReq = await resetPost('/api/auth/password-reset/request', { username: superUsername, contact: '0912345678' });
    for (const r of [knownReq, unknownReq, superReq]) {
      assert.equal(r.status, 200);
      assert.deepEqual(r.body, { success: true }, 'the answer must not reveal whether the account exists');
    }
    const listResets = async () =>
      ((await httpJson(baseUrl, '/api/admin/password-resets', {}, superToken)).body.data as Array<{ id: string; username: string; status: string; contact: string }>)
        .filter((r) => r.username.endsWith(runSuffix));
    const openResets = await listResets();
    assert.deepEqual(openResets.map((r) => [r.username, r.status, r.contact]), [[resetUser, 'pending', '0912345678']]);
    const resetId = openResets[0].id;
    assert.equal((await resetPost(`/api/admin/password-resets/${resetId}/issue`, {}, tenantB.token)).status, 403);

    const issueLink = async () => {
      const r = await resetPost(`/api/admin/password-resets/${resetId}/issue`, {}, superToken);
      assert.equal(r.status, 200);
      return (r.body.data as { token: string }).token;
    };
    const staleToken = await issueLink();
    const linkToken = await issueLink();
    const tryReset = (token: string, password: string) => resetPost('/api/auth/password-reset/complete', { token, password });
    assert.equal((await tryReset(staleToken, 'NewTenantC#2026')).status, 400, 're-issuing must invalidate the previous link');
    await ownerPool.query("UPDATE public.password_reset_requests SET token_expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1", [resetId]);
    assert.equal((await tryReset(linkToken, 'NewTenantC#2026')).status, 400, 'expired links must be rejected');
    await ownerPool.query("UPDATE public.password_reset_requests SET token_expires_at = NOW() + INTERVAL '5 minutes' WHERE id = $1", [resetId]);
    const race = await Promise.all([tryReset(linkToken, 'NewTenantC#2026'), tryReset(linkToken, 'NewTenantC#2026')]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 400], 'a link works exactly once');
    const loginC = (password: string) => resetPost('/api/auth/login', { username: resetUser, password });
    assert.equal((await loginC('TenantCPass#2026')).status, 401);
    assert.equal((await loginC('NewTenantC#2026')).status, 200);
    assert.equal((await listResets())[0].status, 'completed');
    assert.equal((await resetPost(`/api/admin/password-resets/${resetId}/issue`, {}, superToken)).status, 409);
    const resetAudit = JSON.stringify((await httpJson(baseUrl, '/api/admin/audit-logs?limit=50', {}, superToken)).body.data);
    assert.ok(resetAudit.includes('ACCOUNT_RECOVERY_ISSUED') && !resetAudit.includes(linkToken), 'recovery is audited without the token');

    // 8) System health & agents endpoint without secrets or hashes
    await linkAgentForVerify(baseUrl, tenantB.token);

    const [healthRes, agentsRes] = await Promise.all([
      httpJson(baseUrl, '/api/admin/system-health', {}, superToken),
      httpJson(baseUrl, '/api/admin/agents', {}, superToken),
    ]);
    assert.equal(healthRes.status, 200);
    assert.equal(agentsRes.status, 200);
    const healthJson = JSON.stringify(healthRes.body.data);
    assert.ok(!healthJson.includes('postgresql://') && !healthJson.includes(migrationUrl));
    const agentsJson = JSON.stringify(agentsRes.body.data);
    assert.ok(!agentsJson.includes('api_key_hash') && !agentsJson.includes('apiKeyHash'));

    // 8b) Platform users directory: every company's users, no platform owners, no secrets
    // Nothing is listed until the owner searches (2+ letters) or picks a company
    for (const qs of ['', '?search=a', '?search=%20%20', '?tenantId=not-a-uuid']) {
      const empty = await httpJson(baseUrl, `/api/admin/users${qs}`, {}, superToken);
      assert.equal(empty.status, 200);
      assert.deepEqual(empty.body.data, [], `no users listed for "${qs}"`);
    }
    const listOf = async (tenantId: string) =>
      (await httpJson(baseUrl, `/api/admin/users?tenantId=${tenantId}`, {}, superToken)).body.data as Array<{ tenantId: string; username: string; role: string; isOwner: boolean; id: string }>;
    const usersRes = await httpJson(baseUrl, `/api/admin/users?search=${encodeURIComponent(runSuffix)}`, {}, superToken);
    assert.equal(usersRes.status, 200);
    const platformUsers = [...(await listOf(tenantB.tenant.id)), ...(await listOf(tenantC.tenant.id))];
    assert.ok((await listOf(tenantB.tenant.id)).every((u) => u.tenantId === tenantB.tenant.id), 'company filter keeps to that company');
    const bUsers = platformUsers.filter((u) => u.tenantId === tenantB.tenant.id);
    assert.ok(bUsers.length >= 1 && bUsers.some((u) => u.isOwner), 'company B owner is listed');
    assert.ok(platformUsers.some((u) => u.tenantId === tenantC.tenant.id), 'company C is listed');
    assert.ok(!platformUsers.some((u) => u.username === superUsername || u.role === 'super_admin'), 'platform owners are not listed');
    assert.ok((usersRes.body.data as unknown[]).length >= 2, 'search by name finds the test companies users');
    const usersJson = JSON.stringify([...platformUsers, ...(usersRes.body.data as unknown[])]);
    assert.ok(!/password|hash|secret|totp|backup/i.test(usersJson), 'no password or 2FA secrets in the directory');
    const searched = (await httpJson(baseUrl, `/api/admin/users?search=${encodeURIComponent(bUsers[0].username)}`, {}, superToken)).body.data as Array<{ tenantId: string }>;
    assert.ok(searched.length >= 1 && searched.every((u) => u.tenantId === tenantB.tenant.id), 'search narrows to the company');

    // 8c) Suspend / activate a company user: open session cut off at once, owner protected, audited
    const staffId = `staff-${runSuffix}`;
    const staffName = `sup_staff_${runSuffix}`;
    const staffPass = 'StaffPass#2026';
    await ownerPool.query(
      `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, data, is_active, is_owner)
       VALUES ($1, $2, $3, 'موظف تحقق', $4, 'user', '{"dashboard":["view"]}'::jsonb, '{}'::jsonb, TRUE, FALSE)`,
      [tenantC.tenant.id, staffId, staffName, await bcrypt.hash(staffPass, 10)]
    );
    const staffLogin = await httpJson(baseUrl, '/api/auth/login', { method: 'POST', body: JSON.stringify({ username: staffName, password: staffPass }) });
    assert.equal(staffLogin.status, 200);
    const staffToken = (staffLogin.body.data as { token: string }).token;
    assert.equal((await httpJson(baseUrl, '/api/collection/users', {}, staffToken)).status === 401, false, 'staff session works before suspension');

    const userActive = (tenantId: string, userId: string, body: unknown, token = superToken) =>
      httpJson(baseUrl, `/api/admin/users/${tenantId}/${encodeURIComponent(userId)}/active`, { method: 'POST', body: JSON.stringify(body) }, token);
    assert.equal((await userActive(tenantC.tenant.id, staffId, { active: false, reason: 'x' }, tenantC.token)).status, 403, 'company admin cannot use it');
    assert.equal((await userActive(tenantC.tenant.id, staffId, { active: false })).body.code, 'SUSPEND_REASON_REQUIRED');
    const ownerC = platformUsers.find((u) => u.tenantId === tenantC.tenant.id && u.isOwner) as unknown as { id: string };
    assert.equal((await userActive(tenantC.tenant.id, ownerC.id, { active: false, reason: 'اختبار' })).body.code, 'OWNER_CANNOT_BE_SUSPENDED');
    assert.equal((await userActive(tenantC.tenant.id, 'no-such-user', { active: false, reason: 'اختبار' })).status, 404);

    const suspended = await userActive(tenantC.tenant.id, staffId, { active: false, reason: 'ترك العمل' });
    assert.equal(suspended.status, 200);
    assert.equal((suspended.body.data as { isActive: boolean }).isActive, false);
    const cut = await httpJson(baseUrl, '/api/collection/users', {}, staffToken);
    assert.equal(cut.status, 401, 'open session is cut off at once');
    assert.equal(cut.body.code, 'SESSION_REVOKED');
    assert.equal((await httpJson(baseUrl, '/api/auth/login', { method: 'POST', body: JSON.stringify({ username: staffName, password: staffPass }) })).status === 200, false, 'suspended user cannot sign in');
    assert.ok((await ownerPool.query('SELECT sessions_revoked_at FROM public.users WHERE tenant_id = $1 AND id = $2', [tenantC.tenant.id, staffId])).rows[0].sessions_revoked_at, 'revocation stored for other API processes');

    assert.equal((await userActive(tenantC.tenant.id, staffId, { active: true })).status, 200);
    assert.equal((await ownerPool.query('SELECT is_active FROM public.users WHERE tenant_id = $1 AND id = $2', [tenantC.tenant.id, staffId])).rows[0].is_active, true);
    await new Promise((r) => setTimeout(r, 1100));
    // A token issued after activation (as a new sign-in would) works; the login rate limit is already spent here.
    const freshToken = signAuthToken({ id: staffId, username: staffName, displayName: 'موظف تحقق', role: 'user', tenantId: tenantC.tenant.id, permissions: { dashboard: ['view'] } });
    assert.notEqual((await httpJson(baseUrl, '/api/collection/users', {}, freshToken)).status, 401, 'new session after activation works');
    assert.equal((await httpJson(baseUrl, '/api/collection/users', {}, staffToken)).status, 401, 'the old session stays cut off');
    const userAudit = JSON.stringify((await httpJson(baseUrl, '/api/admin/audit-logs?actionType=USER_SUSPENDED&limit=5', {}, superToken)).body.data);
    assert.ok(userAudit.includes('ترك العمل') && userAudit.includes(staffName), 'suspension audited with its reason');
    assert.ok(JSON.stringify((await httpJson(baseUrl, '/api/admin/audit-logs?actionType=USER_ACTIVATED&limit=5', {}, superToken)).body.data).includes(staffName));

    // 8d) The company admin suspending a user from the company users page also ends the open session
    assert.notEqual((await httpJson(baseUrl, '/api/collection/users', {}, freshToken)).status, 401);
    const companyUsers = (await httpJson(baseUrl, '/api/collection/users', {}, tenantC.token)).body.data as Array<Record<string, unknown>>;
    const staffRow = companyUsers.find((u) => u.id === staffId);
    assert.ok(staffRow, 'company admin sees the staff user');
    const saveRes = await httpJson(baseUrl, '/api/collection/users/upsert', { method: 'POST', body: JSON.stringify([{ ...staffRow, isActive: false }]) }, tenantC.token);
    assert.equal(saveRes.status, 200, `company admin suspends the user (${JSON.stringify(saveRes.body)})`);
    const cutByCompany = await httpJson(baseUrl, '/api/collection/users', {}, freshToken);
    assert.equal(cutByCompany.status, 401, 'session ended right after the company admin suspends');
    assert.equal(cutByCompany.body.code, 'SESSION_REVOKED');
    assert.notEqual((await httpJson(baseUrl, '/api/collection/users', {}, tenantC.token)).status, 401, 'the company admin keeps working');

    // 8d') Deleting a user (what the company users page offers) ends the open session too
    const tempId = `temp-${runSuffix}`;
    await ownerPool.query(
      `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, data, is_active, is_owner)
       VALUES ($1, $2, $3, 'موظف مؤقت', $4, 'user', '{"dashboard":["view"]}'::jsonb, '{}'::jsonb, TRUE, FALSE)`,
      [tenantC.tenant.id, tempId, `sup_temp_${runSuffix}`, await bcrypt.hash('TempPass#2026', 10)]
    );
    const tempToken = signAuthToken({ id: tempId, username: `sup_temp_${runSuffix}`, displayName: 'موظف مؤقت', role: 'user', tenantId: tenantC.tenant.id, permissions: { dashboard: ['view'] } });
    assert.notEqual((await httpJson(baseUrl, '/api/collection/users', {}, tempToken)).status, 401);
    assert.equal((await httpJson(baseUrl, '/api/collection/users/delete', { method: 'POST', body: JSON.stringify({ ids: [tempId] }) }, tenantC.token)).status, 200);
    const cutByDelete = await httpJson(baseUrl, '/api/collection/users', {}, tempToken);
    assert.equal(cutByDelete.status, 401, 'deleted user session ends at once');
    assert.equal(cutByDelete.body.code, 'SESSION_REVOKED');

    // 8e) Freezing a whole company ends every open session in it
    const freezeC = await httpJson(baseUrl, `/api/admin/tenants/${tenantC.tenant.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'suspended', reason: 'اختبار الخروج الفوري' }) }, superToken);
    assert.equal(freezeC.status, 200);
    const cutByFreeze = await httpJson(baseUrl, '/api/collection/users', {}, tenantC.token);
    assert.equal(cutByFreeze.status, 401, 'company admin session ended when the company is frozen');
    assert.equal(cutByFreeze.body.code, 'SESSION_REVOKED');
    const bStill = await httpJson(baseUrl, '/api/admin/users', {}, superToken);
    assert.equal(bStill.status, 200, 'platform owner keeps working');
    assert.equal((await httpJson(baseUrl, `/api/admin/tenants/${tenantC.tenant.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'active' }) }, superToken)).status, 200);
    assert.equal((await httpJson(baseUrl, '/api/collection/users', {}, tenantC.token)).status, 401, 'old sessions stay ended after un-freezing');

    // 8f) «عملاؤنا» public showcase: hidden by default, only filled fields, settings permission, safe logos
    const showcase = async () =>
      (await httpJson(baseUrl, '/api/public/showcase', {})).body.data as Array<Record<string, unknown> & { slug: string }>;
    const profileBody = {
      isListed: false, displayName: 'شركة العرض ب', tagline: 'نجارة وديكور', about: 'نبذة اختبارية', industry: 'نجارة',
      city: 'بنغازي', phone: '091 234 5678', whatsapp: '0912345678', email: '', website: 'example.ly', showLogo: true,
    };
    assert.equal((await httpJson(baseUrl, '/api/public/showcase', {})).status, 200, 'showcase needs no sign-in');
    assert.equal((await httpJson(baseUrl, '/api/tenant/public-profile', {}, tenantB.token)).body.data, null, 'no profile until saved');
    assert.ok(!(await showcase()).some((c) => c.slug === tenantB.tenant.slug), 'companies are hidden by default');
    const seatToken = signAuthToken({ id: `u-seat-1-${runSuffix}`, username: `seat_1_${runSuffix}`, role: 'user', tenantId: tenantB.tenant.id, permissions: {} });
    assert.equal((await httpJson(baseUrl, '/api/tenant/public-profile', { method: 'PUT', body: JSON.stringify(profileBody) }, seatToken)).status, 403, 'needs settings permission');
    assert.equal((await httpJson(baseUrl, '/api/tenant/public-profile', { method: 'PUT', body: JSON.stringify(profileBody) }, tenantB.token)).status, 200);
    assert.ok(!(await showcase()).some((c) => c.slug === tenantB.tenant.slug), 'saved but not listed stays hidden');
    const putProfile = (body: unknown, token = tenantB.token) =>
      httpJson(baseUrl, '/api/tenant/public-profile', { method: 'PUT', body: JSON.stringify(body) }, token);
    assert.equal((await putProfile({ ...profileBody, isListed: true, displayName: '' })).body.code, 'INVALID_PUBLIC_PROFILE');
    assert.equal((await putProfile({ ...profileBody, website: 'javascript:alert(1)' })).status, 400, 'unsafe website refused');
    assert.equal((await putProfile({ ...profileBody, isListed: true })).status, 200);
    const listedB = (await showcase()).find((c) => c.slug === tenantB.tenant.slug);
    assert.ok(listedB, 'listed company appears');
    assert.equal(listedB.displayName, 'شركة العرض ب');
    assert.equal(listedB.website, 'https://example.ly/');
    assert.ok(!('email' in listedB), 'empty fields are left out');
    assert.ok(!/tenant_?id|"id"|owner|password|plan/i.test(JSON.stringify(listedB)), 'no internal data in the public card');

    // Logo: inline image served; an outside address is never followed
    const logoUrl = `/api/public/showcase/${tenantB.tenant.slug}/logo`;
    assert.equal((await fetch(`${baseUrl}${logoUrl}`)).status, 404, 'no logo yet');
    const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    await ownerPool.query(
      `INSERT INTO public.store (tenant_id, key, value) VALUES ($1, 'shams_appSettings', $2::jsonb)
       ON CONFLICT (tenant_id, key) DO UPDATE SET value = public.store.value || EXCLUDED.value`,
      [tenantB.tenant.id, JSON.stringify({ logoBase64: png })]
    );
    const logoRes = await fetch(`${baseUrl}${logoUrl}`);
    assert.equal(logoRes.status, 200);
    assert.equal(logoRes.headers.get('content-type'), 'image/png');
    await ownerPool.query(
      `UPDATE public.store SET value = value || '{"logoBase64":"https://evil.example/x.png"}'::jsonb WHERE tenant_id = $1 AND key = 'shams_appSettings'`,
      [tenantB.tenant.id]
    );
    const evil = await fetch(`${baseUrl}${logoUrl}`, { redirect: 'manual' });
    assert.equal(evil.status, 404, 'outside logo address is not redirected to');
    await putProfile({ ...profileBody, isListed: true, showLogo: false });
    assert.equal((await showcase()).find((c) => c.slug === tenantB.tenant.slug)?.hasLogo, false);

    // A frozen company disappears; un-listing hides it again
    assert.equal((await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'suspended', reason: 'اختبار صفحة عملاؤنا' }) }, superToken)).status, 200);
    assert.ok(!(await showcase()).some((c) => c.slug === tenantB.tenant.slug), 'frozen company is not shown');
    assert.equal((await httpJson(baseUrl, `/api/admin/tenants/${tenantB.tenant.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'active' }) }, superToken)).status, 200);
    assert.ok((await showcase()).some((c) => c.slug === tenantB.tenant.slug), 'shown again after un-freezing');
    await new Promise((r) => setTimeout(r, 1100));
    tenantB.token = signAuthToken(verifyAuthToken(tenantB.token) as NonNullable<ReturnType<typeof verifyAuthToken>>);
    assert.equal((await putProfile({ ...profileBody, isListed: false })).status, 200);
    assert.ok(!(await showcase()).some((c) => c.slug === tenantB.tenant.slug), 'un-listing hides it');

    // 8g) Public purchase requests: publish, offers, freeze (company and platform), award, limits, isolation
    const pubList = async () =>
      (await httpJson(baseUrl, '/api/public/purchase-requests', {})).body.data as Array<Record<string, unknown> & { id: string }>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    type Loose = { status: number; body: { data: any; code?: string } };
    const ppr = async (path: string, init: RequestInit = {}, token = tenantB.token): Promise<Loose> =>
      (await httpJson(baseUrl, `/api/purchase-requests${path}`, init, token)) as Loose;
    const libyaDay = (offset = 0) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tripoli', year: 'numeric', month: '2-digit', day: '2-digit' }).format(
        new Date(Date.now() + offset * 86_400_000)
      );
    const reqBody = {
      item: 'صاج مجلفن 1.5 مم', quantity: 40, unit: 'لوح', city: 'مصراتة', deadline: libyaDay(7), note: 'تسليم في الورشة',
      contactName: 'م. سالم', contactPhone: '0912345678', contactWhatsapp: '0912345678', contactEmail: '',
    };
    assert.equal((await httpJson(baseUrl, '/api/public/purchase-requests', {})).status, 200, 'public list needs no sign-in');
    const seatFresh = signAuthToken({ id: `u-seat-1-${runSuffix}`, username: `seat_1_${runSuffix}`, role: 'user', tenantId: tenantB.tenant.id, permissions: {} });
    assert.equal((await ppr('', {}, seatFresh)).status, 403, 'needs the publicRequests permission');
    assert.equal((await ppr('', { method: 'POST', body: JSON.stringify({ ...reqBody, deadline: libyaDay(-1) }) })).body.code, 'DEADLINE_PASSED');
    assert.equal((await ppr('', { method: 'POST', body: JSON.stringify({ ...reqBody, deadline: libyaDay(120) }) })).body.code, 'DEADLINE_TOO_FAR');
    assert.equal(
      (await ppr('', { method: 'POST', body: JSON.stringify({ ...reqBody, contactPhone: '', contactWhatsapp: '' }) })).body.code,
      'CONTACT_REQUIRED'
    );
    const created = await ppr('', { method: 'POST', body: JSON.stringify(reqBody) });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const reqId = (created.body.data as { id: string }).id;
    const shown = (await pubList()).find((r) => r.id === reqId);
    assert.ok(shown, 'published at once');
    assert.equal(shown.buyerLabel, 'ورشة في مصراتة', 'company name hidden while its «عملاؤنا» card is hidden');
    assert.equal(shown.buyerSlug, null);
    assert.equal((shown.contact as Record<string, string>).contactPhone, '0912345678', 'direct contact shown');
    assert.ok(!/tenant_?id|created_by|source|admin_/i.test(JSON.stringify(shown)), 'no internal fields on the public card');

    // Another company can't see or touch it
    const tenantCFresh = signAuthToken(verifyAuthToken(tenantC.token) as NonNullable<ReturnType<typeof verifyAuthToken>>);
    assert.ok(!((await ppr('', {}, tenantCFresh)).body.data as Array<{ id: string }>).some((r) => r.id === reqId), 'other company does not see it');
    assert.equal((await ppr(`/${reqId}`, { method: 'PUT', body: JSON.stringify(reqBody) }, tenantCFresh)).status, 404);
    assert.equal((await ppr(`/${reqId}`, { method: 'DELETE' }, tenantCFresh)).status, 404);

    // Offers from the public form
    const offerUrl = `/api/public/purchase-requests/${reqId}/offers`;
    const offer = { supplierName: 'مورد الاختبار', supplierCompany: 'شركة التوريد', supplierPhone: '0923334444', price: 5200, note: 'التسليم خلال 3 أيام' };
    assert.equal((await httpJson(baseUrl, offerUrl, { method: 'POST', body: JSON.stringify({ ...offer, website: 'http://spam' }) })).status, 201);
    assert.equal((await ppr('/new-offers-count')).body.data.count, 0, 'hidden-field offer is dropped');
    assert.equal((await httpJson(baseUrl, offerUrl, { method: 'POST', body: JSON.stringify({ ...offer, supplierPhone: '12' }) })).status, 400);
    for (let i = 0; i < 3; i += 1) {
      assert.equal((await httpJson(baseUrl, offerUrl, { method: 'POST', body: JSON.stringify(offer) })).status, 201);
    }
    const fourth = await httpJson(baseUrl, offerUrl, { method: 'POST', body: JSON.stringify(offer) });
    assert.equal(fourth.status, 429);
    assert.equal(fourth.body.code, 'PPR_PHONE_LIMIT_REQUEST', 'per-phone limit per request');
    assert.equal((await ppr('/new-offers-count')).body.data.count, 3);
    const offers = (await ppr(`/${reqId}/offers`)).body.data as Array<{ id: string; isNew: boolean; price: number }>;
    assert.equal(offers.length, 3);
    assert.ok(offers.every((o) => o.isNew) && offers[0].price === 5200);
    assert.equal((await ppr('/new-offers-count')).body.data.count, 0, 'opening the offers marks them seen');
    assert.equal(((await ppr(`/${reqId}/offers`)).body.data as Array<{ isNew: boolean }>)[0].isNew, false);

    // Company freeze hides it; offers to it are refused; reshow brings it back
    assert.equal((await ppr(`/${reqId}`, { method: 'PUT', body: JSON.stringify({ ...reqBody, publish: false }) })).body.data.status, 'frozen');
    assert.ok(!(await pubList()).some((r) => r.id === reqId), 'frozen request hidden');
    assert.equal((await httpJson(baseUrl, offerUrl, { method: 'POST', body: JSON.stringify({ ...offer, supplierPhone: '0925556666' }) })).status, 404);
    assert.equal((await ppr(`/${reqId}`, { method: 'PUT', body: JSON.stringify({ ...reqBody, publish: true }) })).body.data.isPublic, true);

    // Platform freeze: reason required, company can't reshow until unfrozen, reason visible to the company
    const adminFreeze = (body: unknown) =>
      httpJson(baseUrl, `/api/admin/purchase-requests/${reqId}/freeze`, { method: 'POST', body: JSON.stringify(body) }, superToken);
    assert.equal((await httpJson(baseUrl, '/api/admin/purchase-requests', {}, tenantB.token)).status, 403, 'admin list is super-admin only');
    assert.ok(((await httpJson(baseUrl, '/api/admin/purchase-requests', {}, superToken)).body.data as Array<{ id: string }>).some((r) => r.id === reqId));
    assert.equal((await adminFreeze({ frozen: true, reason: '' })).body.code, 'FREEZE_REASON_REQUIRED');
    assert.equal((await adminFreeze({ frozen: true, reason: 'مخالف لشروط النشر' })).status, 200);
    assert.ok(!(await pubList()).some((r) => r.id === reqId), 'platform-frozen request hidden');
    const afterReshow = (await ppr(`/${reqId}`, { method: 'PUT', body: JSON.stringify({ ...reqBody, note: 'بعد التعديل', publish: true }) })).body.data;
    assert.equal(afterReshow.isPublic, false, 'company cannot reshow a platform-frozen request');
    assert.equal(afterReshow.adminFreezeReason, 'مخالف لشروط النشر', 'company sees the reason');
    assert.equal((await adminFreeze({ frozen: false })).status, 200);
    assert.ok((await pubList()).some((r) => r.id === reqId), 'back after the platform unfreezes it');

    // Award closes it
    const accept = await ppr(`/${reqId}/offers/${offers[0].id}/decision`, { method: 'POST', body: JSON.stringify({ decision: 'accepted' }) });
    assert.equal(accept.body.data.status, 'awarded');
    assert.ok(!(await pubList()).some((r) => r.id === reqId), 'awarded request leaves the site');
    assert.equal((await ppr(`/${reqId}`, { method: 'PUT', body: JSON.stringify(reqBody) })).body.code, 'REQUEST_AWARDED');

    // Deadline passing closes it automatically
    const exp = await ppr('', { method: 'POST', body: JSON.stringify({ ...reqBody, item: 'طلب سينتهي' }) });
    const expId = (exp.body.data as { id: string }).id;
    await ownerPool.query("UPDATE public.public_purchase_requests SET deadline = deadline - 30 WHERE id = $1", [expId]);
    assert.ok(!(await pubList()).some((r) => r.id === expId), 'expired request hidden');
    assert.equal(((await ppr('')).body.data as Array<{ id: string; status: string }>).find((r) => r.id === expId)?.status, 'closed');

    // Open-requests limit (10 open or frozen)
    for (let i = 0; i < 10; i += 1) {
      const r = await ppr('', { method: 'POST', body: JSON.stringify({ ...reqBody, item: `طلب حد ${i + 1}` }) });
      assert.equal(r.status, 201, `limit fill ${i + 1}`);
    }
    assert.equal((await ppr('', { method: 'POST', body: JSON.stringify({ ...reqBody, item: 'طلب زائد' }) })).body.code, 'ACTIVE_LIMIT_REACHED');

    // A listed «عملاؤنا» card shows the company name; a frozen company hides all its requests
    await putProfile({ ...profileBody, isListed: true });
    assert.ok((await pubList()).some((r) => r.buyerLabel === 'شركة العرض ب' && r.buyerSlug === tenantB.tenant.slug));
    await ownerPool.query("UPDATE public.tenants SET status = 'suspended' WHERE id = $1", [tenantB.tenant.id]);
    assert.ok(!(await pubList()).some((r) => r.buyerSlug === tenantB.tenant.slug || r.buyerLabel === 'ورشة في مصراتة'), 'frozen company requests hidden');
    await ownerPool.query("UPDATE public.tenants SET status = 'active' WHERE id = $1", [tenantB.tenant.id]);
    await putProfile({ ...profileBody, isListed: false });

    // Delete: company on its own, platform with a reason; audit kept
    const first = ((await ppr('')).body.data as Array<{ id: string; item: string }>).find((r) => r.item === 'طلب حد 1');
    assert.ok(first);
    assert.equal((await ppr(`/${first.id}`, { method: 'DELETE' })).status, 200);
    assert.equal(
      (await httpJson(baseUrl, `/api/admin/purchase-requests/${expId}/delete`, { method: 'POST', body: JSON.stringify({ reason: '' }) }, superToken)).body.code,
      'DELETE_REASON_REQUIRED'
    );
    assert.equal(
      (await httpJson(baseUrl, `/api/admin/purchase-requests/${expId}/delete`, { method: 'POST', body: JSON.stringify({ reason: 'حذف اختبار' }) }, superToken)).status,
      200
    );
    assert.ok(!((await ppr('')).body.data as Array<{ id: string }>).some((r) => r.id === expId || r.id === first.id), 'deleted');
    const pprAudit = await ownerPool.query<{ action_type: string }>(
      "SELECT action_type FROM public.super_admin_audit_logs WHERE action_type LIKE 'PURCHASE_REQUEST_%' AND target_tenant_id = $1",
      [tenantB.tenant.id]
    );
    const pprActions = pprAudit.rows.map((r) => r.action_type);
    for (const a of ['PURCHASE_REQUEST_FROZEN', 'PURCHASE_REQUEST_UNFROZEN', 'PURCHASE_REQUEST_DELETED']) {
      assert.ok(pprActions.includes(a), `audit ${a}`);
    }

    // 9) Prove ownerPool ALSO blocked by Append-Only trigger on UPDATE/DELETE
    await assert.rejects(() => ownerPool.query("UPDATE public.super_admin_audit_logs SET reason = 'owner_tamper'"), (err: unknown) => (err as { code?: string })?.code === '42501');
    await assert.rejects(() => ownerPool.query('DELETE FROM public.super_admin_audit_logs'), (err: unknown) => (err as { code?: string })?.code === '42501');

    console.log('[superadmin:verify] PASS: 403 RBAC, append-only 42501, CLI seeder, 409 self-lockout/seats, cross-tenant PNG/PDF preview, plan editor, password recovery links, platform users directory, user suspend/activate, company-admin suspend/delete and company freeze (sessions cut off at once), «عملاؤنا» showcase, public purchase requests, secret-free health/agents & audit verified.');
  } finally {
    server.closeAllConnections();
    await new Promise<void>((r) => server.close(() => r()));
    if (createdVoucherIds.length > 0) await ownerPool.query('DELETE FROM public.vouchers WHERE id = ANY($1::uuid[])', [createdVoucherIds]);
    if (createdTenantIds.length > 0) await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    if (createdTempSuperUid) await ownerPool.query('DELETE FROM public.users WHERE uid = $1', [createdTempSuperUid]);
    const leftovers = await ownerPool.query("SELECT COUNT(*) AS cnt FROM public.tenants WHERE name LIKE 'شركة الاختبار %'");
    assert.equal(Number(leftovers.rows[0].cnt), 0);
    console.log(`LEFTOVER_TENANTS=${Number(leftovers.rows[0].cnt)}`);
    await ownerPool.end();
    await closePool();
    closeSseHub();
  }
}

export async function verifySuperAdminCLI(): Promise<void> {
  try {
    await verifySuperAdmin();
    process.exit(0);
  } catch (err) {
    console.error('[superadmin:verify] FAILED:', err);
    process.exit(1);
  }
}
