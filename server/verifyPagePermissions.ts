import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { templatePermissions } from '../src/config/userRoleTemplates';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { signAuthToken } from './middleware/auth';
import { closeSseHub } from './routes/eventsRoutes';

/**
 * Live verification that page permissions hold on direct requests, not only in the menu: a sales user
 * cannot touch suppliers, purchases, HR, settings or the backup export, and still finishes their own work.
 */
export async function verifyPagePermissions(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL must be configured');
  const ownerPool = createPool(migrationUrl);
  const run = crypto.randomUUID().slice(0, 8);
  let tenantId = '';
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
    const call = async (token: string, path: string, body?: unknown) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetch(`${baseUrl}/api${path}`, {
        method: body === undefined ? 'GET' : 'POST',
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
    };

    const reg = await call('', '/auth/register', {
      phone: '0912345678',
      companyName: 'شركة الصلاحيات',
      companyNameEn: `PermCo ${run}`,
      adminDisplayName: 'المدير',
      adminUsername: `perm_${run}`,
      adminPassword: 'PermissionsPass#2026',
    });
    assert.equal(reg.status, 201, JSON.stringify(reg.body));
    const data = reg.body.data as { token: string; tenant: { id: string } };
    const admin = data.token;
    tenantId = data.tenant.id;
    // Every module on, so a refusal below comes from the page permission and not from the plan.
    await ownerPool.query("UPDATE public.subscriptions SET plan_code = 'enterprise' WHERE tenant_id = $1", [tenantId]);
    await ownerPool.query("UPDATE public.tenants SET plan = 'enterprise' WHERE id = $1", [tenantId]);

    const addUser = async (id: string, permissions: Record<string, string[]>) => {
      await ownerPool.query(
        `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, data, is_active, is_owner)
         VALUES ($1, $2, $3, $2, 'x', 'user', $4::jsonb, '{}'::jsonb, TRUE, FALSE)`,
        [tenantId, id, `${id}_${run}`, JSON.stringify(permissions)]
      );
      return signAuthToken({ id, username: `${id}_${run}`, displayName: id, role: 'user', tenantId, permissions });
    };
    const sales = await addUser('sales', templatePermissions('sales'));
    const cashier = await addUser('cashier', templatePermissions('cashier'));
    const opener = await addUser('opener', { dashboard: ['view'] });
    const buyer = await addUser('buyer', { purchases: ['view', 'create'] });

    const upsert = (token: string, table: string, ...rows: unknown[]) => call(token, `/collection/${table}/upsert`, rows);
    const remove = (token: string, table: string, ...ids: string[]) => call(token, `/collection/${table}/delete`, { ids });
    const read = async (token: string, table: string) => (await call(token, `/collection/${table}`)).status;
    const denied = (r: { status: number; body: Record<string, unknown> }) => r.status === 403 && r.body.code === 'PERMISSION_DENIED';

    assert.equal((await upsert(admin, 'suppliers', { id: 'S1', name: 'مورد' })).status, 200);
    assert.equal((await upsert(admin, 'customers', { id: 'C1', name: 'عميل' })).status, 200);
    assert.equal((await upsert(admin, 'work_orders', { id: 'WO1', date: '2026-01-05', items: [{ serialNumber: 'SN1', desc: 'منتج', status: 'جاهز' }] })).status, 200);

    // 1. The case found in testing: suppliers are hidden from sales
    check(denied(await upsert(sales, 'suppliers', { id: 'S2', name: 'مورد جديد' })), 'sales cannot add a supplier');
    check(denied(await upsert(sales, 'suppliers', { id: 'S1', name: 'اسم آخر' })), 'sales cannot rename a supplier');
    check(denied(await remove(sales, 'suppliers', 'S1')), 'sales cannot delete a supplier');
    const left = await ownerPool.query('SELECT name FROM public.suppliers WHERE tenant_id = $1', [tenantId]);
    check(left.rowCount === 1 && left.rows[0].name === 'مورد', 'the supplier is untouched');

    // 2. Other closed pages
    for (const table of ['hr_employees', 'hr_payroll_records', 'audit_logs', 'users']) {
      check((await read(sales, table)) === 403, `sales cannot read ${table}`);
    }
    for (const [table, row] of [
      ['purchase_invoices', { id: 'P1', date: '2026-01-05' }],
      ['hr_employees', { id: 'E1', name: 'موظف' }],
      ['master_items', { id: 'I1', name: 'بند' }],
      ['pos_layouts', { id: 'L1', name: 'لوحة' }],
    ] as const) {
      const expected = table === 'master_items' ? 200 : 403;
      check((await upsert(sales, table, row)).status === expected, `sales writing ${table} answers ${expected}`);
    }
    check(denied(await remove(sales, 'customers', 'C1')), 'sales cannot delete a customer');
    check(denied(await remove(sales, 'work_orders', 'WO1')), 'sales cannot delete a work order');
    check(denied(await call(sales, '/store/shams_hr_settings')), 'sales cannot read HR settings');
    check(denied(await call(sales, '/backups/export')), 'sales cannot export the company data');
    check(denied(await call(sales, '/payroll/calculate-period', { yearMonth: '2026-01' })), 'sales cannot compute payroll');
    check(denied(await call(sales, '/attendance/analyze-day', { date: '2026-01-05' })), 'sales cannot read attendance');
    check(denied(await call(sales, '/jobs/reports', { category: 'hr_payroll_monthly' })), 'sales cannot export payroll');

    // 3. Company settings: a printing user changes the page scale and nothing else
    assert.equal((await call(admin, '/store/shams_appSettings', { companyNameAr: 'الاسم', printScale: 90 })).status, 200);
    check((await call(sales, '/store/shams_appSettings', { companyNameAr: 'اسم آخر', printScale: 80 })).status === 200, 'sales saves the print scale');
    const settings = (await call(admin, '/store/shams_appSettings')).body.data as { companyNameAr: string; printScale: number };
    check(settings.companyNameAr === 'الاسم' && settings.printScale === 80, 'the company name stays as it was');

    // 4. Their own work still goes through
    check((await upsert(sales, 'estimates', { id: 'EST1', desc: 'تقدير', materials: [] })).status === 200, 'sales saves an estimate');
    check((await upsert(sales, 'customers', { id: 'C2', name: 'عميل جديد' })).status === 200, 'sales adds a customer');
    check((await upsert(sales, 'invoices', { id: 'INV1', date: '2026-01-05', customerId: 'C1', customerName: 'عميل', type: 'نهائية', items: [{ desc: 'منتج', serialNumber: 'SN1' }], total: 10, netTotal: 10 })).status === 200, 'sales issues an invoice');
    check((await upsert(sales, 'work_orders', { id: 'WO1', date: '2026-01-05', items: [{ serialNumber: 'SN1', desc: 'منتج', status: 'مباع' }] })).status === 200, 'the sold product is marked on its work order');
    check(denied(await upsert(sales, 'work_orders', { id: 'WO2', date: '2026-01-05', items: [] })), 'sales cannot create a work order');
    for (const table of ['customers', 'estimates', 'invoices', 'work_orders', 'master_materials', 'works_of']) {
      check((await read(sales, table)) === 200, `sales reads ${table}`);
    }

    // 5. The log is written by everyone and rewritten by nobody
    const entry = (title: string) => ({ id: 'A1', timestamp: '2026-01-05T10:00:00.000Z', userId: 'sales', actionType: 'create', entityType: 'x', title });
    check((await upsert(sales, 'audit_logs', entry('الأصل'))).status === 200, 'sales adds a log entry');
    await upsert(sales, 'audit_logs', entry('معدّل'), { ...entry('ثانٍ'), id: 'A2' });
    const logs = await ownerPool.query<{ id: string; title: string }>("SELECT id, data->>'title' AS title FROM public.audit_logs WHERE tenant_id = $1 AND id IN ($2, $3) ORDER BY id", [tenantId, 'A1', 'A2']);
    check(logs.rows.length === 2 && logs.rows[0].title === 'الأصل', 'an entry already written stays as it was');

    // Costs and salaries: whoever reads the documents for another page does not receive them, and saving loses none
    const clerk = await addUser('clerk', { invoices: ['view', 'create', 'edit', 'delete', 'print'] });
    const counter = await addUser('counter', { dashboard: ['view', 'view_stats', 'view_wo_movements', 'view_hr_card', 'view_hr_shortcuts'] });
    const part = (over: Record<string, unknown> = {}) => ({ id: 1, name: 'صاج', qty: 2, price: 71, isVisible: true, ...over });
    const product = { estimateId: 'EC1', desc: 'كرفان', serialNumber: 'SNC', status: 'جاهز', mfgStatus: 'جاهز', sellPrice: 900, totalCost: 717, profitPercentage: 26, materials: [part()] };
    assert.equal((await upsert(admin, 'estimates', { id: 'EC1', desc: 'كرفان', sellPrice: 900, totalCost: 717, profitPercentage: 26, materials: [part()] })).status, 200);
    assert.equal((await upsert(admin, 'work_orders', { id: 'WOC', date: '2026-01-05', items: [product] })).status, 200);
    assert.equal((await upsert(admin, 'invoices', { id: 'INVC', date: '2026-01-05', customerId: 'C1', customerName: 'عميل', type: 'مبدئية', items: [{ ...product, serialNumber: undefined, id: 'EC1' }], total: 900, netTotal: 900 })).status, 200);
    assert.equal((await upsert(admin, 'hr_employees', { id: 'E1', name: 'موظف', salaryType: 'monthly', basicSalary: 7177, isActive: true })).status, 200);
    assert.equal((await upsert(admin, 'hr_transactions', { id: 'T1', employeeId: 'E1', type: 'advance', amount: 7178, date: '2026-01-05', status: 'pending' })).status, 200);
    const rows = async (token: string, table: string) => (await call(token, `/collection/${table}`)).body.data as Array<Record<string, unknown>>;
    const COSTS = /totalCost|profit|"price"/;
    for (const table of ['estimates', 'work_orders', 'invoices']) {
      for (const [name, token] of [['an invoice clerk', clerk], ...(table === 'invoices' ? [] : [['a dashboard reader', counter]])] as const) {
        const got = await rows(token, table);
        check(got.length > 0 && !COSTS.test(JSON.stringify(got)), `${name} reads ${table} without costs`);
      }
      check(COSTS.test(JSON.stringify(await rows(sales, table))), `whoever has the estimates page still sees costs in ${table}`);
    }
    const seen = (await rows(clerk, 'work_orders')).find((w) => w.id === 'WOC') as { items: Array<Record<string, unknown>> };
    check(seen.items[0].sellPrice === 900 && (seen.items[0].materials as Array<{ name: string }>)[0].name === 'صاج', 'the sale price and the parts to print stay');
    check(!COSTS.test(JSON.stringify((await call(clerk, '/work_orders/WOC')).body)), 'nor in a single work order');
    const one = (table: string, id: string) => ownerPool.query(`SELECT items FROM public.${table} WHERE tenant_id = $1 AND id = $2`, [tenantId, id]).then((r) => r.rows[0].items[0]);
    const kept = (l: { totalCost: number; profitPercentage: number; materials: Array<{ price: number }> }) => l.totalCost === 717 && l.profitPercentage === 26 && l.materials[0].price === 71;
    check((await upsert(clerk, 'work_orders', { ...seen, items: [{ ...seen.items[0], status: 'مباع' }] })).status === 200, 'the clerk marks the product as sold');
    const sold = await one('work_orders', 'WOC');
    check(sold.status === 'مباع' && kept(sold), 'and its cost stays on the work order');
    const quote = (await rows(clerk, 'invoices')).find((i) => i.id === 'INVC') as { items: Array<Record<string, unknown>> };
    await upsert(clerk, 'invoices', { ...quote, notes: 'تعديل' });
    check(kept(await one('invoices', 'INVC')), 'an edited invoice keeps its costs');
    await upsert(clerk, 'invoices', { ...quote, id: 'INVD', type: 'نهائية', items: [seen.items[0]] });
    check(kept(await one('invoices', 'INVD')), 'a new invoice takes them from the work order');
    await upsert(clerk, 'invoices', { ...quote, id: 'INVE', items: [{ ...quote.items[0], totalCost: 1 }] });
    check(kept(await one('invoices', 'INVE')), 'or from the estimate, not from what the clerk sent');
    // A technician's invoice carries material prices without a total cost
    await upsert(admin, 'invoices', { ...quote, id: 'INVT', type: 'إنتاجية', items: [{ desc: 'لحام', serialNumber: 'SNC', sellPrice: 40, materials: [part({ price: 33 })] }] });
    await upsert(clerk, 'invoices', (await rows(clerk, 'invoices')).find((i) => i.id === 'INVT'));
    const work = await one('invoices', 'INVT');
    check(work.materials[0].price === 33 && work.totalCost === undefined, 'a document keeps exactly the costs it had');
    await upsert(admin, 'work_orders', seen);
    check(kept(await one('work_orders', 'WOC')), 'a manager undoing the clerk’s change loses no cost');

    const SALARIES = /basicSalary|7177|7178|hourlyRate/;
    for (const table of ['hr_employees', 'hr_transactions']) {
      const got = await rows(counter, table);
      check(got.length === 1 && !SALARIES.test(JSON.stringify(got)), `the dashboard's HR card gets ${table} without salaries`);
      check(SALARIES.test(JSON.stringify(await rows(admin, table))), `a manager gets ${table} whole`);
    }
    const day = await call(counter, '/attendance/analyze-day', { date: '2026-01-05' });
    check(day.status === 200 && JSON.stringify(day.body).includes('موظف') && !SALARIES.test(JSON.stringify(day.body)), "nor in the day's attendance");

    // 6. Other roles
    check((await upsert(buyer, 'suppliers', { id: 'S3', name: 'مورد من المشتريات' })).status === 200, 'purchasing adds a supplier from a purchase');
    check(denied(await remove(buyer, 'suppliers', 'S3')), 'purchasing cannot delete a supplier');
    check(denied(await upsert(cashier, 'invoices', { id: 'INV9', date: '2026-01-05', type: 'نهائية', items: [] })), 'a cashier cannot write an invoice directly');
    for (const table of ['estimates', 'purchase_invoices', 'hr_employees', 'hr_payroll_records', 'audit_logs', 'suppliers', 'letters']) {
      check((await read(cashier, table)) === 403, `a cashier cannot read ${table}`);
      check((await read(opener, table)) === 403, `opening the dashboard alone does not give ${table}`);
    }
    assert.equal((await upsert(admin, 'work_orders', { id: 'WO3', date: '2026-01-06', customerName: 'زبون سري', items: [{ serialNumber: 'SN3', desc: 'باب', status: 'جاهز', sellPrice: 75, totalCost: 41, profitPercentage: 83 }] })).status, 200);
    const rowsOf = async (token: string, path: string) => JSON.stringify((await call(token, path)).body);
    for (const path of ['/collection/work_orders', '/collection/work_orders?page=1&limit=50', '/work_orders/WO3']) {
      const seen = await rowsOf(cashier, path);
      check(seen.includes('SN3') && seen.includes('"sellPrice":75'), `a cashier finds the ready product (${path})`);
      check(!/totalCost|profit|زبون سري|materials/i.test(seen), `without its cost, profit or customer (${path})`);
    }
    const seenInvoices = await rowsOf(cashier, '/collection/invoices');
    check(seenInvoices.includes('SN1') && !/total|paid|customer/i.test(seenInvoices.replace(/^.*?"data":/, '')), 'a cashier gets sold serial numbers without invoice amounts');
    check((await rowsOf(admin, '/collection/work_orders')).includes('"totalCost":41'), 'the manager still reads the cost');
    check((await read(cashier, 'pos_layouts')) === 200, 'a cashier reads the quick sale layouts');

    // 7. A change of permissions counts at once, with the same session
    await ownerPool.query("UPDATE public.users SET permissions = permissions || '{\"suppliers\":[\"view\",\"create\"]}'::jsonb WHERE tenant_id = $1 AND id = 'sales'", [tenantId]);
    check((await upsert(sales, 'suppliers', { id: 'S4', name: 'بعد المنح' })).status === 200, 'a page opened by the manager works without signing in again');
    await ownerPool.query("UPDATE public.users SET permissions = '{}'::jsonb WHERE tenant_id = $1 AND id = 'sales'", [tenantId]);
    check((await read(sales, 'customers')) === 403, 'a page closed by the manager closes at once');

    assert.deepEqual(problems, [], 'page permissions');
    console.log('[Page Permissions Verify] PASSED');
  } finally {
    closeSseHub();
    await new Promise<void>((r) => server.close(() => r()));
    if (tenantId) await ownerPool.query('DELETE FROM public.tenants WHERE id = $1', [tenantId]);
    await ownerPool.end();
    await closePool();
  }
}

export async function verifyPagePermissionsCLI(): Promise<void> {
  try {
    await verifyPagePermissions();
  } catch (err) {
    console.error('[Page Permissions Verify] FAILED:', err);
    process.exitCode = 1;
  }
}
