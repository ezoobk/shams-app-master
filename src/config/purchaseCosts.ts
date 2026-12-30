import type { PurchaseExtraCost, PurchaseInvoice, PurchaseItem } from '../types';
import { normalizeMaterialId } from './compositeMaterials';

/** What the materials of a purchase really cost, and what a return takes off it. Shared by the server and the client. */

const round3 = (n: number): number => Math.round((Number(n) || 0) * 1000) / 1000;
const num = (v: unknown): number => Number(v) || 0;

type CostLine = Pick<PurchaseItem, 'qty' | 'totalPrice' | 'materialId' | 'toCost'>;
type CostedPurchase = { items: ReadonlyArray<CostLine>; netTotal: number; extraCosts?: ReadonlyArray<Pick<PurchaseExtraCost, 'amount'>> | null };

export const extraCostsTotal = (costs: ReadonlyArray<Pick<PurchaseExtraCost, 'amount'>> | null | undefined): number =>
  round3((costs ?? []).reduce((s, c) => s + Math.max(0, num(c.amount)), 0));

/**
 * The cost of each material line (by its index): its price after the invoice's discount, plus its share by
 * value of the expense lines marked `toCost` and of the costs paid outside the invoice.
 */
export function purchaseLineCosts({ items, netTotal, extraCosts }: CostedPurchase): Map<number, number> {
  const gross = items.reduce((s, l) => s + num(l.totalPrice), 0);
  const share = gross > 0 && netTotal >= 0 ? Math.min(1, netTotal / gross) : 1;
  const lines = items.flatMap((l, index) =>
    normalizeMaterialId(l.materialId) && num(l.qty) > 0 ? [{ index, qty: num(l.qty), value: num(l.totalPrice) * share }] : []
  );
  const added =
    items.reduce((s, l) => s + (!normalizeMaterialId(l.materialId) && l.toCost ? num(l.totalPrice) * share : 0), 0) + extraCostsTotal(extraCosts);
  const value = lines.reduce((s, l) => s + l.value, 0);
  const qty = lines.reduce((s, l) => s + l.qty, 0);
  return new Map(lines.map((l) => [l.index, l.value + added * (value > 0 ? l.value / value : l.qty / qty)]));
}

export interface PurchaseReturnLine {
  index: number;
  /** Total returned of this line after this return, so sending it twice changes nothing. */
  returned: number;
}

export interface PurchaseReturnResult {
  items: PurchaseItem[];
  total: number;
  discount: number;
  netTotal: number;
  /** Off what is owed to the supplier. */
  amount: number;
  lines: Array<{ itemName: string; unit: string; qty: number; amount: number }>;
}

/**
 * Lines hold what was kept: `qty` goes down and `returnedQty` remembers the rest, so every total, report and
 * stock balance reads the purchase as it now is. The discount goes down with it. A string is why it cannot be done.
 */
export function applyPurchaseReturn(
  invoice: Pick<PurchaseInvoice, 'items' | 'netTotal' | 'discount'>,
  returns: ReadonlyArray<PurchaseReturnLine>
): PurchaseReturnResult | string {
  const items = invoice.items.map((i) => ({ ...i }));
  const before = items.reduce((s, i) => s + num(i.totalPrice), 0);
  const share = before > 0 ? num(invoice.netTotal) / before : 1;
  const lines: PurchaseReturnResult['lines'] = [];
  for (const { index, returned } of returns) {
    const item = items[index];
    if (!item) return 'تغيّرت بنود الفاتورة. حدّث الصفحة.';
    const already = num(item.returnedQty);
    const bought = round3(num(item.qty) + already);
    if (returned > bought + 0.0005) return `المرتجع من «${item.itemName}» أكبر من الكمية المشتراة (${bought}).`;
    if (returned < already - 0.0005) return `رجع من «${item.itemName}» ${already} من قبل. حدّث الصفحة.`;
    const qty = round3(returned - already);
    if (qty < 0.0005) continue;
    const was = num(item.totalPrice);
    item.qty = round3(bought - returned);
    item.returnedQty = round3(returned);
    item.totalPrice = item.qty > 0 ? round3(item.qty * num(item.unitPrice)) : 0;
    lines.push({ itemName: item.itemName, unit: item.unit, qty, amount: round3((was - item.totalPrice) * share) });
  }
  const total = round3(items.reduce((s, i) => s + num(i.totalPrice), 0));
  const discount = before > 0 ? round3((num(invoice.discount) * total) / before) : 0;
  const netTotal = Math.max(0, round3(total - discount));
  return { items, total, discount, netTotal, amount: round3(num(invoice.netTotal) - netTotal), lines };
}
