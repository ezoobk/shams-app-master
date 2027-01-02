import assert from 'node:assert/strict';
import type { Pool } from 'pg';
import type { InventoryState } from '../src/config/inventory';
import { localDateISO, shiftLocalDate } from '../src/utils/localDate';
import { signAuthToken } from './middleware/auth';

type Row = Record<string, unknown>;
type Answer = { status: number; body: Row };

export interface StockCheckTools {
  call: (token: string, path: string, body?: unknown, method?: string) => Promise<Answer>;
  register: (tag: string, over?: Row) => Promise<{ token: string; id: string }>;
  save: (token: string, table: string, ...rows: Row[]) => Promise<Answer>;
  one: (token: string, table: string, id: string) => Promise<Row>;
  list: (token: string, table: string) => Promise<Row[]>;
  ownerPool: Pool;
  run: string;
}

/** Stages 1a and 1b: the ledger through purchases, sales, returns, counts and production, by HTTP. */
export async function verifyStock({ call, register, save, ownerPool, run }: StockCheckTools): Promise<void> {
  const c = await register('stock');
  const other = await register('other');
  const t = c.token;
  const today = localDateISO();
  const yesterday = shiftLocalDate(today, -1);

  const state = async (token = t) => (await call(token, '/inventory/state')).body.data as InventoryState;
  /** [quantity, average, value]; and the ledger must add up to them every time. */
  const stock = async (id: string) => {
    const item = (await state()).items.find((i) => i.materialId === id)!;
    const sums = await ownerPool.query(
      `SELECT s.material_id FROM public.stock_items s WHERE s.tenant_id = $1 AND (
         s.qty <> COALESCE((SELECT SUM(qty) FROM public.stock_movements m WHERE m.tenant_id = s.tenant_id AND m.material_id = s.material_id), 0)
         OR s.value <> COALESCE((SELECT SUM(value) FROM public.stock_movements m WHERE m.tenant_id = s.tenant_id AND m.material_id = s.material_id), 0)
         OR s.qty <> COALESCE((SELECT SUM(qty) FROM public.stock_balances b WHERE b.tenant_id = s.tenant_id AND b.material_id = s.material_id), 0))`,
      [c.id]
    );
    assert.deepEqual(sums.rows, [], 'balances equal the ledger');
    return [item.qty, item.avgCost == null ? null : Math.round(item.avgCost * 1000) / 1000, item.value];
  };
  const movements = async (id: string) =>
    ((await call(t, `/inventory/movements?materialId=${id}`)).body.data as { rows: Array<{ kind: string; qty: number; value: number; balance: number }> }).rows;
  const ok = (r: Answer) => assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.body));
  const invoice = (id: string, over: Row, ...items: Row[]) => ({ id, date: today, customerName: 'زبون المخزون', type: 'نهائية', items, total: 100, discount: 0, netTotal: 100, ...over });
  const sold = (materialId: string, qty: number, over: Row = {}) => ({ isMaterial: true, materialId, desc: materialId, unit: 'متر', requestedQty: qty, sellPrice: 20, ...over });
  const purchase = (id: string, over: Row, ...items: Row[]) => {
    const total = items.reduce((s, i) => s + Number(i.totalPrice), 0);
    return { id, date: today, supplierName: 'مورد المخزون', status: 'completed', items, total, discount: 0, netTotal: total, ...over };
  };
  const bought = (materialId: string, qty: number, price: number, over: Row = {}) => ({ id: `${materialId}-${qty}`, itemName: materialId, materialId, qty, unit: 'متر', unitPrice: price, totalPrice: qty * price, ...over });

  // ── Off: nothing is recorded ──
  await save(t, 'master_materials',
    { id: 'A', name: 'مادة أ', unit: 'متر', defaultPrice: 12 },
    { id: 'B', name: 'مادة ب', unit: 'متر', defaultPrice: 5 },
    { id: 'C', name: 'مادة ج', unit: 'متر', defaultPrice: 7 });
  await save(t, 'master_materials', { id: 'K', name: 'طقم', unit: 'قطعة', kind: 'kit', yieldQty: 1, components: [{ materialId: 'A', qty: 2 }, { materialId: 'B', qty: 0.5 }] });
  ok(await save(t, 'purchase_invoices', purchase('OLD', {}, bought('A', 50, 9))));
  ok(await save(t, 'purchase_invoices', purchase('DRAFT', { status: 'draft' }, bought('A', 4, 10))));
  ok(await save(t, 'work_orders', { id: 'WO-OLD', date: today, items: [{ serialNumber: 'OLD-1', desc: 'قديم', status: 'قيد التصنيع', materials: [{ id: 'm1', name: 'مادة أ', masterId: 'A', qty: 3, unit: 'متر' }] }] }));
  assert.deepEqual([(await state()).enabled, (await state()).everEnabled], [false, false]);

  // ── Activation: counted quantities, once ──
  assert.equal((await call(t, '/inventory/activate', { lines: [{ materialId: 'K', qty: 1 }] })).status, 422, 'a composite has no stock of its own');
  assert.equal((await state()).enabled, false, 'a refused activation leaves nothing');
  ok(await call(t, '/inventory/activate', { lines: [{ materialId: 'A', qty: 10, unitCost: 10 }, { materialId: 'B', qty: 0 }] }));
  assert.equal((await call(t, '/inventory/activate', { lines: [] })).status, 409);
  assert.deepEqual(await stock('A'), [10, 10, 100]);
  assert.equal((await state()).items.some((i) => i.materialId === 'C'), false, 'only the chosen materials');

  // ── Documents from before the count never move it, even when edited later ──
  ok(await save(t, 'purchase_invoices', purchase('OLD', {}, bought('A', 60, 9))));
  ok(await save(t, 'purchase_invoices', purchase('LATE', { date: yesterday }, bought('A', 7, 9))));
  assert.deepEqual(await stock('A'), [10, 10, 100]);

  // ── Purchases ──
  ok(await save(t, 'purchase_invoices', purchase('P1', { discount: 20, netTotal: 180 }, bought('A', 10, 20))));
  assert.deepEqual(await stock('A'), [20, 14, 280], 'net of the discount');
  ok(await save(t, 'purchase_invoices', purchase('P1', { discount: 20, netTotal: 180, notes: 'x' }, bought('A', 10, 20))));
  assert.deepEqual(await stock('A'), [20, 14, 280], 'saving again counts once');
  ok(await save(t, 'purchase_invoices', purchase('P1', {}, bought('A', 10, 20))));
  assert.deepEqual(await stock('A'), [20, 15, 300], 'a corrected price');
  ok(await save(t, 'purchase_invoices', purchase('DRAFT', {}, bought('A', 4, 10))));
  assert.deepEqual(await stock('A'), [24, 14.167, 340], 'a draft counts when it is finished');
  ok(await call(t, '/collection/purchase_invoices/delete', { ids: ['DRAFT'] }));
  assert.deepEqual(await stock('A'), [20, 15, 300], 'deleting takes back what it brought');
  ok(await save(t, 'purchase_invoices', purchase('EXP', {}, { id: 'e', itemName: 'نقل', qty: 1, unit: 'بند', unitPrice: 30, totalPrice: 30 })));
  const wrongUnit = await save(t, 'purchase_invoices', purchase('BAD', {}, bought('A', 1, 5, { unit: 'لوح' })));
  assert.deepEqual([wrongUnit.status, wrongUnit.body.code], [422, 'STOCK_UNIT_MISMATCH']);

  // ── Sales ──
  ok(await save(t, 'invoices', invoice('PRO', { type: 'مبدئية' }, sold('A', 5))));
  assert.deepEqual(await stock('A'), [20, 15, 300], 'a proforma moves nothing');
  ok(await save(t, 'invoices', invoice('INV1', {}, sold('A', 5), { isCustom: true, desc: 'خدمة', requestedQty: 1, sellPrice: 5 })));
  assert.deepEqual(await stock('A'), [15, 15, 225]);
  ok(await save(t, 'invoices', invoice('INV1', {}, sold('A', 3))));
  assert.deepEqual(await stock('A'), [17, 15, 255], 'an edit moves the difference');
  ok(await save(t, 'invoices', invoice('INV1', {}, sold('C', 3))));
  assert.deepEqual(await stock('A'), [20, 15, 300]);
  ok(await save(t, 'invoices', invoice('INV2', {}, sold('K', 2, { unit: 'قطعة' }))));
  assert.deepEqual([(await stock('A'))[0], (await stock('B'))[0]], [16, -1], 'a composite takes its parts');
  await save(t, 'master_materials', { id: 'K', name: 'طقم', unit: 'قطعة', kind: 'kit', yieldQty: 1, components: [{ materialId: 'A', qty: 9 }] });
  ok(await save(t, 'invoices', invoice('INV2', { notes: 'x' }, sold('K', 2, { unit: 'قطعة' }))));
  assert.deepEqual([(await stock('A'))[0], (await stock('B'))[0]], [16, -1], 'changing the composite leaves earlier sales');
  ok(await call(t, '/collection/invoices/delete', { ids: ['INV2'] }));
  assert.deepEqual([(await stock('A'))[0], (await stock('B'))[0]], [20, 0]);

  // ── Quick sale and return ──
  const customers = (await call(t, '/collection/customers')).body.data as Row[];
  assert.ok(customers.length > 0);
  const sale = { clientSaleId: `stock-sale-${run}`, lines: [{ kind: 'material', materialId: 'A', desc: 'مادة أ', unit: 'متر', qty: 25, unitPrice: 20 }], payments: [{ method: 'cash', amount: 500 }] };
  const pos = await call(t, '/pos/sales', sale);
  ok(pos);
  assert.deepEqual(await stock('A'), [-5, 15, -75], 'selling above stock is allowed');
  ok(await call(t, '/pos/sales', sale));
  assert.equal((await stock('A'))[0], -5, 'the same sale once');
  ok(await save(t, 'purchase_invoices', purchase('P2', {}, bought('A', 10, 18))));
  assert.deepEqual(await stock('A'), [5, 18, 90], 'after a negative balance the average is the new cost');
  const soldId = String(((pos.body.data as Row).invoice as Row).id);
  ok(await call(t, `/invoices/${encodeURIComponent(soldId)}/return`, { mode: 'refund' }));
  assert.deepEqual(await stock('A'), [30, 15.5, 465], 'comes back at the cost it left with');
  assert.ok((await movements('A')).some((m) => m.kind === 'sale_return' && m.qty === 25 && m.value === 375));

  // ── Counts and adjustments ──
  assert.equal((await call(t, '/inventory/adjustments', { mode: 'set', reason: ' ', lines: [{ materialId: 'A', qty: 1 }] })).status, 400);
  ok(await call(t, '/inventory/adjustments', { mode: 'set', reason: 'جرد', lines: [{ materialId: 'A', qty: 28 }] }));
  assert.deepEqual(await stock('A'), [28, 15.5, 434]);
  ok(await call(t, '/inventory/adjustments', { mode: 'add', reason: 'تالف', lines: [{ materialId: 'A', qty: -8 }] }));
  assert.deepEqual(await stock('A'), [20, 15.5, 310]);
  assert.equal((await call(t, '/inventory/adjustments', { mode: 'add', reason: 'x', lines: [{ materialId: 'C', qty: 1 }] })).status, 409, 'not followed');

  // ── Production ──
  const line = (id: string, masterId: string | null, qty: number, over: Row = {}) => ({ id, name: `بند ${id}`, masterId, qty, unit: 'متر', worksOf: 'W1', ...over });
  const order = (id: string, serial: string, mfgStatus: string | undefined, ...materials: Row[]) => ({ id, date: today, items: [{ serialNumber: serial, desc: 'منتج', status: mfgStatus ?? 'قيد التصنيع', mfgStatus, materials }] });
  type Plan = { lines: Array<{ key: string; planned: number; issued: number; pending: number; onReady: number; problem: string | null; cost: number }>; removed: Row[] };
  const plan = async (serial: string) => (await call(t, `/inventory/production/${serial}`)).body.data as Plan;
  const issue = (serial: string, ...lines: Row[]) => call(t, `/inventory/production/${serial}/issue`, { lines });
  const mats = [line('1', 'A', 10), line('2', 'A', 10), line('3', 'A', 10), line('4', 'A', 10), line('5', null, 2), line('6', 'C', 2)];
  ok(await call(t, '/inventory/adjustments', { mode: 'set', reason: 'جرد', lines: [{ materialId: 'A', qty: 100 }] }));
  ok(await save(t, 'work_orders', order('WO1', 'SN1', undefined, ...mats)));
  assert.equal((await stock('A'))[0], 100, 'an order takes nothing by itself');
  ok(await issue('SN1', { key: '2', issued: 11 }, { key: '3', issued: 7 }, { key: '4', issued: 7, later: true }));
  ok(await issue('SN1', { key: '2', issued: 11 }));
  assert.equal((await stock('A'))[0], 75);
  assert.deepEqual((await plan('SN1')).lines.map((l) => [l.onReady, l.problem]), [[10, null], [0, null], [0, null], [3, null], [0, 'unlinked'], [0, 'untracked']]);
  ok(await save(t, 'work_orders', order('WO1', 'SN1', 'جاهز', ...mats)));
  assert.equal((await stock('A'))[0], 62, 'ready issues only what was left');
  ok(await save(t, 'work_orders', order('WO1', 'SN1', 'جاهز', ...mats)));
  assert.equal((await stock('A'))[0], 62, 'once');
  ok(await save(t, 'work_orders', order('WO1', 'SN1', 'قيد التصنيع', ...mats)));
  assert.equal((await stock('A'))[0], 75, 'going back returns only what ready took');
  ok(await save(t, 'work_orders', order('WO1', 'SN1', 'جاهز', ...mats)));
  assert.equal((await stock('A'))[0], 62);
  assert.equal((await plan('SN1')).lines[0].cost, 155);
  ok(await issue('SN1', { key: '1', issued: 8 }));
  assert.equal((await stock('A'))[0], 64, 'part of it returned');
  ok(await save(t, 'invoices', invoice('INV3', {}, { serialNumber: 'SN1', desc: 'منتج', requestedQty: 1, sellPrice: 900, materials: mats })));
  assert.equal((await stock('A'))[0], 64, 'selling the product takes no materials');
  ok(await save(t, 'invoices', invoice('TECH', { type: 'إنتاجية' }, { desc: 'فني', requestedQty: 1, sellPrice: 50, materials: mats })));
  assert.equal((await stock('A'))[0], 64, 'nor does a production invoice');
  ok(await issue('SN1', { key: '5', issued: 1, materialId: 'B' }));
  assert.equal((await stock('B'))[0], -1, 'a line typed by hand takes the material chosen for it');
  ok(await save(t, 'work_orders', order('WO1', 'SN1', 'جاهز', ...mats.slice(1))));
  assert.equal((await plan('SN1')).removed.length, 1);
  ok(await call(t, '/collection/work_orders/delete', { ids: ['WO1'] }));
  assert.deepEqual([(await stock('A'))[0], (await stock('B'))[0]], [100, 0], 'an order undone gives everything back');

  // An order from before stock was switched on takes nothing by itself, only by hand.
  const oldItem = { serialNumber: 'OLD-1', desc: 'قديم', status: 'جاهز', mfgStatus: 'جاهز', materials: [{ id: 'm1', name: 'مادة أ', masterId: 'A', qty: 3, unit: 'متر' }] };
  assert.equal((await plan('OLD-1')).lines[0].onReady, 0);
  ok(await save(t, 'work_orders', { id: 'WO-OLD', date: today, items: [oldItem] }));
  assert.equal((await stock('A'))[0], 100);
  ok(await issue('OLD-1', { key: 'm1', issued: 2 }));
  assert.equal((await stock('A'))[0], 98);

  // ── Two sales of one material at the same moment ──
  const both = await Promise.all(['X1', 'X2', 'X3', 'X4'].map((id) => save(t, 'invoices', invoice(id, {}, sold('A', 10), sold('B', 1)))));
  both.forEach(ok);
  assert.deepEqual([(await stock('A'))[0], (await stock('B'))[0]], [58, -4]);

  // ── Materials ──
  ok(await save(t, 'master_materials', { id: 'N', name: 'جديدة', unit: 'متر', defaultPrice: 3 }));
  ok(await save(t, 'purchase_invoices', purchase('P3', {}, bought('N', 5, 4))));
  assert.deepEqual(await stock('N'), [5, 4, 20], 'a new material is followed at once');
  const unit = await save(t, 'master_materials', { id: 'N', name: 'جديدة', unit: 'كجم', defaultPrice: 3 });
  assert.deepEqual([unit.status, unit.body.code], [409, 'STOCKED_UNIT']);
  assert.equal((await call(t, '/collection/master_materials/delete', { ids: ['N'] })).status, 409);
  ok(await call(t, '/inventory/items/C', { tracked: true, qty: 6, unitCost: 2, reorderLevel: 10 }, 'PATCH'));
  assert.deepEqual(await stock('C'), [6, 2, 12]);
  ok(await save(t, 'invoices', invoice('INV1', {}, sold('C', 4))));
  assert.equal((await stock('C'))[0], 6, 'a sale from before it was followed stays out of it');

  // ── The ledger cannot be changed by the application ──
  const grants = await ownerPool.query(
    `SELECT has_table_privilege('shams_app', 'public.stock_movements', 'UPDATE') AS u, has_table_privilege('shams_app', 'public.stock_movements', 'DELETE') AS d`
  );
  assert.deepEqual(grants.rows[0], { u: false, d: false });

  // ── Permissions and companies ──
  const user = async (id: string, permissions: Record<string, string[]>) => {
    await ownerPool.query(
      `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, data, is_active, is_owner)
       VALUES ($1, $2, $3, $2, 'x', 'user', $4::jsonb, '{}'::jsonb, TRUE, FALSE)`,
      [c.id, id, `${id}_${run}`, JSON.stringify(permissions)]
    );
    return signAuthToken({ id, username: `${id}_${run}`, displayName: id, role: 'user', tenantId: c.id, permissions });
  };
  const seller = await user('stock_seller', { pos: ['view', 'sell'] });
  const seen = await state(seller);
  assert.equal(seen.items.length > 0 && seen.items.every((i) => !('avgCost' in i) && !('value' in i) && !('lastCost' in i)), true, 'quantities without costs');
  assert.equal((await call(seller, '/inventory/movements')).status, 403);
  assert.equal((await call(seller, '/inventory/adjustments', { mode: 'add', reason: 'x', lines: [{ materialId: 'A', qty: 1 }] })).status, 403);
  const reader = await user('stock_reader', { inventory: ['view'] });
  const rows = ((await call(reader, '/inventory/movements')).body.data as { rows: Row[] }).rows;
  assert.equal(rows.length > 0 && rows.every((r) => !('value' in r) && !('unitCost' in r)), true);
  assert.equal((await call(reader, '/inventory/settings', { enabled: false }, 'PATCH')).status, 403);
  // Whoever prices estimates sees average costs, but the company's profit needs its own permission.
  const estimator = await user('stock_estimator', { inventory: ['view'], estimates: ['view', 'create'] });
  assert.equal((await state(estimator)).items.some((i) => 'avgCost' in i), true);
  assert.equal((await call(estimator, `/inventory/report?from=${today}&to=${today}`)).status, 403);
  const hr = await user('stock_hr', { hr: ['view'] });
  assert.equal((await call(hr, '/inventory/state')).status, 403);
  const maker = await user('stock_maker', { workOrders: ['view', 'edit', 'change_status'] });
  assert.equal((await call(maker, '/inventory/production/OLD-1')).status, 200);
  assert.equal((await call(maker, '/inventory/production/OLD-1/issue', { lines: [{ key: 'm1', issued: 3 }] })).status, 403);
  assert.deepEqual([(await state(other.token)).enabled, (await call(other.token, '/inventory/production/OLD-1')).body.data], [false, { enabled: false, lines: [], removed: [] }]);

  // ── A pause and a new count ──
  ok(await call(t, '/inventory/settings', { enabled: false }, 'PATCH'));
  ok(await save(t, 'invoices', invoice('PAUSED', {}, sold('A', 9))));
  assert.equal((await state()).items.find((i) => i.materialId === 'A')?.qty, 58, 'nothing is recorded while off');
  ok(await call(t, '/inventory/activate', { lines: [{ materialId: 'A', qty: 40 }] }));
  assert.equal((await stock('A'))[0], 40);
  ok(await save(t, 'invoices', invoice('PAUSED', { notes: 'x' }, sold('A', 9))));
  assert.equal((await stock('A'))[0], 40, 'a sale made while off is in the new count');

  // ── Lost with the plan ──
  await ownerPool.query(`UPDATE public.subscriptions SET feature_overrides = '{"add":[],"remove":["estimates"]}'::jsonb WHERE tenant_id = $1`, [c.id]);
  assert.equal((await call(t, '/inventory/state')).status, 403);
}
