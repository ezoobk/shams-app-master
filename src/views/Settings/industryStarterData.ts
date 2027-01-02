import type { EstimateCategory, MasterItem, MasterMaterial, WorksOf } from '../../types';

/**
 * Appends starter rows whose id or name is not already present, leaving existing rows untouched,
 * so loading an industry's starter catalog is idempotent and never overwrites tenant data.
 */
export function mergeStarterRows<T extends { id: string | number; name?: string }>(
  existing: ReadonlyArray<T>,
  starter: ReadonlyArray<T>
): T[] {
  const ids = new Set(existing.map((r) => String(r.id)));
  const names = new Set(
    existing.map((r) => String(r.name ?? '').trim().toLowerCase()).filter((n) => n !== '')
  );
  const additions = starter.filter((row) => {
    const name = String(row.name ?? '').trim().toLowerCase();
    return !ids.has(String(row.id)) && (name === '' || !names.has(name));
  });
  return [...existing, ...additions];
}

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();

/** Maps each starter row to the tenant row it lands on: the same id, else the same name. */
function resolveIds<T extends { id: string | number; name?: string }>(
  merged: ReadonlyArray<T>,
  starter: ReadonlyArray<T>,
  sameScope: (a: T, b: T) => boolean = () => true
): Map<string, string> {
  const map = new Map<string, string>();
  starter.forEach((row) => {
    const hit =
      merged.find((m) => String(m.id) === String(row.id)) ??
      merged.find((m) => norm(m.name) !== '' && norm(m.name) === norm(row.name) && sameScope(m, row));
    if (hit) map.set(String(row.id), String(hit.id));
  });
  return map;
}

export interface StarterCatalog {
  estimateCategories: EstimateCategory[];
  masterMaterials: MasterMaterial[];
  worksOf: WorksOf[];
  masterItems: MasterItem[];
}

/**
 * Loads an industry's starter catalog into a tenant's own: appends what is missing (never overwriting).
 * Starter items and materials follow their section to the tenant row it landed on, so a same-named section the tenant
 * already had receives them.
 */
export function mergeStarterCatalog(existing: StarterCatalog, starter: StarterCatalog): StarterCatalog {
  const estimateCategories = mergeStarterRows(existing.estimateCategories, starter.estimateCategories);
  const worksOf = mergeStarterRows(existing.worksOf, starter.worksOf);
  const sectionIds = resolveIds(worksOf, starter.worksOf);
  const masterMaterials = mergeStarterRows(
    existing.masterMaterials,
    starter.masterMaterials.map((m) =>
      m.worksOfIds ? { ...m, worksOfIds: m.worksOfIds.flatMap((id) => sectionIds.get(id) ?? []) } : m
    )
  );

  // Items belong to a section: match a same-named item only within the section it lands in.
  const starterItems = starter.masterItems
    .map((it) => ({ ...it, worksOfId: sectionIds.get(String(it.worksOfId)) ?? '' }))
    .filter((it) => it.worksOfId !== '');
  const masterItems = [...existing.masterItems];
  starterItems.forEach((it) => {
    const hit =
      masterItems.find((m) => String(m.id) === String(it.id)) ??
      masterItems.find((m) => String(m.worksOfId) === it.worksOfId && norm(m.name) === norm(it.name));
    if (!hit) masterItems.push(it);
  });

  return {
    estimateCategories,
    masterMaterials,
    worksOf,
    masterItems,
  };
}
