import assert from 'node:assert/strict';
import type { InventoryState, StockAssembly, StockTransfer } from '../src/config/inventory';
import { localDateISO } from '../src/utils/localDate';
import { signAuthToken } from './middleware/auth';
import type { StockCheckTools } from './verifyInventoryStock';

type Row = Record<string, unknown>;

/** Stage 3: several warehouses, transfers, and semi-finished materials, by HTTP. */
export async function verifyWarehouses({ call, register, save, one, ownerPool, run }: StockCheckTools): Promise<void> {
  const c = await register('houses');
  const t = c.token;
  const today = localDateISO();
  const ok = (r: { status: number; body: Row }) => {
    assert.ok(r.status === 200 || r.status === 201, JSON.stringify(r.body));
    return r.body.data as Row;
  };
  const refused = (r: { status: number; body: Row }, status: number, code: string) => assert.deepEqual([r.status, r.body.code], [status, code]);
  const state = async () => (await call(t, '/inventory/state')).body.data as InventoryState;
  /** [average, quantity in each warehouse]; the ledger must add up to them, per warehouse too. */
  const stock = async (id: string) => {
    const sums = await ownerPool.query(
      `SELECT s.material_id FROM public.stock_items s WHERE s.tenant_id = $1 AND (
         s.qty <> COALESCE((SELECT SUM(qty) FROM public.stock_movements m WHERE m.tenant_id = s.tenant_id AND m.material_id = s.material_id), 0)
         OR s.value <> COALESCE((SELECT SUM(value) FROM public.stock_movements m WHERE m.tenant_id = s.tenant_id AND m.material_id = s.material_id), 0)
         OR s.qty <> COALESCE((SELECT SUM(qty) FROM public.stock_balances b WHERE b.tenant_id = s.tenant_id AND b.material_id = s.material_id), 0)
         OR EXISTS (SELECT 1 FROM public.stock_balances b WHERE b.tenant_id = s.tenant_id AND b.material_id = s.material_id AND b.qty <>
              (SELECT COALESCE(SUM(m.qty), 0) FROM public.stock_movements m WHERE m.tenant_id = b.tenant_id AND m.material_id = b.material_id AND m.warehouse_id = b.warehouse_id)))`,
      [c.id]
    );
    assert.deepEqual(sums.rows, [], 'balances equal the ledger');
    const item = (await state()).items.find((i) => i.materialId === id)!;
    return [item.avgCost == null ? null : Math.round(item.avgCost * 1000) / 1000, item.byWarehouse];
  };
  const purchase = (id: string, qty: number, price: number, over: Row = {}) => ({
    id, date: today, supplierName: 'مورد', status: 'completed', total: qty * price, discount: 0, netTotal: qty * price,
    items: [{ id: 'a', itemName: 'أ', materialId: 'A', qty, unit: 'متر', unitPrice: price, totalPrice: qty * price }], ...over,
  });
  const invoice = (id: string, qty: number, over: Row = {}) => ({
    id, date: today, customerName: 'ز', type: 'نهائية', total: 1, netTotal: 1, discount: 0,
    items: [{ isMaterial: true, materialId: 'A', desc: 'أ', unit: 'متر', requestedQty: qty, sellPrice: 10 }], ...over,
  });

  ok(await save(t, 'master_materials',
    { id: 'A', name: 'أ', unit: 'متر', defaultPrice: 10 },
    { id: 'B', name: 'ب', unit: 'قطعة', defaultPrice: 2 },
    { id: 'H', name: 'أجرة', unit: 'ساعة', defaultPrice: 5 }));
  refused(await call(t, '/inventory/warehouses', { name: 'الورشة' }), 409, 'INVENTORY_OFF');
  ok(await call(t, '/inventory/activate', { lines: [{ materialId: 'A', qty: 20, unitCost: 10 }, { materialId: 'B', qty: 100, unitCost: 2 }] }));

  // ── Warehouses ──
  const shop = String(ok(await call(t, '/inventory/warehouses', { name: 'الورشة' })).id);
  refused(await call(t, '/inventory/warehouses', { name: ' الورشة ' }), 409, 'WAREHOUSE_NAME_TAKEN');
  assert.equal((await call(t, '/inventory/warehouses', { name: '  ' })).status, 400);
  assert.deepEqual((await state()).warehouses.map((w) => [w.name, w.isDefault, w.isActive]), [['المخزن الرئيسي', true, true], ['الورشة', false, true]]);
  const main = (await state()).warehouses[0].id;

  // ── Transfers: neither the average nor the value changes ──
  refused(await call(t, '/inventory/transfers', { from: main, to: shop, lines: [{ materialId: 'A', qty: 21 }] }), 409, 'TRANSFER_ABOVE_STOCK');
  refused(await call(t, '/inventory/transfers', { from: main, to: main, lines: [{ materialId: 'A', qty: 1 }] }), 422, 'SAME_WAREHOUSE');
  refused(await call(t, '/inventory/transfers', { from: main, to: 'X', lines: [{ materialId: 'A', qty: 1 }] }), 422, 'WAREHOUSE_NOT_FOUND');
  refused(await call(t, '/inventory/transfers', { from: main, to: shop, lines: [{ materialId: 'A', qty: 0 }] }), 422, 'NOTHING_TO_TRANSFER');
  ok(await call(t, '/inventory/transfers', { from: main, to: shop, note: 'للعمل', lines: [{ materialId: 'A', qty: 5 }, { materialId: 'A', qty: 3 }] }));
  assert.deepEqual(await stock('A'), [10, { [main]: 12, [shop]: 8 }]);
  assert.deepEqual(((await call(t, '/inventory/transfers')).body.data as StockTransfer[]).map((x) => [x.id, x.fromId, x.toId, x.lines]), [['TRF-0001', main, shop, [{ materialId: 'A', qty: 8 }]]]);

  // ── Documents: the chosen warehouse, and moving a saved one ──
  ok(await save(t, 'purchase_invoices', purchase('P1', 10, 16, { warehouseId: shop })));
  assert.deepEqual(await stock('A'), [12, { [main]: 12, [shop]: 18 }]);
  ok(await save(t, 'purchase_invoices', purchase('P1', 10, 16)));
  assert.deepEqual(await stock('A'), [12, { [main]: 12, [shop]: 18 }], 'a page that does not know warehouses leaves it where it was');
  ok(await save(t, 'purchase_invoices', purchase('P1', 10, 16, { warehouseId: main })));
  assert.deepEqual(await stock('A'), [12, { [main]: 22, [shop]: 8 }]);
  ok(await save(t, 'invoices', invoice('I1', 3, { warehouseId: shop })));
  assert.deepEqual(await stock('A'), [12, { [main]: 22, [shop]: 5 }]);
  assert.equal((await one(t, 'invoices', 'I1')).warehouseId, shop);
  refused(await save(t, 'invoices', invoice('I2', 3, { warehouseId: 'nowhere' })), 422, 'WAREHOUSE_NOT_FOUND');
  ok(await save(t, 'invoices', invoice('I2', 2)));
  const sale = ok(await call(t, '/pos/sales', { clientSaleId: `house-sale-${run}`, warehouseId: shop, lines: [{ kind: 'material', materialId: 'A', desc: 'أ', unit: 'متر', qty: 1, unitPrice: 20 }], payments: [{ method: 'cash', amount: 20 }] }));
  assert.deepEqual(await stock('A'), [12, { [main]: 20, [shop]: 4 }]);
  ok(await call(t, `/invoices/${encodeURIComponent(String((sale.invoice as Row).id))}/return`, { mode: 'refund', method: 'cash' }));
  assert.deepEqual(await stock('A'), [12, { [main]: 20, [shop]: 5 }], 'a return goes back where it came from');
  const customers = (await call(t, '/collection/customers')).body.data as Row[];
  ok(await save(t, 'customers', { id: 'CU', name: 'زبون المخازن', phone: '1' }));
  assert.ok(customers.length > 0);
  const job = (over: Row, ...lines: Row[]) => ({ title: 'عمل', customerId: 'CU', markupPercent: 0, lines, ...over });
  const used = (id: string, qty: number) => ({ id, date: today, kind: 'materials', desc: 'أ', materialId: 'A', qty, unit: 'متر', unitCost: 12 });
  const order = ok(await call(t, '/open-work-orders', job({ warehouseId: shop }, used('L1', 2))));
  assert.deepEqual([order.warehouseId, await stock('A')], [shop, [12, { [main]: 20, [shop]: 3 }]]);
  ok(await call(t, `/open-work-orders/${order.id}`, job({}, used('L1', 1)), 'PUT'));
  assert.deepEqual(await stock('A'), [12, { [main]: 20, [shop]: 4 }]);

  // ── Production from two warehouses ──
  ok(await save(t, 'work_orders', { id: 'WO', date: today, items: [{ serialNumber: 'SN', desc: 'باب', status: 'قيد التصنيع', materials: [{ id: 'm', name: 'أ', masterId: 'A', qty: 6, unit: 'متر' }] }] }));
  const issue = (issued: number, warehouseId?: string) => call(t, '/inventory/production/SN/issue', { warehouseId, lines: [{ key: 'm', issued, later: true }] });
  ok(await issue(3, shop));
  assert.deepEqual(await stock('A'), [12, { [main]: 20, [shop]: 1 }]);
  ok(await save(t, 'work_orders', { id: 'WO', date: today, items: [{ serialNumber: 'SN', desc: 'باب', status: 'جاهز', materials: [{ id: 'm', name: 'أ', masterId: 'A', qty: 6, unit: 'متر' }] }] }));
  assert.deepEqual(await stock('A'), [12, { [main]: 17, [shop]: 1 }], '«ready» takes the rest from the main one');
  ok(await issue(1, shop));
  assert.deepEqual(await stock('A'), [12, { [main]: 19, [shop]: 4 }], 'returned to the chosen one first, up to what it gave');

  // ── Count of one warehouse ──
  ok(await call(t, '/inventory/adjustments', { mode: 'set', reason: 'جرد', warehouseId: shop, lines: [{ materialId: 'A', qty: 5 }] }));
  assert.deepEqual(await stock('A'), [12, { [main]: 19, [shop]: 5 }]);

  // ── Another main warehouse; stopping one ──
  refused(await call(t, `/inventory/warehouses/${main}`, { isActive: false }, 'PATCH'), 409, 'WAREHOUSE_IS_DEFAULT');
  ok(await call(t, `/inventory/warehouses/${shop}`, { isDefault: true, name: 'المعرض' }, 'PATCH'));
  ok(await save(t, 'invoices', invoice('I2', 3)));
  assert.deepEqual(await stock('A'), [12, { [main]: 18, [shop]: 5 }], 'an old invoice stays with its warehouse');
  refused(await call(t, `/inventory/warehouses/${main}`, { isActive: false }, 'PATCH'), 409, 'WAREHOUSE_NOT_EMPTY');
  ok(await call(t, '/inventory/transfers', { from: main, to: shop, lines: [{ materialId: 'A', qty: 18 }, { materialId: 'B', qty: 100 }] }));
  ok(await call(t, `/inventory/warehouses/${main}`, { isActive: false }, 'PATCH'));
  refused(await save(t, 'invoices', invoice('I3', 1, { warehouseId: main })), 422, 'WAREHOUSE_NOT_FOUND');
  ok(await save(t, 'invoices', invoice('I2', 2, { warehouseId: main })));
  assert.deepEqual(await stock('A'), [12, { [main]: 1, [shop]: 23 }], 'a document of a stopped warehouse can still be corrected');
  ok(await call(t, '/inventory/transfers', { from: main, to: shop, lines: [{ materialId: 'A', qty: 1 }] }));

  // ── Semi-finished ──
  const frame = { id: 'F', name: 'إطار', unit: 'قطعة', kind: 'semi', yieldQty: 1, components: [{ materialId: 'A', qty: 2 }, { materialId: 'B', qty: 4 }, { materialId: 'H', qty: 1 }] };
  const box = { id: 'K', name: 'طقم إطار', unit: 'طقم', kind: 'kit', yieldQty: 1, components: [{ materialId: 'F', qty: 2 }, { materialId: 'B', qty: 1 }] };
  ok(await save(t, 'master_materials', frame));
  ok(await save(t, 'master_materials', box));
  assert.equal((await one(t, 'master_materials', 'F')).defaultPrice, 33, 'its card price follows the recipe');
  assert.deepEqual(await stock('F'), [null, {}], 'it is followed like any new material');
  const make = (over: Row = {}) => call(t, '/inventory/assemblies', { materialId: 'F', qty: 3, parts: [{ materialId: 'A', qty: 7 }, { materialId: 'B', qty: 12 }, { materialId: 'H', qty: 3 }], ...over });
  refused(await make({ materialId: 'A' }), 422, 'NOT_SEMI_FINISHED');
  refused(await make({ parts: [{ materialId: 'K', qty: 1 }] }), 422, 'INVALID_PART');
  refused(await make({ parts: [{ materialId: 'F', qty: 1 }] }), 422, 'INVALID_PART');
  refused(await make({ warehouseId: main }), 422, 'WAREHOUSE_NOT_FOUND');
  assert.equal(ok(await make()).id, 'ASM-0001');
  // 7×12 + 12×2 + 3×5 = 123.
  assert.deepEqual([await stock('F'), await stock('A'), await stock('B')], [[41, { [shop]: 3 }], [12, { [shop]: 17 }], [2, { [shop]: 88 }]]);
  ok(await save(t, 'invoices', { ...invoice('I4', 1), items: [{ isMaterial: true, materialId: 'K', desc: 'طقم', unit: 'طقم', requestedQty: 1, sellPrice: 200 }] }));
  assert.deepEqual([await stock('F'), await stock('A'), await stock('B')], [[41, { [shop]: 1 }], [12, { [shop]: 17 }], [2, { [shop]: 87 }]], 'a kit takes the ready piece, not its parts');
  refused(await call(t, '/inventory/assemblies/ASM-0001/cancel', {}), 409, 'ASSEMBLY_USED');
  ok(await call(t, '/collection/invoices/delete', { ids: ['I4'] }));
  ok(await call(t, '/inventory/assemblies/ASM-0001/cancel', {}));
  refused(await call(t, '/inventory/assemblies/ASM-0001/cancel', {}), 409, 'ALREADY_CANCELLED');
  assert.deepEqual([(await stock('F'))[1], await stock('A'), await stock('B')], [{}, [12, { [shop]: 24 }], [2, { [shop]: 100 }]]);
  refused(await save(t, 'master_materials', { ...frame, kind: 'kit' }), 409, 'STOCKED_MATERIAL');

  // ── Who may do it, and what they see ──
  const user = async (id: string, permissions: Record<string, string[]>) => {
    await ownerPool.query(
      `INSERT INTO public.users (tenant_id, id, username, display_name, password_hash, role, permissions, data, is_active, is_owner)
       VALUES ($1, $2, $3, $2, 'x', 'user', $4::jsonb, '{}'::jsonb, TRUE, FALSE)`,
      [c.id, id, `${id}_${run}`, JSON.stringify(permissions)]
    );
    return signAuthToken({ id, username: `${id}_${run}`, displayName: id, role: 'user', tenantId: c.id, permissions });
  };
  const reader = await user('house_reader', { inventory: ['view'] });
  const seen = (await call(reader, '/inventory/assemblies')).body.data as StockAssembly[];
  assert.equal(seen.length === 1 && seen[0].cancelled && !('value' in seen[0]) && seen[0].parts.every((p) => !('value' in p)), true, 'quantities without costs');
  const keeper = await user('house_keeper', { inventory: ['view', 'adjust'] });
  for (const [path, body] of [['/inventory/transfers', { from: shop, to: main, lines: [{ materialId: 'A', qty: 1 }] }], ['/inventory/assemblies', { materialId: 'F', qty: 1, parts: [{ materialId: 'A', qty: 1 }] }]] as const) {
    assert.equal((await call(reader, path, body)).status, 403);
  }
  assert.equal((await call(keeper, '/inventory/warehouses', { name: 'x' })).status, 403);
  assert.equal((await call(keeper, `/inventory/warehouses/${main}`, { isActive: true }, 'PATCH')).status, 403);

  // ── A new full count empties the other warehouses into the main one ──
  ok(await call(t, `/inventory/warehouses/${main}`, { isActive: true }, 'PATCH'));
  ok(await call(keeper, '/inventory/transfers', { from: shop, to: main, lines: [{ materialId: 'A', qty: 10 }] }));
  ok(await call(t, '/inventory/settings', { enabled: false }, 'PATCH'));
  ok(await call(t, '/inventory/activate', { lines: [{ materialId: 'A', qty: 30 }] }));
  assert.deepEqual((await stock('A'))[1], { [shop]: 30 });

  // ── An open order line written on the count's day, before the count, was in it already ──
  ok(await call(t, '/inventory/settings', { enabled: false }, 'PATCH'));
  const early = ok(await call(t, '/open-work-orders', job({}, used('L1', 4))));
  ok(await call(t, '/inventory/activate', { lines: [{ materialId: 'A', qty: 30 }] }));
  ok(await call(t, `/open-work-orders/${early.id}`, job({}, used('L1', 5), used('L2', 2)), 'PUT'));
  assert.deepEqual((await stock('A'))[1], { [shop]: 28 }, 'only the new line');
}
