import { txQuery } from '../db/tenantContext';
import { isCompositeKind, normalizeMaterialId } from '../../src/config/compositeMaterials';
import {
  cleanMaterialCode,
  MATERIAL_DETAIL_KEYS,
  materialCodeOwner,
  materialCodeTakenMessage,
} from '../../src/config/materialDetails';

type Row = Record<string, unknown>;

export class MaterialDetailsError extends Error {
  constructor(
    readonly statusCode: number,
    readonly code: string,
    message: string
  ) {
    super(message);
  }
}

interface StoredDetails {
  id: string;
  name: string;
  code: string | null;
  barcode: string | null;
  categoryId: string | null;
  description: string | null;
  supplierId: string | null;
  isActive: boolean;
}

/**
 * Before materials are saved: codes are cleaned and must be unique in the company, and a detail the page
 * did not send (one opened before this version) keeps its stored value instead of being emptied.
 */
export async function prepareMaterialDetailsInTx(items: Row[]): Promise<void> {
  const res = await txQuery<StoredDetails>(
    `SELECT id, name, code, barcode, category_id AS "categoryId", description,
            supplier_id AS "supplierId", is_active AS "isActive"
     FROM public.master_materials`
  );
  const byId = new Map(res.rows.map((r) => [normalizeMaterialId(r.id), r]));
  for (const item of items) {
    const id = normalizeMaterialId(item.id);
    const stored = byId.get(id);
    for (const key of MATERIAL_DETAIL_KEYS) {
      if (item[key] === undefined && stored) item[key] = stored[key];
    }
    if (item.isActive == null) item.isActive = true;
    for (const key of ['code', 'barcode'] as const) item[key] = cleanMaterialCode(item[key]);
    for (const key of ['categoryId', 'description', 'supplierId'] as const) {
      item[key] = String(item[key] ?? '').trim() || null;
    }
    byId.set(id, { ...(item as unknown as StoredDetails), id, name: String(item.name ?? '') });
  }
  for (const item of items) {
    const taken = materialCodeOwner(item as unknown as StoredDetails, [...byId.values()]);
    if (taken) {
      throw new MaterialDetailsError(409, 'MATERIAL_CODE_TAKEN', materialCodeTakenMessage(taken.field, taken.owner.name));
    }
  }
}

/** Materials of a deleted category stay, without a category. */
export async function releaseMaterialCategoriesInTx(ids: string[]): Promise<number> {
  const res = await txQuery('UPDATE public.master_materials SET category_id = NULL, updated_at = NOW() WHERE category_id = ANY($1::text[])', [ids]);
  return res.rowCount ?? 0;
}

/**
 * Before purchases are saved: a line points at a material of this company or at none (an expense).
 * A composite is refused, because it is bought as its parts.
 */
export async function preparePurchaseLinesInTx(invoices: Row[]): Promise<void> {
  const lines = invoices.flatMap((inv) => (Array.isArray(inv.items) ? (inv.items as Row[]) : [])).filter((l) => l && typeof l === 'object');
  const ids = new Set(lines.map((l) => normalizeMaterialId(l.materialId)).filter(Boolean));
  const res = ids.size
    ? await txQuery<{ id: string; name: string; kind: string }>(
        `SELECT regexp_replace(id, '\\.0$', '') AS id, name, kind FROM public.master_materials
         WHERE regexp_replace(id, '\\.0$', '') = ANY($1::text[])`,
        [[...ids]]
      )
    : { rows: [] };
  const known = new Map(res.rows.map((r) => [r.id, r]));
  for (const line of lines) {
    if (!('materialId' in line)) continue;
    const material = known.get(normalizeMaterialId(line.materialId));
    if (!material) {
      delete line.materialId;
      continue;
    }
    if (isCompositeKind(material.kind)) {
      throw new MaterialDetailsError(
        422,
        'COMPOSITE_NOT_PURCHASABLE',
        `«${material.name}» مادة مركبة. اربط بند الشراء بإحدى موادها أو احتسبه مصروفاً.`
      );
    }
    line.materialId = material.id;
  }
}
