import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { signAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';
import { httpJson, uploadReceiptPng } from './verifyBillingHelpers';

interface InvoicePayload {
  id: string;
  tenantId: string;
  invoiceNumber: string;
  planCode: string;
  billingCycle: string;
  subtotal: number;
  discountAmount: number;
  totalAmount: number;
  currency: string;
  status: string;
  tenantNameSnapshot: string;
  tenantSlugSnapshot: string;
  planNameArSnapshot: string;
  paymentMethod: string;
  paymentReferenceSnapshot: string | null;
  notes: string | null;
}

/**
 * End-to-end Gate 2B verification suite (`npm run invoices-sub:verify`):
 * Tests read-only `subscription_invoices` (`42501`), atomic `SUB-YYYY-00001` generation,
 * snapshot immutability & secret-free voucher masking, super-admin approval invoice issuance,
 * strict RLS isolation (`404`), expiry alert levels, and full cleanup (`LEFTOVER_TENANTS=0`).
 */
export async function verifySubscriptionInvoices(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  const appUrl = process.env.DATABASE_URL?.trim();
  assert.ok(migrationUrl && appUrl, 'MIGRATION_DATABASE_URL & DATABASE_URL required');

  const ownerPool = createPool(migrationUrl);
  const appPool = createPool(appUrl);
  const runSuffix = crypto.randomUUID().slice(0, 8);
  const createdTenantIds: string[] = [];
  const createdVoucherIds: string[] = [];

  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    // (a) `shams_app` cannot INSERT/UPDATE/DELETE `subscription_invoices`, read counters, or issue as non-super-admin (42501)
    await assert.rejects(
      () =>
        appPool.query(
          "INSERT INTO public.subscription_invoices (tenant_id, invoice_number, plan_code, billing_cycle) VALUES (gen_random_uuid(), 'SUB-FAKE-1', 'pro', 'monthly')"
        ),
      (e: { code?: string }) => e.code === '42501'
    );
    await assert.rejects(
      () => appPool.query("UPDATE public.subscription_invoices SET status = 'void'"),
      (e: { code?: string }) => e.code === '42501'
    );
    await assert.rejects(
      () => appPool.query('DELETE FROM public.subscription_invoices'),
      (e: { code?: string }) => e.code === '42501'
    );
    await assert.rejects(
      () => appPool.query('SELECT * FROM public.subscription_invoice_counters'),
      (e: { code?: string }) => e.code === '42501'
    );
    await assert.rejects(
      () => appPool.query('SELECT * FROM public.admin_issue_subscription_invoice(gen_random_uuid())'),
      (e: { code?: string }) => e.code === '42501'
    );

    const superToken = signAuthToken({
      id: `sa-inv-${runSuffix}`,
      username: `super_inv_${runSuffix}`,
      displayName: 'مدير الفوترة',
      role: 'super_admin',
      tenantId: null,
    });

    // (b) Register Tenant A, redeem voucher -> issues SUB-YYYY-xxxxx invoice linked to receipt, snapshot immutable, no raw voucher leaked
    const regARes = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: `شركة النهر ${runSuffix}`,
        companyNameEn: `InvA ${runSuffix}`,
        adminDisplayName: 'مدير أ',
        adminUsername: `inva_${runSuffix}`,
        adminPassword: 'InvPass#2026',
      }),
    });
    assert.equal(regARes.status, 201);
    const tenantA = regARes.body.data as { token: string; tenant: { id: string; slug: string } };
    createdTenantIds.push(tenantA.tenant.id);

    const voucherRes = await httpJson(
      baseUrl,
      '/api/admin/vouchers',
      { method: 'POST', body: JSON.stringify({ planCode: 'pro', billingCycle: 'monthly', durationDays: 30, count: 1 }) },
      superToken
    );
    assert.equal(voucherRes.status, 201);
    const voucherObj = (voucherRes.body.data as Array<{ id: string; code: string }>)[0];
    createdVoucherIds.push(voucherObj.id);

    const redeemRes = await httpJson(
      baseUrl,
      '/api/subscription/vouchers/redeem',
      { method: 'POST', body: JSON.stringify({ code: voucherObj.code }) },
      tenantA.token
    );
    assert.equal(redeemRes.status, 200);
    const redeemData = redeemRes.body.data as {
      receiptId: string;
      invoiceId: string;
      invoiceNumber: string;
      invoice: InvoicePayload;
    };
    const invA = redeemData.invoice;
    // Prices are editable from the admin panel, so compare with the current ones.
    const proPrice = Number((await ownerPool.query<{ price: string }>("SELECT price_monthly AS price FROM public.plans WHERE code = 'pro'")).rows[0].price);
    const enterprisePrice = Number((await ownerPool.query<{ price: string }>("SELECT price_monthly AS price FROM public.plans WHERE code = 'enterprise'")).rows[0].price);
    assert.ok(invA && /^SUB-\d{4}-\d{5}$/.test(invA.invoiceNumber));
    assert.equal(invA.id, redeemData.invoiceId);
    assert.equal(invA.status, 'paid');
    assert.equal(invA.totalAmount, proPrice);
    assert.equal(invA.currency, 'د.ل');
    assert.equal(invA.tenantNameSnapshot, `شركة النهر ${runSuffix}`);
    assert.equal(invA.paymentMethod, 'voucher');

    // Verify receipt links directly to invoice and NO raw voucher code exists anywhere in DB rows
    const rawCompactCode = voucherObj.code.replace(/-/g, '');
    const receiptCheckRes = await ownerPool.query<{ subscription_invoice_id: string; notes: string }>(
      'SELECT subscription_invoice_id, notes FROM public.payment_receipts WHERE id = $1',
      [redeemData.receiptId]
    );
    assert.equal(receiptCheckRes.rows[0]?.subscription_invoice_id, invA.id);
    assert.ok(!receiptCheckRes.rows[0]?.notes?.includes(voucherObj.code));
    assert.ok(!(invA.paymentReferenceSnapshot || '').includes(voucherObj.code));
    assert.ok(!(invA.paymentReferenceSnapshot || '').includes(rawCompactCode));

    // Snapshot immutability: change tenant name in `tenants`; existing invoice snapshot stays untouched
    await ownerPool.query('UPDATE public.tenants SET name = $1 WHERE id = $2', [`اسم محدث لاحقاً ${runSuffix}`, tenantA.tenant.id]);
    const invAFetched = await httpJson(baseUrl, `/api/subscription/invoices/${invA.id}`, {}, tenantA.token);
    assert.equal(invAFetched.status, 200);
    assert.equal((invAFetched.body.data as InvoicePayload).tenantNameSnapshot, `شركة النهر ${runSuffix}`);

    // (c) Register Tenant B, approve bank receipt -> atomically issues next sequential invoice number
    const regBRes = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: `مصنع الشرق ${runSuffix}`,
        companyNameEn: `InvB ${runSuffix}`,
        adminDisplayName: 'مدير ب',
        adminUsername: `invb_${runSuffix}`,
        adminPassword: 'InvPass#2026',
      }),
    });
    assert.equal(regBRes.status, 201);
    const tenantB = regBRes.body.data as { token: string; tenant: { id: string } };
    createdTenantIds.push(tenantB.tenant.id);

    const upRes = await uploadReceiptPng(baseUrl, '/api/subscription/receipts/upload', tenantB.token);
    assert.equal(upRes.status, 200);
    const storageKeyB = (upRes.body.data as { storageKey: string }).storageKey;

    const bankRefB = `INVREF-${runSuffix}`;
    const subReceiptRes = await httpJson(
      baseUrl,
      '/api/subscription/receipts',
      {
        method: 'POST',
        body: JSON.stringify({
          planCode: 'enterprise',
          billingCycle: 'monthly',
          bankName: 'مصرف الجمهورية',
          bankReference: bankRefB,
          amount: enterprisePrice,
          receiptStorageKey: storageKeyB,
        }),
      },
      tenantB.token
    );
    assert.equal(subReceiptRes.status, 201);
    const receiptBId = (subReceiptRes.body.data as { id: string }).id;

    const approveBRes = await httpJson(
      baseUrl,
      `/api/admin/billing/receipts/${receiptBId}/approve`,
      { method: 'POST' },
      superToken
    );
    assert.equal(approveBRes.status, 200);
    const approveData = approveBRes.body.data as { status: string; subscriptionInvoiceId: string; invoice: InvoicePayload };
    const invB = approveData.invoice;
    assert.equal(approveData.status, 'approved');
    assert.equal(approveData.subscriptionInvoiceId, invB.id);
    assert.ok(/^SUB-\d{4}-\d{5}$/.test(invB.invoiceNumber));
    const seqA = Number.parseInt(invA.invoiceNumber.slice(-5), 10);
    const seqB = Number.parseInt(invB.invoiceNumber.slice(-5), 10);
    assert.equal(seqB, seqA + 1, 'Bank receipt approval invoice sequence must increment atomically');
    assert.equal(invB.totalAmount, enterprisePrice);
    assert.ok((invB.paymentReferenceSnapshot || '').includes(bankRefB));

    // (d) Cross-tenant RLS isolation on /api/subscription/invoices & /:id (404)
    const listARes = await httpJson(baseUrl, '/api/subscription/invoices', {}, tenantA.token);
    const listBRes = await httpJson(baseUrl, '/api/subscription/invoices', {}, tenantB.token);
    assert.equal(listARes.status, 200);
    assert.equal(listBRes.status, 200);
    assert.equal((listARes.body.data as InvoicePayload[]).length, 1);
    assert.equal((listBRes.body.data as InvoicePayload[]).length, 1);
    assert.equal((await httpJson(baseUrl, `/api/subscription/invoices/${invB.id}`, {}, tenantA.token)).status, 404);
    assert.equal((await httpJson(baseUrl, `/api/subscription/invoices/${invA.id}`, {}, tenantB.token)).status, 404);

    // (e) Expiry alerts precision: trial <= 3 days, active <= 7 days, open active (`current_period_end IS NULL` + `shams`), expired
    await ownerPool.query(
      "UPDATE public.subscriptions SET status = 'trial', trial_ends_at = NOW() + INTERVAL '2 days', current_period_end = NOW() + INTERVAL '2 days' WHERE tenant_id = $1",
      [tenantA.tenant.id]
    );
    const trialSoon = (await httpJson(baseUrl, '/api/subscription/status', {}, tenantA.token)).body.data as {
      daysRemaining: number | null;
      expiryAlertLevel: string;
      isReadOnly: boolean;
    };
    assert.equal(trialSoon.isReadOnly, false);
    assert.equal(trialSoon.expiryAlertLevel, 'expiring_soon');
    assert.ok(trialSoon.daysRemaining !== null && trialSoon.daysRemaining <= 3);

    await ownerPool.query(
      "UPDATE public.subscriptions SET status = 'active', current_period_end = NOW() + INTERVAL '5 days' WHERE tenant_id = $1",
      [tenantB.tenant.id]
    );
    const paidSoon = (await httpJson(baseUrl, '/api/subscription/status', {}, tenantB.token)).body.data as {
      daysRemaining: number | null;
      expiryAlertLevel: string;
      isReadOnly: boolean;
    };
    assert.equal(paidSoon.isReadOnly, false);
    assert.equal(paidSoon.expiryAlertLevel, 'expiring_soon');
    assert.ok(paidSoon.daysRemaining !== null && paidSoon.daysRemaining <= 7);

    // Open active account (`current_period_end IS NULL` -> daysRemaining = null, expiryAlertLevel = 'none')
    await ownerPool.query(
      "UPDATE public.subscriptions SET status = 'active', current_period_end = NULL WHERE tenant_id = $1",
      [tenantB.tenant.id]
    );
    const openActive = (await httpJson(baseUrl, '/api/subscription/status', {}, tenantB.token)).body.data as {
      daysRemaining: number | null;
      expiryAlertLevel: string;
      expiryAlertMessage: string | null;
    };
    assert.equal(openActive.daysRemaining, null);
    assert.equal(openActive.expiryAlertLevel, 'none');
    assert.equal(openActive.expiryAlertMessage, null);

    // Also verify factory `shams` tenant health reports `expiryAlertLevel === 'none'`
    const shamsRow = await ownerPool.query<{ id: string }>("SELECT id FROM public.tenants WHERE slug = 'shams' LIMIT 1");
    if (shamsRow.rows[0]?.id) {
      const shamsToken = signAuthToken({ id: 'admin-root', username: 'admin', displayName: 'admin', role: 'admin', tenantId: shamsRow.rows[0].id });
      const shamsStatus = (await httpJson(baseUrl, '/api/subscription/status', {}, shamsToken)).body.data as { expiryAlertLevel: string; isReadOnly: boolean };
      assert.equal(shamsStatus.expiryAlertLevel, 'none');
      assert.equal(shamsStatus.isReadOnly, false);
    }

    // Expired trial -> 'expired' & readOnly
    await ownerPool.query(
      "UPDATE public.subscriptions SET status = 'trial', trial_ends_at = NOW() - INTERVAL '1 day', current_period_end = NOW() - INTERVAL '1 day' WHERE tenant_id = $1",
      [tenantA.tenant.id]
    );
    const expiredCheck = (await httpJson(baseUrl, '/api/subscription/status', {}, tenantA.token)).body.data as {
      daysRemaining: number | null;
      expiryAlertLevel: string;
      isReadOnly: boolean;
    };
    assert.equal(expiredCheck.isReadOnly, true);
    assert.equal(expiredCheck.expiryAlertLevel, 'expired');
    assert.equal(expiredCheck.daysRemaining, 0);

    console.log(
      `[InvoicesSub Verify] PASSED: 42501 read-only enforcement, atomic ${invA.invoiceNumber}->${invB.invoiceNumber}, snapshot immutability, secret-free vouchers, 404 RLS isolation, and expiry alerts verified.`
    );
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    for (const tid of createdTenantIds) {
      fs.rmSync(path.join(process.cwd(), 'storage', 'tenants', tid), { recursive: true, force: true });
    }
    if (createdVoucherIds.length > 0) {
      await ownerPool.query('DELETE FROM public.vouchers WHERE id = ANY($1::uuid[])', [createdVoucherIds]);
    }
    if (createdTenantIds.length > 0) {
      await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    }
    const leftover = await ownerPool.query<{ cnt: number }>("SELECT COUNT(*)::int AS cnt FROM public.tenants WHERE slug LIKE 'inva-%' OR slug LIKE 'invb-%'");
    console.log(`LEFTOVER_TENANTS=${leftover.rows[0]?.cnt ?? -1}`);
    assert.equal(leftover.rows[0]?.cnt ?? -1, 0);
    await ownerPool.end();
    await appPool.end();
    closeSseHub();
    await closePool();
  }
}

export async function verifySubscriptionInvoicesCLI(): Promise<void> {
  try {
    await verifySubscriptionInvoices();
    process.exit(0);
  } catch (err) {
    console.error('[InvoicesSub Verify] FAILED:', err);
    process.exit(1);
  }
}
