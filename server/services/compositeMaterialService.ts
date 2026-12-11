import { txQuery } from '../db/tenantContext';
import {
  CompositeMaterialError,
  computeCompositeCosts,
  findCompositesUsing,
  type CompositeMaterialLike,
} from '../../src/config/compositeMaterials';

interface MaterialRow {
  id: string;
  name: string;
  kind: string;
  default_price: string | number;
  components: unknown;
  yield_qty: string | number;
}

async function loadMaterialsInTx(): Promise<CompositeMaterialLike[]> {
  const res = await txQuery<MaterialRow>(
    'SELECT id, name, kind, default_price, components, yield_qty FROM public.master_materials'
  );
  return res.rows.map((r) => ({
    id: r.id,
    name: r.name,
    kind: r.kind,
    defaultPrice: r.default_price,
    components: r.components,
    yieldQty: r.yield_qty,
  }));
}

/**
 * Runs after every `master_materials` upsert (same transaction): validates all composites (no cycles,
 * no missing components, depth limit) and rewrites each kit's `default_price` to its rolled-up cost.
 * Recomputing every kit keeps them fresh when a component's own price was the thing that changed.
 */
export async function recomputeCompositeMaterialsInTx(): Promise<void> {
  const materials = await loadMaterialsInTx();
  const costs = computeCompositeCosts(materials);
  for (const m of materials) {
    const cost = costs.get(String(m.id));
    if (cost === undefined) continue;
    if (Math.abs(Number(m.defaultPrice) - cost) < 0.0005) continue;
    await txQuery('UPDATE public.master_materials SET default_price = $2, updated_at = NOW() WHERE id = $1', [
      m.id,
      cost,
    ]);
  }
}

/** Blocks deleting a material that a composite still uses (the kit's cost would silently change). */
export async function assertMaterialsNotUsedByCompositesInTx(ids: Array<string | number>): Promise<void> {
  const materials = await loadMaterialsInTx();
  const users = findCompositesUsing(materials, ids.map(String));
  if (users.length > 0) {
    const names = users.slice(0, 5).map((u) => `«${u.name}»`).join('، ');
    const err = new CompositeMaterialError(
      `لا يمكن حذف مادة مستخدمة كمكوّن في مادة مركبة: ${names}. احذفها من مكونات هذه المواد أولاً.`
    );
    Object.assign(err, { statusCode: 409 });
    throw err;
  }
}
