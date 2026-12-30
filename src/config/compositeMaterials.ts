/**
 * Composite materials ("kits"): a material made of other materials. Shared by the API server (which
 * validates saves and maintains each kit's rolled-up `defaultPrice`) and the web client (live preview).
 *
 * Cost of a kit = Σ(component unit cost × component qty) ÷ yieldQty, where a component may itself be a
 * kit (nesting up to MAX_COMPOSITE_DEPTH levels). Cycles are rejected.
 */

export type MaterialKind = 'simple' | 'kit' | 'semi';
export const MATERIAL_KINDS: readonly MaterialKind[] = ['simple', 'kit', 'semi'];

/** Max kit-inside-kit levels (a kit made only of simple materials is depth 1). */
export const MAX_COMPOSITE_DEPTH = 3;

export interface MaterialComponent {
  materialId: string;
  qty: number;
}

export interface CompositeMaterialLike {
  id: string | number;
  name?: string;
  kind?: string | null;
  defaultPrice?: number | string | null;
  components?: unknown;
  yieldQty?: number | string | null;
}

export function normalizeMaterialId(id: unknown): string {
  return String(id ?? '').replace(/\.0$/, '').trim();
}

export function normalizeMaterialKind(kind: unknown): MaterialKind {
  return kind === 'kit' || kind === 'semi' ? kind : 'simple';
}

/** Has a recipe, and a price that follows its parts. */
export function isCompositeKind(kind: unknown): boolean {
  return normalizeMaterialKind(kind) !== 'simple';
}

/** Has no stock of its own: selling or using it takes its parts. A semi-finished one is made ahead and stocked. */
export function isKitKind(kind: unknown): boolean {
  return normalizeMaterialKind(kind) === 'kit';
}

function toNumber(v: unknown, fallback = 0): number {
  const n = typeof v === 'number' ? v : Number.parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : fallback;
}

/** Cleans a stored/submitted components list: drops blanks, merges duplicates, keeps qty > 0. */
export function normalizeComponents(raw: unknown): MaterialComponent[] {
  if (!Array.isArray(raw)) return [];
  const merged = new Map<string, number>();
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as { materialId?: unknown; qty?: unknown };
    const id = normalizeMaterialId(e.materialId);
    const qty = toNumber(e.qty);
    if (!id || !(qty > 0)) continue;
    merged.set(id, (merged.get(id) ?? 0) + qty);
  }
  return Array.from(merged, ([materialId, qty]) => ({ materialId, qty: round3(qty) }));
}

export function normalizeYieldQty(raw: unknown): number {
  const n = toNumber(raw, 1);
  return n > 0 ? round3(n) : 1;
}

export function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}

export class CompositeMaterialError extends Error {
  readonly statusCode = 422;
  readonly code = 'INVALID_COMPOSITE_MATERIAL';
}

interface Node {
  id: string;
  name: string;
  kind: MaterialKind;
  price: number;
  components: MaterialComponent[];
  yieldQty: number;
}

function toNodes(materials: readonly CompositeMaterialLike[]): Map<string, Node> {
  const map = new Map<string, Node>();
  for (const m of materials) {
    const id = normalizeMaterialId(m.id);
    if (!id) continue;
    const kind = normalizeMaterialKind(m.kind);
    map.set(id, {
      id,
      name: String(m.name ?? id),
      kind,
      price: toNumber(m.defaultPrice),
      components: kind === 'simple' ? [] : normalizeComponents(m.components),
      yieldQty: normalizeYieldQty(m.yieldQty),
    });
  }
  return map;
}

/**
 * Validates every composite in the set and returns their rolled-up unit costs.
 * Throws CompositeMaterialError (Arabic message) on: empty kit, unknown component, self/cyclic
 * reference, or nesting deeper than MAX_COMPOSITE_DEPTH.
 * `known`: unit costs that replace the roll-up (what stock paid for semi-finished materials).
 */
export function computeCompositeCosts(
  materials: readonly CompositeMaterialLike[],
  known?: ReadonlyMap<string, number>
): Map<string, number> {
  const nodes = toNodes(materials);
  const costs = new Map<string, number>();
  const depths = new Map<string, number>();
  const visiting = new Set<string>();

  const visit = (id: string, path: string[]): { cost: number; depth: number } => {
    const node = nodes.get(id)!;
    if (node.kind === 'simple') return { cost: node.price, depth: 0 };
    const cached = costs.get(id);
    if (cached !== undefined) return { cost: cached, depth: depths.get(id)! };
    if (visiting.has(id)) {
      const loop = [...path.slice(path.indexOf(id)), id].map((x) => `«${nodes.get(x)?.name ?? x}»`).join(' ← ');
      throw new CompositeMaterialError(`لا يمكن أن تحتوي المادة المركبة على نفسها بشكل مباشر أو غير مباشر: ${loop}`);
    }
    if (node.components.length === 0) {
      throw new CompositeMaterialError(`المادة المركبة «${node.name}» يجب أن تحتوي على مكوّن واحد على الأقل.`);
    }
    visiting.add(id);
    let total = 0;
    let depth = 1;
    for (const c of node.components) {
      if (!nodes.has(c.materialId)) {
        throw new CompositeMaterialError(`أحد مكونات «${node.name}» غير موجود في قائمة المواد (ربما حُذف).`);
      }
      const sub = visit(c.materialId, [...path, id]);
      total += sub.cost * c.qty;
      depth = Math.max(depth, sub.depth + 1);
    }
    visiting.delete(id);
    if (depth > MAX_COMPOSITE_DEPTH) {
      throw new CompositeMaterialError(
        `تداخل المواد المركبة في «${node.name}» أعمق من ${MAX_COMPOSITE_DEPTH} مستويات. بسّط التركيب.`
      );
    }
    const cost = known?.get(id) ?? round3(total / node.yieldQty);
    costs.set(id, cost);
    depths.set(id, depth);
    return { cost, depth };
  };

  for (const node of nodes.values()) {
    if (node.kind !== 'simple') visit(node.id, []);
  }
  return costs;
}

/**
 * Returns the list with every kit's `defaultPrice` set to its rolled-up cost (same rule the server
 * applies after a save), so local state matches the database without a reload. An invalid set (cycle,
 * missing component) is returned unchanged: the server rejects it and the save rolls back.
 */
export function withCompositeCosts<T extends CompositeMaterialLike>(materials: T[], known?: ReadonlyMap<string, number>): T[] {
  if (!materials.some((m) => isCompositeKind(m.kind))) return materials;
  let costs: Map<string, number>;
  try {
    costs = computeCompositeCosts(materials, known);
  } catch {
    return materials;
  }
  let changed = false;
  const next = materials.map((m) => {
    const cost = costs.get(normalizeMaterialId(m.id));
    if (cost === undefined || Math.abs(toNumber(m.defaultPrice) - cost) < 0.0005) return m;
    changed = true;
    return { ...m, defaultPrice: cost };
  });
  return changed ? next : materials;
}

/** Ids of composites that use any of `ids` as a direct component (for blocking deletes). */
export function findCompositesUsing(
  materials: readonly CompositeMaterialLike[],
  ids: readonly string[]
): Array<{ id: string; name: string }> {
  const wanted = new Set(ids.map(normalizeMaterialId));
  const out: Array<{ id: string; name: string }> = [];
  for (const m of materials) {
    const id = normalizeMaterialId(m.id);
    if (wanted.has(id) || !isCompositeKind(m.kind)) continue;
    if (normalizeComponents(m.components).some((c) => wanted.has(c.materialId))) {
      out.push({ id, name: String(m.name ?? id) });
    }
  }
  return out;
}

/** The stocked materials behind `qty` of a kit; a semi-finished one is stocked itself, so it is not opened. */
export function explodeComposite(
  materials: readonly CompositeMaterialLike[],
  id: string | number,
  qty = 1
): Map<string, number> {
  const nodes = toNodes(materials);
  const out = new Map<string, number>();
  const walk = (nid: string, q: number, depth: number) => {
    const node = nodes.get(nid);
    if (!node) return;
    if (node.kind !== 'kit' || depth > MAX_COMPOSITE_DEPTH) {
      out.set(nid, round3((out.get(nid) ?? 0) + q));
      return;
    }
    for (const c of node.components) walk(c.materialId, (q * c.qty) / node.yieldQty, depth + 1);
  };
  walk(normalizeMaterialId(id), qty, 0);
  return out;
}

/** What making `qty` of a semi-finished material takes by its recipe. */
export function recipeParts(materials: readonly CompositeMaterialLike[], id: string | number, qty: number): Map<string, number> {
  const material = materials.find((m) => normalizeMaterialId(m.id) === normalizeMaterialId(id));
  const out = new Map<string, number>();
  if (!material) return out;
  for (const c of normalizeComponents(material.components)) {
    for (const [part, q] of explodeComposite(materials, c.materialId, (qty * c.qty) / normalizeYieldQty(material.yieldQty))) {
      out.set(part, round3((out.get(part) ?? 0) + q));
    }
  }
  return out;
}
