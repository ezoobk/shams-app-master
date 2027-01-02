import {
  isBatchLine,
  readyQtyOf,
  soldQtyBySerial,
} from "../../config/productionBatch";
import {
  computeDimensionQty,
  measureModeForUnit,
  normalizeDimensionRows,
  normalizePriceTiers,
} from "../../config/linePricing";
import type {
  PosButton,
  PosPage,
  PosPaymentMethod,
  PosSaleLine,
  PosSalePayment,
} from "../../config/posSale";
import type {
  Invoice,
  InvoiceItem,
  MasterMaterial,
  WorkOrder,
  WorkOrderItem,
} from "../../types";

/**
 * Quick sale cart (docs/design/quick-sale-pos.md). Cart lines are invoice lines, so the invoice editor's
 * tier and dimension controls work on them unchanged; they become `PosSaleLine`s only when sent.
 */
export interface CartLine extends InvoiceItem {
  key: string;
  kind: "material" | "product" | "custom";
  /** A line of a batch: the most that can be sold now. */
  available?: number;
}

let seq = 0;
const nextKey = () => `l${Date.now().toString(36)}${(seq++).toString(36)}`;

export function materialLine(
  mat: MasterMaterial,
  tierName?: string | null,
): CartLine {
  const tiers = normalizePriceTiers(mat.priceTiers);
  const tier = (tierName && tiers.find((t) => t.name === tierName)) || tiers[0];
  return {
    key: nextKey(),
    kind: "material",
    isMaterial: true,
    materialId: mat.id,
    desc: mat.name,
    unit: mat.unit || "قطعة",
    unitCode: mat.unitCode ?? null,
    requestedQty: 1,
    sellPrice: tier ? tier.price : Number(mat.defaultPrice) || 0,
    ...(tier ? { priceTier: tier.name } : {}),
  };
}

export function productLine(item: SellableProduct): CartLine {
  return {
    key: nextKey(),
    kind: "product",
    desc: item.desc || item.serialNumber,
    serialNumber: item.serialNumber,
    woId: item.woId,
    unit: "قطعة",
    requestedQty: 1,
    sellPrice: Number(item.sellPrice) || 0,
    ...(item.available === undefined
      ? {}
      : { batchQty: item.item.batchQty, available: item.available }),
  };
}

export function customLine(desc = "", price = 0, unit = "بند"): CartLine {
  return {
    key: nextKey(),
    kind: "custom",
    isCustom: true,
    desc,
    unit,
    requestedQty: 1,
    sellPrice: price,
  };
}

/** Adds a line, or one more of the same material at the same tier (products are always their own line). */
export function addToCart(
  cart: ReadonlyArray<CartLine>,
  line: CartLine,
): CartLine[] {
  if (line.kind === "product") {
    const same = cart.find((l) => l.serialNumber === line.serialNumber);
    if (!same) return [...cart, line];
    // One more piece of a batch, up to what is ready; a product with its own number is sold once.
    const qty = Number(same.requestedQty) || 0;
    if (line.available === undefined || qty >= line.available) return [...cart];
    return cart.map((l) =>
      l === same
        ? { ...l, requestedQty: qty + 1, available: line.available }
        : l,
    );
  }
  if (
    line.kind === "material" &&
    !measureModeForUnit(line.unit, line.unitCode)
  ) {
    const same = cart.find(
      (l) =>
        l.kind === "material" &&
        String(l.materialId) === String(line.materialId) &&
        (l.priceTier ?? "") === (line.priceTier ?? ""),
    );
    if (same) {
      return cart.map((l) =>
        l === same
          ? { ...l, requestedQty: (Number(l.requestedQty) || 0) + 1 }
          : l,
      );
    }
  }
  return [...cart, line];
}

/** Applies a patch; measured pieces set the quantity, as in the invoice editor. */
export function patchLine(line: CartLine, patch: Partial<CartLine>): CartLine {
  const next = { ...line, ...patch };
  if ("dimensions" in patch) {
    const mode = measureModeForUnit(next.unit, next.unitCode);
    const rows = normalizeDimensionRows(next.dimensions, mode);
    if (mode && rows.length > 0)
      next.requestedQty = computeDimensionQty(rows, mode);
  }
  return next;
}

export function lineTotal(
  line: Pick<CartLine, "requestedQty" | "sellPrice">,
): number {
  return (
    Math.round(
      (Number(line.requestedQty) || 0) * (Number(line.sellPrice) || 0) * 1000,
    ) / 1000
  );
}

export function toSaleLines(cart: ReadonlyArray<CartLine>): PosSaleLine[] {
  return cart.map((l) => ({
    kind: l.kind,
    materialId: l.kind === "material" ? String(l.materialId) : null,
    priceTier: l.kind === "material" ? (l.priceTier ?? null) : null,
    serialNumber: l.kind === "product" ? (l.serialNumber ?? null) : null,
    desc: (l.desc || "").trim() || "بند",
    unit: l.unit ?? null,
    unitCode: l.unitCode ?? null,
    qty: Number(l.requestedQty) || 0,
    unitPrice: Number(l.sellPrice) || 0,
    notes: l.notes?.trim() || null,
    dimensions:
      Array.isArray(l.dimensions) && l.dimensions.length > 0
        ? l.dimensions
        : null,
  }));
}

/** The price a line had before the cashier edited it (null for a blank line). Mirrors the server check. */
export function catalogPrice(
  line: CartLine,
  materials: ReadonlyArray<MasterMaterial>,
  products: ReadonlyArray<SellableProduct>,
): number | null {
  if (line.kind === "material") {
    const mat = materials.find((m) => String(m.id) === String(line.materialId));
    if (!mat) return null;
    const tier = line.priceTier
      ? normalizePriceTiers(mat.priceTiers).find(
          (t) => t.name === line.priceTier,
        )
      : undefined;
    return tier ? tier.price : Number(mat.defaultPrice) || 0;
  }
  if (line.kind === "product") {
    const p = products.find((x) => x.serialNumber === line.serialNumber);
    return p ? Number(p.sellPrice) || 0 : null;
  }
  return null;
}

export interface SellableProduct {
  serialNumber: string;
  woId: string;
  desc: string;
  sellPrice: number;
  item: WorkOrderItem;
  /** A batch: its ready pieces not sold yet. */
  available?: number;
}

/** Ready products not sold yet: not marked sold and in no final invoice. */
export function sellableProducts(
  workOrders: ReadonlyArray<WorkOrder>,
  invoices: ReadonlyArray<Invoice>,
): SellableProduct[] {
  const sold = new Set<string>();
  invoices
    .filter((inv) => inv?.type === "نهائية")
    .forEach((inv) =>
      (inv.items || []).forEach((it) => {
        if (it.serialNumber) sold.add(String(it.serialNumber));
        (it.serialNumbers || []).forEach((sn) => sold.add(String(sn)));
      }),
    );
  const soldQty = soldQtyBySerial(invoices);
  const out: SellableProduct[] = [];
  workOrders.forEach((wo) =>
    (wo.items || []).forEach((it) => {
      const sn = String(it.serialNumber || "").trim();
      const ready = it.mfgStatus === "جاهز" || it.status === "جاهز";
      if (sn && isBatchLine(it)) {
        const available = readyQtyOf(it) - (soldQty.get(sn) ?? 0);
        if (available > 0)
          out.push({
            serialNumber: sn,
            woId: wo.id,
            desc: it.desc || "",
            sellPrice: Number(it.sellPrice) || 0,
            item: it,
            available,
          });
        return;
      }
      if (!sn || !ready || it.status === "مباع" || sold.has(sn)) return;
      out.push({
        serialNumber: sn,
        woId: wo.id,
        desc: it.desc || "",
        sellPrice: Number(it.sellPrice) || 0,
        item: it,
      });
    }),
  );
  return out;
}

/** Materials sold most often on final invoices, then the rest by name; the default board's first page. */
export function mostSoldMaterials(
  materials: ReadonlyArray<MasterMaterial>,
  invoices: ReadonlyArray<Invoice>,
  limit = 12,
): MasterMaterial[] {
  const counts = new Map<string, number>();
  invoices
    .filter((inv) => inv?.type === "نهائية")
    .forEach((inv) =>
      (inv.items || []).forEach((it) => {
        if (it.materialId != null)
          counts.set(
            String(it.materialId),
            (counts.get(String(it.materialId)) || 0) + 1,
          );
      }),
    );
  return [...materials]
    .sort(
      (a, b) =>
        (counts.get(String(b.id)) || 0) - (counts.get(String(a.id)) || 0) ||
        String(a.name).localeCompare(String(b.name), "ar"),
    )
    .slice(0, limit);
}

/** The board a company gets before arranging its own: most sold materials, ready products, a blank line. */
export function defaultBoardPages(
  materials: ReadonlyArray<MasterMaterial>,
  invoices: ReadonlyArray<Invoice>,
  hasProducts: boolean,
  services: PosPage | null = null,
): PosPage[] {
  const buttons: PosButton[] = mostSoldMaterials(materials, invoices).map(
    (m) => ({
      id: `m-${m.id}`,
      kind: "material",
      refId: String(m.id),
      label: m.shortName || m.name,
      showPrice: true,
    }),
  );
  if (hasProducts)
    buttons.push({ id: "products", kind: "product", label: "منتج جاهز" });
  buttons.push({ id: "custom", kind: "custom", label: "بند حر" });
  return [
    { id: "default", name: "الأكثر مبيعاً", buttons },
    ...(services && services.buttons.length > 0 ? [services] : []),
  ];
}

/** Payment rows to send: amounts above zero, rounded. */
export function toSalePayments(
  rows: ReadonlyArray<{ method: PosPaymentMethod; amount: number | string }>,
): PosSalePayment[] {
  return rows
    .map((r) => ({
      method: r.method,
      amount: Math.round((Number(r.amount) || 0) * 1000) / 1000,
    }))
    .filter((r) => r.amount > 0);
}

export function newClientSaleId(): string {
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `pos-${rand}`;
}
