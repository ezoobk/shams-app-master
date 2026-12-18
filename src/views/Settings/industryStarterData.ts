import type { EstimateCategory, MasterItem, MasterMaterial, WorkTemplate, WorksOf } from '../../types';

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
  workTemplates: WorkTemplate[];
}

/**
 * Loads an industry's starter catalog into a tenant's own: appends what is missing (never overwriting),
 * and rewrites the starter ids that items and templates point at to the tenant rows they landed on,
 * so a starter template keeps working when the tenant already had a section, item or material of the
 * same name. A template whose name is taken is skipped; a template stage or item that cannot be
 * resolved is dropped.
 */
export function mergeStarterCatalog(existing: StarterCatalog, starter: StarterCatalog): StarterCatalog {
  const estimateCategories = mergeStarterRows(existing.estimateCategories, starter.estimateCategories);
  const masterMaterials = mergeStarterRows(existing.masterMaterials, starter.masterMaterials);
  const worksOf = mergeStarterRows(existing.worksOf, starter.worksOf);
  const catIds = resolveIds(estimateCategories, starter.estimateCategories);
  const matIds = resolveIds(masterMaterials, starter.masterMaterials);
  const sectionIds = resolveIds(worksOf, starter.worksOf);

  // Items belong to a section: match a same-named item only within the section it lands in.
  const starterItems = starter.masterItems
    .map((it) => ({ ...it, worksOfId: sectionIds.get(String(it.worksOfId)) ?? '' }))
    .filter((it) => it.worksOfId !== '');
  const itemIds = new Map<string, string>();
  const masterItems = [...existing.masterItems];
  starterItems.forEach((it) => {
    const hit =
      masterItems.find((m) => String(m.id) === String(it.id)) ??
      masterItems.find((m) => String(m.worksOfId) === it.worksOfId && norm(m.name) === norm(it.name));
    if (hit) {
      itemIds.set(String(it.id), String(hit.id));
    } else {
      masterItems.push(it);
      itemIds.set(String(it.id), String(it.id));
    }
  });

  const takenNames = new Set(existing.workTemplates.map((t) => norm(t.name)));
  const takenIds = new Set(existing.workTemplates.map((t) => String(t.id)));
  let nextOrder = existing.workTemplates.reduce((max, t) => Math.max(max, Number(t.orderIndex) || 0), 0);
  const additions: WorkTemplate[] = [];
  starter.workTemplates.forEach((t) => {
    if (takenIds.has(String(t.id)) || takenNames.has(norm(t.name))) return;
    const sections = t.sections
      .map((sec) => ({
        worksOfId: sectionIds.get(String(sec.worksOfId)) ?? '',
        items: sec.items
          .map((it) => ({
            ...it,
            masterItemId: itemIds.get(String(it.masterItemId)) ?? '',
            defaultMaterialId:
              it.defaultMaterialId == null ? it.defaultMaterialId : (matIds.get(String(it.defaultMaterialId)) ?? null),
          }))
          .filter((it) => it.masterItemId !== ''),
      }))
      .filter((sec) => sec.worksOfId !== '');
    if (sections.length === 0) return;
    nextOrder += 1;
    additions.push({
      ...t,
      categoryId: t.categoryId ? (catIds.get(String(t.categoryId)) ?? null) : null,
      sections,
      orderIndex: nextOrder,
    });
  });

  return {
    estimateCategories,
    masterMaterials,
    worksOf,
    masterItems,
    workTemplates: [...existing.workTemplates, ...additions],
  };
}
