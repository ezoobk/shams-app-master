import { readyQtyOf, shippedQtyBySerial } from '../../../config/productionBatch';
import type { Invoice, ShippingOrder, WorkOrderItem } from '../../../types';

export interface BatchBuyer {
  name: string;
  /** Pieces this customer bought that are ready and not shipped yet. */
  qty: number;
}

const key = (name: unknown) => String(name ?? '').trim().toLowerCase();

/**
 * Who bought pieces of the batch and how many can go to each now. A batch may be sold to several customers,
 * so a shipping order takes only what its own customer bought, and never more than is ready.
 */
export function batchBuyers(
  item: WorkOrderItem,
  invoices: ReadonlyArray<Invoice>,
  shippingOrders: ReadonlyArray<ShippingOrder>,
  exceptOrderId?: string | null
): BatchBuyer[] {
  const serial = item.serialNumber;
  const others = shippingOrders.filter((so) => !exceptOrderId || so.id !== exceptOrderId);
  const left = readyQtyOf(item) - (shippedQtyBySerial(others).get(serial) ?? 0);
  const bought = new Map<string, BatchBuyer>();
  for (const inv of invoices) {
    if (inv.type !== 'نهائية') continue;
    const qty = (inv.items || [])
      .filter((l) => l.serialNumber === serial)
      .reduce((s, l) => s + (Number(l.requestedQty) || 1), 0);
    if (qty === 0) continue;
    const buyer = bought.get(key(inv.customerName)) ?? { name: (inv.customerName || '').trim(), qty: 0 };
    buyer.qty += qty;
    bought.set(key(inv.customerName), buyer);
  }
  for (const [k, buyer] of bought) {
    const shipped = shippedQtyBySerial(others.filter((so) => key(so.customerName) === k)).get(serial) ?? 0;
    buyer.qty = Math.max(0, Math.min(buyer.qty - shipped, left));
  }
  return [...bought.values()];
}

/** Pieces of the batch that can go to this customer now. */
export const shippableTo = (buyers: readonly BatchBuyer[], customerName: string): number =>
  buyers.find((b) => key(b.name) === key(customerName))?.qty ?? 0;
