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

/**
 * Free-form plans and what a company pays (migrations 039 + 040): create/copy/archive plans, offered
 * cycles, one-time setup fee waived on some cycles, company prices, discount codes, and the paid
 * invoice built from the receipt's breakdown. Runs against the local database only.
 */
export async function verifyPlanPricing(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL required');
  const ownerPool = createPool(migrationUrl);
  const suffix = crypto.randomUUID().replace(/-/g, '').slice(0, 8);
  const planCode = `vp-${suffix}`;
  const discount = `VP${suffix.toUpperCase()}`;
  const createdTenantIds: string[] = [];

  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });
  const superToken = signAuthToken({ id: `sa-${suffix}`, username: `super_${suffix}`, displayName: 'مدير المنصة', role: 'super_admin', tenantId: null });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const sa = (p: string, body?: unknown) =>
      httpJson(baseUrl, p, body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) }, superToken);

    // 1. Create a hidden plan: monthly + yearly, setup fee waived on yearly
    const planBody = {
      nameAr: 'باقة اختبار التسعير',
      nameEn: 'Pricing test',
      priceMonthly: 100,
      priceQuarterly: 0,
      priceSemiannual: 0,
      priceYearly: 1000,
      maxUsers: 5,
      maxEmployees: 0,
      maxDevices: 0,
      maxStorageMb: 1024,
      features: ['invoices', 'pos'],
      descriptionAr: 'للاختبار',
      badgeAr: '',
      isPublic: false,
      billingCycles: ['monthly', 'yearly'],
      setupFee: 50,
      setupFeeWaivedCycles: ['yearly'],
      sortOrder: 99,
    };
    assert.equal((await sa('/api/admin/plans', { ...planBody, code: 'Bad Code' })).status, 400);
    assert.equal((await sa('/api/admin/plans', { ...planBody, code: planCode, billingCycles: ['monthly', 'quarterly'] })).body.code, 'PLAN_PRICE_REQUIRED');
    const created = await sa('/api/admin/plans', { ...planBody, code: planCode });
    assert.equal(created.status, 200, String(created.body.error));
    assert.equal((await sa('/api/admin/plans', { ...planBody, code: planCode })).body.code, 'PLAN_CODE_TAKEN');
    const publicCodes = ((await httpJson(baseUrl, '/api/plans')).body.data as Array<{ code: string }>).map((p) => p.code);
    assert.ok(!publicCodes.includes(planCode), 'hidden plan must not be public');

    // 2. A new company: setup fee owed on monthly, waived on yearly, unsold cycle refused
    const reg = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        phone: '0912345678',
        companyName: 'شركة اختبار التسعير',
        companyNameEn: `PlanPrice ${suffix}`,
        adminDisplayName: 'مدير',
        adminUsername: `vp_${suffix}`,
        adminPassword: 'BillingPass#2026',
      }),
    });
    assert.equal(reg.status, 201, String(reg.body.error));
    const { token, tenant } = reg.body.data as { token: string; tenant: { id: string } };
    createdTenantIds.push(tenant.id);
    const quote = async (billingCycle: string, discountCode?: string) =>
      httpJson(baseUrl, '/api/subscription/quote', { method: 'POST', body: JSON.stringify({ planCode, billingCycle, discountCode }) }, token);

    assert.deepEqual(
      (({ listAmount, setupFeeAmount, total }) => ({ listAmount, setupFeeAmount, total }))((await quote('monthly')).body.data as Record<string, number>),
      { listAmount: 100, setupFeeAmount: 50, total: 150 }
    );
    assert.equal(((await quote('yearly')).body.data as { total: number }).total, 1000);
    assert.equal((await quote('quarterly')).body.code, 'CYCLE_NOT_OFFERED');

    // 3. Discount code: 10% on this plan, single use
    const code = await sa('/api/admin/discount-codes', {
      code: discount, kind: 'percent', value: 10, planCodes: [planCode], billingCycles: [], maxUses: 1, expiresAt: null, isActive: true,
    });
    assert.equal(code.status, 200, String(code.body.error));
    const discounted = (await quote('monthly', discount.toLowerCase())).body.data as { discountAmount: number; total: number };
    assert.deepEqual([discounted.discountAmount, discounted.total], [10, 140]);
    const wrongPlan = await httpJson(baseUrl, '/api/subscription/quote', { method: 'POST', body: JSON.stringify({ planCode: 'enterprise', billingCycle: 'monthly', discountCode: discount }) }, token);
    assert.equal(wrongPlan.body.code, 'DISCOUNT_CODE_INVALID');

    // 4. Receipt with the code → invoice subtotal 150 (price + setup fee), discount 10, total 140
    const up = await uploadReceiptPng(baseUrl, '/api/subscription/receipts/upload', token);
    const receipt = await httpJson(baseUrl, '/api/subscription/receipts', {
      method: 'POST',
      body: JSON.stringify({ planCode, billingCycle: 'monthly', bankName: 'مصرف الجمهورية', bankReference: `VP-${suffix}`, amount: 140, receiptStorageKey: (up.body.data as { storageKey: string }).storageKey, discountCode: discount }),
    }, token);
    assert.equal(receipt.status, 201, String(receipt.body.error));
    const r = receipt.body.data as { id: string; listAmount: number; setupFeeAmount: number; discountAmount: number };
    assert.deepEqual([r.listAmount, r.setupFeeAmount, r.discountAmount], [100, 50, 10]);
    const approved = await sa(`/api/admin/billing/receipts/${r.id}/approve`, {});
    assert.equal(approved.status, 200, String(approved.body.error));
    const inv = (approved.body.data as { invoice: { subtotal: number; discountAmount: number; totalAmount: number } }).invoice;
    assert.deepEqual([Number(inv.subtotal), Number(inv.discountAmount), Number(inv.totalAmount)], [150, 10, 140]);
    const used = await ownerPool.query<{ used_count: number }>('SELECT used_count FROM public.discount_codes WHERE code = $1', [discount]);
    assert.equal(used.rows[0].used_count, 1);
    assert.equal(((await quote('monthly')).body.data as { setupFeeAmount: number }).setupFeeAmount, 0, 'setup fee is paid once');
    assert.equal((await quote('monthly', discount)).body.code, 'DISCOUNT_CODE_INVALID', 'single-use code is spent');

    // 5. Company price (founding customer)
    const priced = await sa(`/api/admin/tenants/${tenant.id}/pricing`, { customPrices: { monthly: 80 }, note: 'عميل مؤسس' });
    assert.equal(priced.status, 200, String(priced.body.error));
    const q80 = (await quote('monthly')).body.data as { listAmount: number; planAmount: number; hasCustomPrice: boolean };
    assert.deepEqual([q80.listAmount, q80.planAmount, q80.hasCustomPrice], [80, 100, true]);

    // 6. Editing the plan: keep today's yearly price and removed modules for current subscribers
    const readPlan = async () => ((await sa('/api/admin/plans')).body.data as Array<{ code: string; updatedAt: string; isActive: boolean }>).find((p) => p.code === planCode)!;
    const edited = await sa(`/api/admin/plans/${planCode}`, {
      ...planBody, priceMonthly: 120, priceYearly: 1100, features: ['pos'],
      updatedAt: (await readPlan()).updatedAt, keepFeaturesForSubscribers: true, keepPricesForSubscribers: true,
    });
    assert.equal(edited.status, 200, String(edited.body.error));
    assert.equal(((await quote('monthly')).body.data as { listAmount: number }).listAmount, 80, 'existing company price is not overwritten');
    assert.equal(((await quote('yearly')).body.data as { listAmount: number }).listAmount, 1000, 'yearly price kept for the subscriber');
    const status = (await httpJson(baseUrl, '/api/subscription/status', {}, token)).body.data as { features: string[]; currentPlan: { code: string } | null };
    assert.ok(status.features.includes('invoices'), 'removed module stays as a company addition');
    assert.equal(status.currentPlan?.code, planCode);

    // 7. Archive: hidden from new companies, still renewable by its subscriber; the trial plan cannot be archived
    assert.equal((await sa('/api/admin/plans/enterprise/archive', { archived: true })).body.code, 'PLAN_IS_TRIAL');
    assert.equal((await sa(`/api/admin/plans/${planCode}/archive`, { archived: true })).status, 200);
    assert.equal((await readPlan()).isActive, false);
    assert.equal((await quote('monthly')).status, 200, 'subscriber can still renew an archived plan');
    const regB = await httpJson(baseUrl, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ phone: '0912345678', companyName: 'شركة ب للتسعير', companyNameEn: `PlanPriceB ${suffix}`, adminDisplayName: 'مدير ب', adminUsername: `vpb_${suffix}`, adminPassword: 'BillingPass#2026' }),
    });
    assert.equal(regB.status, 201);
    const b = regB.body.data as { token: string; tenant: { id: string } };
    createdTenantIds.push(b.tenant.id);
    const quoteB = await httpJson(baseUrl, '/api/subscription/quote', { method: 'POST', body: JSON.stringify({ planCode, billingCycle: 'monthly' }) }, b.token);
    assert.equal(quoteB.body.code, 'PLAN_NOT_FOUND');
    // Companies don't see discount codes directly
    assert.equal((await httpJson(baseUrl, '/api/admin/discount-codes', {}, b.token)).status, 403);

    console.log('[PlanPricing Verify] PASSED: create/duplicate/invalid plans, hidden plans, offered cycles, setup fee once (waived yearly), discount code scope + single use, receipt breakdown → invoice subtotal/discount/total, company price, keep price/modules for subscribers, archive (renewable by subscriber, closed to new companies, trial protected).');
  } finally {
    await new Promise<void>((r) => server.close(() => r()));
    for (const tid of createdTenantIds) {
      fs.rmSync(path.join(process.cwd(), 'storage', 'tenants', tid), { recursive: true, force: true });
    }
    if (createdTenantIds.length > 0) {
      await ownerPool.query('DELETE FROM public.tenants WHERE id = ANY($1::uuid[])', [createdTenantIds]);
    }
    await ownerPool.query('DELETE FROM public.discount_codes WHERE code = $1', [discount]);
    await ownerPool.query('DELETE FROM public.plans WHERE code = $1 AND NOT EXISTS (SELECT 1 FROM public.tenants WHERE plan = $1)', [planCode]);
    const leftover = await ownerPool.query<{ cnt: number }>('SELECT COUNT(*)::int AS cnt FROM public.plans WHERE code = $1', [planCode]);
    console.log(`LEFTOVER_PLANS=${leftover.rows[0]?.cnt ?? -1}`);
    await ownerPool.end();
    closeSseHub();
    await closePool();
  }
}

export async function verifyPlanPricingCLI(): Promise<void> {
  try {
    await verifyPlanPricing();
    process.exit(0);
  } catch (err) {
    console.error('[plans:verify] FAILED:', err);
    process.exit(1);
  }
}
