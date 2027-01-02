import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createServerApp } from './app';
import { loadLocalEnvIfPresent } from './db/migrate';
import { closePool, createPool } from './db/pool';
import { signAuthToken } from './middleware/auth';
import { verifyStock } from './verifyInventoryStock';
import { verifyCosting } from './verifyInventoryCosting';
import { verifyBatches } from './verifyInventoryBatches';
import { verifyWarehouses } from './verifyInventoryWarehouses';
import { closeSseHub } from './routes/eventsRoutes';

/**
 * Live verification of the inventory work (docs/design/inventory.md). Stage 0: material details and
 * categories, and purchase lines that point at a material or stay an expense.
 */
export async function verifyInventory(): Promise<void> {
  loadLocalEnvIfPresent(process.cwd());
  const migrationUrl = process.env.MIGRATION_DATABASE_URL?.trim();
  assert.ok(migrationUrl, 'MIGRATION_DATABASE_URL must be configured');
  const ownerPool = createPool(migrationUrl);
  const run = crypto.randomUUID().slice(0, 8);
  const tenantIds: string[] = [];

  // The checks register more companies than one address may in 15 minutes.
  process.env.REGISTER_RATE_LIMIT_MAX = '20';
  const app = createServerApp({ serveStatic: false });
  const server = await new Promise<ReturnType<typeof app.listen>>((r) => {
    const s = app.listen(0, '127.0.0.1', () => r(s));
  });

  try {
    const baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    const call = async (token: string, path: string, body?: unknown, method?: string) => {
      const res = await fetch(`${baseUrl}/api${path}`, {
        method: method ?? (body === undefined ? 'GET' : 'POST'),
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      return { status: res.status, body: (await res.json().catch(() => ({}))) as Record<string, unknown> };
    };
    const register = async (tag: string, over: Record<string, unknown> = {}) => {
      const reg = await call('', '/auth/register', {
        companyName: `شركة المخزون ${tag}`,
        companyNameEn: `StockCo ${tag} ${run}`,
        adminDisplayName: 'المدير',
        adminUsername: `stock_${tag}_${run}`,
        adminPassword: 'InventoryPass#2026',
        ...over,
      });
      assert.equal(reg.status, 201, JSON.stringify(reg.body));
      const data = reg.body.data as { token: string; tenant: { id: string } };
      tenantIds.push(data.tenant.id);
      return { token: data.token, id: data.tenant.id };
    };
    type Row = Record<string, unknown>;
    const save = (token: string, table: string, ...rows: Row[]) => call(token, `/collection/${table}/upsert`, rows);
    const list = async (token: string, table: string) => (await call(token, `/collection/${table}`)).body.data as Row[];
    const one = async (token: string, table: string, id: string) => (await list(token, table)).find((r) => String(r.id) === id)!;

    const a = await register('a');
    const b = await register('b');
    const steel = { id: 'M1', name: 'حديد زاوية', unit: 'متر', defaultPrice: 12 };

    // 1. Details are stored, and cleaned the way a scanner sends them
    assert.equal((await save(a.token, 'material_categories', { id: 'MC1', name: 'حديد', orderIndex: 1 })).status, 200);
    assert.equal((await save(a.token, 'master_materials', { ...steel, code: ' h-40 ', barcode: '٦٢٢١٠٠١', categoryId: 'MC1', description: 'وصف' })).status, 200);
    let material = await one(a.token, 'master_materials', 'M1');
    assert.deepEqual(
      [material.code, material.barcode, material.categoryId, material.description, material.isActive],
      ['h-40', '6221001', 'MC1', 'وصف', true]
    );

    // 2. A page opened before this version sends none of them: nothing is lost. An emptied one is emptied.
    assert.equal((await save(a.token, 'master_materials', { ...steel, defaultPrice: 13 })).status, 200);
    material = await one(a.token, 'master_materials', 'M1');
    assert.deepEqual([material.defaultPrice, material.code, material.categoryId], [13, 'h-40', 'MC1']);
    await save(a.token, 'master_materials', { ...material, description: null, isActive: false });
    material = await one(a.token, 'master_materials', 'M1');
    assert.deepEqual([material.description, material.isActive, material.code], [null, false, 'h-40']);
    await save(a.token, 'master_materials', { ...material, isActive: true });

    // 3. A code or barcode belongs to one material of the company; another company may use the same
    const taken = await save(a.token, 'master_materials', { id: 'M2', name: 'صاج', unit: 'لوح', defaultPrice: 40, code: 'H-40' });
    assert.deepEqual([taken.status, taken.body.code], [409, 'MATERIAL_CODE_TAKEN']);
    assert.match(String(taken.body.error), /حديد زاوية/);
    const twins = await save(a.token, 'master_materials', { id: 'M3', name: 'أ', barcode: '55' }, { id: 'M4', name: 'ب', barcode: '55' });
    assert.equal(twins.status, 409);
    assert.equal(await one(a.token, 'master_materials', 'M3'), undefined, 'a refused save stores nothing');
    assert.equal((await save(b.token, 'master_materials', { ...steel, code: 'h-40', barcode: '6221001' })).status, 200);
    assert.equal((await save(a.token, 'master_materials', { id: 'M2', name: 'صاج', unit: 'لوح', defaultPrice: 40, code: 'S-1' })).status, 200);

    // 4. Purchase lines: linked, an expense, and one that points at nothing
    const line = (over: Row = {}) => ({ id: 'L1', itemName: 'حديد زاوية', qty: 10, unit: 'متر', unitPrice: 11, totalPrice: 110, ...over });
    const purchase = (id: string, ...items: Row[]) => ({ id, date: '2026-01-05', supplierName: 'مورد', items, total: 110, discount: 0, netTotal: 110, status: 'completed' });
    assert.equal(
      (await save(a.token, 'purchase_invoices', purchase('P1', line({ materialId: 'M1' }), line({ id: 'L2', itemName: 'نقل' }), line({ id: 'L3', materialId: 'GONE' })))).status,
      200
    );
    const items = (await one(a.token, 'purchase_invoices', 'P1')).items as Row[];
    assert.deepEqual(items.map((i) => i.materialId ?? null), ['M1', null, null]);
    assert.deepEqual([items[0].qty, items[0].unitPrice, items[2].itemName], [10, 11, 'حديد زاوية'], 'the rest of the line stays');

    // 5. A composite is bought as its parts
    assert.equal((await save(a.token, 'master_materials', { id: 'K1', name: 'باب', kind: 'kit', unit: 'قطعة', components: [{ materialId: 'M1', qty: 5 }] })).status, 200);
    const kit = await save(a.token, 'purchase_invoices', purchase('P2', line({ materialId: 'K1' })));
    assert.deepEqual([kit.status, kit.body.code], [422, 'COMPOSITE_NOT_PURCHASABLE']);
    assert.equal(await one(a.token, 'purchase_invoices', 'P2'), undefined);

    // 6. One company never reaches the other's categories or materials
    assert.equal((await list(b.token, 'material_categories')).length, 0);
    await call(b.token, '/collection/material_categories/delete', { ids: ['MC1'] });
    assert.equal((await list(a.token, 'material_categories')).length, 1);
    await save(b.token, 'purchase_invoices', purchase('P1', line({ materialId: 'M2' })));
    assert.equal(((await one(b.token, 'purchase_invoices', 'P1')).items as Row[])[0].materialId, undefined, "another company's material is no link");

    // 7. Deleting a category keeps its materials
    assert.equal((await call(a.token, '/collection/material_categories/delete', { ids: ['MC1'] })).status, 200);
    material = await one(a.token, 'master_materials', 'M1');
    assert.deepEqual([material.categoryId, material.code], [null, 'h-40']);

    // 8. Permissions: a buyer reads the categories and changes none
    await ownerPool.query(
      `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, data, is_active, is_owner)
       VALUES ($1, 'buyer', $2, 'مشتريات', 'x', 'user', '{"purchases":["view","create"]}'::jsonb, '{}'::jsonb, TRUE, FALSE)`,
      [a.id, `stock_buyer_${run}`]
    );
    const buyer = signAuthToken({ id: 'buyer', username: `stock_buyer_${run}`, displayName: 'مشتريات', role: 'user', tenantId: a.id, permissions: { purchases: ['view', 'create'] } });
    assert.equal((await call(buyer, '/collection/material_categories')).status, 200);
    assert.equal((await save(buyer, 'material_categories', { id: 'MC9', name: 'جديد' })).status, 403);
    assert.equal((await save(buyer, 'purchase_invoices', purchase('P3', line({ materialId: 'M1' })))).status, 200);

    await verifyStock({ call, register, save, one, list, ownerPool, run });
    await verifyCosting({ call, register, save, one, list, ownerPool, run });
    await verifyWarehouses({ call, register, save, one, list, ownerPool, run });
    await verifyBatches({ call, register, save, one, list, ownerPool, run });

    console.log('[Inventory Verify] PASSED');
  } finally {
    closeSseHub();
    await new Promise<void>((r) => server.close(() => r()));
    for (const id of tenantIds) await ownerPool.query('DELETE FROM public.tenants WHERE id = $1', [id]);
    await ownerPool.end();
    await closePool();
  }
}

export async function verifyInventoryCLI(): Promise<void> {
  try {
    await verifyInventory();
  } catch (err) {
    console.error('[Inventory Verify] FAILED:', err);
    process.exitCode = 1;
  }
}
