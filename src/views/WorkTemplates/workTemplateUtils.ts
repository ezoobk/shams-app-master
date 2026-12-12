import type { MasterItem, WorkTemplate, WorkTemplateItem, WorkTemplateSection, WorksOf } from '../../types';

/** Structure that estimates copy from a template: when it changes, the template's version goes up. */
export function templateStructureKey(sections: ReadonlyArray<WorkTemplateSection>): string {
  return JSON.stringify(
    sections.map((s) => ({
      w: String(s.worksOfId),
      i: (s.items || []).map((it) => ({
        m: String(it.masterItemId),
        d: it.defaultMaterialId == null || it.defaultMaterialId === '' ? null : String(it.defaultMaterialId),
        q: Number(it.defaultQty) || 0,
      })),
    }))
  );
}

/** Library items of one section, in the order the Works page keeps them. */
export function sectionLibraryItems(worksOfId: string, masterItems: ReadonlyArray<MasterItem>): MasterItem[] {
  return masterItems
    .filter((i) => String(i.worksOfId) === String(worksOfId))
    .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
}

/** Drops sections and items that were deleted from the shared library since the template was saved. */
export function pruneTemplateSections(
  sections: ReadonlyArray<WorkTemplateSection>,
  worksOf: ReadonlyArray<WorksOf>,
  masterItems: ReadonlyArray<MasterItem>
): WorkTemplateSection[] {
  const sectionIds = new Set(worksOf.map((w) => String(w.id)));
  const itemIds = new Set(masterItems.map((i) => String(i.id)));
  return sections
    .filter((s) => sectionIds.has(String(s.worksOfId)))
    .map((s) => ({ ...s, items: (s.items || []).filter((it) => itemIds.has(String(it.masterItemId))) }));
}

/** A section as first added to a template: every library item of it, without defaults. */
export function newTemplateSection(worksOfId: string, masterItems: ReadonlyArray<MasterItem>): WorkTemplateSection {
  return {
    worksOfId,
    items: sectionLibraryItems(worksOfId, masterItems).map((i) => ({ masterItemId: String(i.id), defaultQty: 0 })),
  };
}

/**
 * Turns an item on or off inside a template section. Items keep the library order, and an item turned
 * back on gets back nothing it had before (no defaults).
 */
export function toggleTemplateItem(
  section: WorkTemplateSection,
  masterItemId: string,
  masterItems: ReadonlyArray<MasterItem>
): WorkTemplateSection {
  const current = section.items || [];
  if (current.some((it) => String(it.masterItemId) === String(masterItemId))) {
    return { ...section, items: current.filter((it) => String(it.masterItemId) !== String(masterItemId)) };
  }
  const byId = new Map(current.map((it) => [String(it.masterItemId), it] as const));
  byId.set(String(masterItemId), { masterItemId: String(masterItemId), defaultQty: 0 });
  const items: WorkTemplateItem[] = sectionLibraryItems(section.worksOfId, masterItems)
    .map((i) => byId.get(String(i.id)))
    .filter((it): it is WorkTemplateItem => Boolean(it));
  return { ...section, items };
}

export function moveInArray<T>(list: ReadonlyArray<T>, index: number, direction: 'up' | 'down'): T[] {
  const next = [...list];
  const target = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= next.length || target < 0 || target >= next.length) return next;
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** "مطبخ" → "مطبخ (نسخة)", then "مطبخ (نسخة 2)"… avoiding names already taken. */
export function copyTemplateName(name: string, existingNames: ReadonlyArray<string>): string {
  const taken = new Set(existingNames.map((n) => n.trim()));
  const base = `${name.trim()} (نسخة)`;
  if (!taken.has(base)) return base;
  for (let n = 2; ; n += 1) {
    const candidate = `${name.trim()} (نسخة ${n})`;
    if (!taken.has(candidate)) return candidate;
  }
}

export function isTemplateNameTaken(name: string, templates: ReadonlyArray<WorkTemplate>, ownId?: string): boolean {
  const wanted = name.trim();
  return templates.some((t) => t.id !== ownId && t.name.trim() === wanted);
}

/** The record to store for an edited template: its version goes up only when its structure changed. */
export function finalizeTemplate(
  draft: WorkTemplate,
  original: WorkTemplate | undefined,
  worksOf: ReadonlyArray<WorksOf>,
  masterItems: ReadonlyArray<MasterItem>
): WorkTemplate {
  const sections = pruneTemplateSections(draft.sections || [], worksOf, masterItems).map((s) => ({
    worksOfId: String(s.worksOfId),
    items: s.items.map((it) => {
      const material = it.defaultMaterialId == null || it.defaultMaterialId === '' ? null : it.defaultMaterialId;
      return { masterItemId: String(it.masterItemId), defaultMaterialId: material, defaultQty: material ? Math.max(0, Number(it.defaultQty) || 0) : 0 };
    }),
  }));
  const profit = draft.defaultProfitPercentage;
  const base: WorkTemplate = {
    ...draft,
    name: draft.name.trim(),
    categoryId: draft.categoryId || null,
    defaultProfitPercentage: profit === null || profit === undefined || Number.isNaN(Number(profit)) ? null : Number(profit),
    isActive: draft.isActive !== false,
    sections,
  };
  if (!original) return { ...base, version: 1 };
  const changed = templateStructureKey(sections) !== templateStructureKey(original.sections || []);
  const version = Math.max(1, Number(original.version) || 1);
  return { ...base, version: changed ? version + 1 : version };
}
