import type { MasterMaterial, PurchaseInvoice, PurchaseItem } from '../types';
import { isKitKind, normalizeMaterialId } from './compositeMaterials';
import { normalizeUnitPair, normalizeUnitText } from './units';

/** Material details and the link between purchase lines and materials. Shared by the server and the client. */

/** Details added after the first version of a material: a page opened before them does not send them. */
export const MATERIAL_DETAIL_KEYS = ['code', 'barcode', 'categoryId', 'description', 'supplierId', 'isActive', 'altUnits'] as const;

/** Code and barcode as stored: digits typed on an Arabic keyboard match the ones a scanner sends. */
export function cleanMaterialCode(value: unknown): string | null {
  const text = String(value ?? '')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/\s+/g, ' ')
    .trim();
  return text || null;
}

type Coded = Pick<MasterMaterial, 'id' | 'name' | 'code' | 'barcode'>;

/** The other material that already has this code or barcode, or null. */
export function materialCodeOwner(
  material: Pick<MasterMaterial, 'id' | 'code' | 'barcode'>,
  materials: ReadonlyArray<Coded>
): { field: 'code' | 'barcode'; owner: Coded } | null {
  const id = normalizeMaterialId(material.id);
  for (const field of ['code', 'barcode'] as const) {
    const value = cleanMaterialCode(material[field])?.toLowerCase();
    if (!value) continue;
    const owner = materials.find(
      (m) => normalizeMaterialId(m.id) !== id && cleanMaterialCode(m[field])?.toLowerCase() === value
    );
    if (owner) return { field, owner };
  }
  return null;
}

export const materialCodeTakenMessage = (field: 'code' | 'barcode', ownerName: string): string =>
  `${field === 'code' ? 'كود المادة' : 'الباركود'} مستعمل للمادة «${ownerName}».`;

/** Materials offered when a new line is added. A stopped one stays on the documents that already use it. */
export const activeMaterials = <T extends Pick<MasterMaterial, 'isActive'>>(materials: ReadonlyArray<T>): T[] =>
  materials.filter((m) => m.isActive !== false);

/** A composite is bought as its parts, so a purchase line never points at one. A semi-finished one may be bought ready. */
export const purchasableMaterials = (materials: ReadonlyArray<MasterMaterial>): MasterMaterial[] =>
  activeMaterials(materials).filter((m) => !isKitKind(m.kind));

const nameKey = (name: unknown): string => String(name ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

export function sameUnit(a: unknown, b: unknown): boolean {
  const left = normalizeUnitPair(a, null);
  const right = normalizeUnitPair(b, null);
  if (left.unitCode || right.unitCode) return left.unitCode === right.unitCode;
  return normalizeUnitText(left.unit) === normalizeUnitText(right.unit);
}

export const isLinkedLine = (item: Pick<PurchaseItem, 'materialId'>): boolean => !!normalizeMaterialId(item.materialId);

/** The material with exactly the name written on the line; none when two materials share it. */
export function materialNamed(name: unknown, materials: ReadonlyArray<MasterMaterial>): MasterMaterial | null {
  const key = nameKey(name);
  if (!key) return null;
  const matches = purchasableMaterials(materials).filter((m) => nameKey(m.name) === key);
  return matches.length === 1 ? matches[0] : null;
}

/** Alternative units as stored: named, positive, each once, and never the material's own unit. */
export function cleanAltUnits(value: unknown, unit: unknown): Array<{ unit: string; factor: number }> {
  const clean: Array<{ unit: string; factor: number }> = [];
  for (const row of Array.isArray(value) ? (value as Array<Record<string, unknown> | null>) : []) {
    const name = normalizeUnitText(row?.unit);
    const factor = Number(row?.factor);
    if (!name || !(factor > 0) || !Number.isFinite(factor) || sameUnit(name, unit) || clean.some((u) => sameUnit(u.unit, name))) continue;
    clean.push({ unit: name, factor });
  }
  return clean;
}

type WithUnits = Pick<MasterMaterial, 'unit' | 'altUnits'>;

/** The units a line of this material can be written in: its own first. One only when it has no others. */
export const materialUnits = (material: WithUnits): string[] => [material.unit, ...(material.altUnits ?? []).map((u) => u.unit)];

/** How many of the material's own unit one `unit` is, by its alternative units; 1 for its own and unknown ones. */
export const altUnitFactor = (unit: unknown, material: WithUnits): number =>
  (sameUnit(unit, material.unit) ? undefined : material.altUnits?.find((u) => sameUnit(u.unit, unit))?.factor) ?? 1;

/** A price that is still the suggested one follows the unit; one the user wrote stays. `base` prices the own unit. */
export function priceInUnit(price: unknown, from: unknown, to: unknown, material: WithUnits, base: ReadonlyArray<number | null | undefined>): number {
  const current = Number(price) || 0;
  const was = altUnitFactor(from, material);
  const suggested = base.some((b) => b != null && Math.abs(b * was - current) < 0.0005);
  return suggested ? Math.round((current / was) * altUnitFactor(to, material) * 1000) / 1000 : current;
}

export interface LastPurchase {
  price: number;
  date: string;
  supplierName: string;
}

/** What each material was last bought for in its own unit, from finished purchases (the invoice discount is not spread here). */
export function lastPurchases(invoices: ReadonlyArray<PurchaseInvoice>, materials: ReadonlyArray<MasterMaterial> = []): Map<string, LastPurchase> {
  const last = new Map<string, LastPurchase>();
  const byId = new Map(materials.map((m) => [normalizeMaterialId(m.id), m]));
  for (const inv of invoices) {
    if (inv.status === 'draft') continue;
    const date = String(inv.date ?? '').slice(0, 10);
    for (const item of inv.items ?? []) {
      const id = normalizeMaterialId(item.materialId);
      const material = byId.get(id);
      const price = (Number(item.unitPrice) || 0) / (material ? altUnitFactor(item.unit, material) : 1);
      if (!id || !(price > 0)) continue;
      const known = last.get(id);
      if (!known || date > known.date) last.set(id, { price, date, supplierName: inv.supplierName });
    }
  }
  return last;
}

/** Still as a new line starts. */
const isUntouchedUnit = (item: PurchaseItem): boolean => !item.unit?.trim() || (item.unit === 'قطعة' && Number(item.qty) === 1);

/**
 * Points a purchase line at a material: the line takes its name and unit, and its last price (`lastPrice`, in its own unit)
 * (or the price on its card) when no price was written yet.
 */
export function linkPurchaseLine(item: PurchaseItem, material: MasterMaterial, lastPrice?: number): PurchaseItem {
  // A unit written on the line stays when the material is also bought in it.
  const unit = !isUntouchedUnit(item) && altUnitFactor(item.unit, material) !== 1 ? item.unit : material.unit || item.unit;
  const suggested = (lastPrice || Number(material.defaultPrice) || 0) * altUnitFactor(unit, material);
  const unitPrice = Number(item.unitPrice) > 0 ? Number(item.unitPrice) : Math.round(suggested * 1000) / 1000;
  const { toCost: _toCost, ...line } = item;
  return {
    ...line,
    materialId: normalizeMaterialId(material.id),
    itemName: material.name,
    unit,
    unitPrice,
    totalPrice: (Number(item.qty) || 0) * unitPrice,
  };
}

/** Back to an expense line; what is written on it stays. */
export function unlinkPurchaseLine(item: PurchaseItem): PurchaseItem {
  const { materialId: _materialId, ...rest } = item;
  return rest;
}

/**
 * The material a line typed by hand is linked to by its name alone. Not when the line already says another
 * unit or a quantity in the default one, because the quantity would then mean something else.
 */
export function autoLinkMaterial(item: PurchaseItem, materials: ReadonlyArray<MasterMaterial>): MasterMaterial | null {
  if (isLinkedLine(item)) return null;
  const material = materialNamed(item.itemName, materials);
  if (!material) return null;
  return isUntouchedUnit(item) || materialUnits(material).some((u) => sameUnit(item.unit, u)) ? material : null;
}
