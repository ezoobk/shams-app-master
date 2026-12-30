import { randomUUID } from 'node:crypto';
import { applyPurchaseReturn, type PurchaseReturnLine } from '../../src/config/purchaseCosts';
import type { PurchaseItem, PurchaseReturn } from '../../src/types';
import { localDateISO } from '../../src/utils/localDate';
import { txQuery } from '../db/tenantContext';
import { InventoryError, lockStockInTx } from './inventoryLedger';
import { syncPurchaseInTx } from './inventoryDocuments';
import { applyStoredCreditForDocumentsInTx } from './paymentService';

/**
 * Goods sent back to the supplier: the purchase then holds what was kept, stock gives back the rest at what it
 * was bought for, and what was paid above the new total becomes credit with the supplier.
 */
export async function returnPurchaseInTx(params: {
  tenantId: string;
  id: string;
  lines: PurchaseReturnLine[];
  reason: string;
  by: string;
}): Promise<{ amount: number; stockChanged: boolean }> {
  const res = await txQuery<{ items: PurchaseItem[]; status: string | null; net: number; discount: number; supplier_id: string | null; supplier_name: string }>(
    `SELECT items, status, net_total::float8 AS net, discount::float8 AS discount, supplier_id, supplier_name
     FROM public.purchase_invoices WHERE id = $1 FOR UPDATE`,
    [params.id]
  );
  const inv = res.rows[0];
  if (!inv) throw new InventoryError(404, 'PURCHASE_NOT_FOUND', 'لم يتم العثور على فاتورة المشتريات.');
  if (inv.status === 'draft') throw new InventoryError(409, 'PURCHASE_DRAFT', 'الفاتورة مسودة. عدّل بنودها مباشرة.');
  const result = applyPurchaseReturn({ items: inv.items ?? [], netTotal: inv.net, discount: inv.discount }, params.lines);
  if (typeof result === 'string') throw new InventoryError(422, 'INVALID_PURCHASE_RETURN', result);
  if (result.lines.length === 0) return { amount: 0, stockChanged: false };
  const entry: PurchaseReturn = {
    id: randomUUID().slice(0, 8),
    date: localDateISO(),
    by: params.by,
    reason: params.reason || null,
    amount: result.amount,
    lines: result.lines,
  };
  await txQuery(
    `UPDATE public.purchase_invoices SET items = $2::jsonb, total = $3, discount = $4, net_total = $5,
            returns = returns || $6::jsonb, updated_at = NOW()
     WHERE id = $1`,
    [params.id, JSON.stringify(result.items), result.total, result.discount, result.netTotal, JSON.stringify([entry])]
  );
  const settings = await lockStockInTx();
  const stockChanged = settings ? await syncPurchaseInTx({ id: params.id, wasCounted: true, settings, by: params.by, returned: true }) : false;
  await applyStoredCreditForDocumentsInTx(params.tenantId, 'purchase_invoices', [
    { id: params.id, supplierId: inv.supplier_id, supplierName: inv.supplier_name },
  ]);
  return { amount: result.amount, stockChanged };
}
