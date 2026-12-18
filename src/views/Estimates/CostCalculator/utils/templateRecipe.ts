import type { EstimateMaterial, MasterItem, MasterMaterial, WorkTemplate, WorksOf } from '../../../../types';
import { normalizeCalculatorText } from './costCalculatorMath';

/**
 * Estimates built from a work template (docs/design/work-templates.md): building the rows, comparing an
 * estimate with a newer version of its template, and merging that version in ("تحديث الوصفة").
 *
 * A row "belongs" to a template item when it sits in that item's section and its `itemName` is the item's
 * name, which is how the calculator has always tied rows to library items.
 */

export interface RecipeLibrary {
  worksOf: ReadonlyArray<WorksOf>;
  masterItems: ReadonlyArray<MasterItem>;
  masterMaterials: ReadonlyArray<MasterMaterial>;
}

let rowSeq = 0;
const newRowId = () => Date.now() * 1000 + (rowSeq++ % 1000);

const sameText = (a?: string | null, b?: string | null) => normalizeCalculatorText(a) === normalizeCalculatorText(b);

/** A row holds a material once it names one or carries a quantity. */
export function isRowFilled(row: EstimateMaterial): boolean {
  return (row.name || '').trim() !== '' || Number(row.qty) > 0;
}

function itemName(masterItemId: string, lib: RecipeLibrary): string | null {
  return lib.masterItems.find((i) => String(i.id) === String(masterItemId))?.name ?? null;
}

/** Template sections still in the library, in template order. */
export function templateSectionIds(template: WorkTemplate, lib: RecipeLibrary): string[] {
  const known = new Set(lib.worksOf.map((w) => String(w.id)));
  return (template.sections || []).map((s) => String(s.worksOfId)).filter((id) => known.has(id));
}

/** One row for a template item: empty, or holding the item's default material and quantity. */
function templateRow(
  worksOfId: string,
  name: string,
  defaultMaterialId: string | number | null | undefined,
  defaultQty: number | undefined,
  lib: RecipeLibrary
): EstimateMaterial {
  const material =
    defaultMaterialId == null || defaultMaterialId === ''
      ? undefined
      : lib.masterMaterials.find((m) => String(m.id) === String(defaultMaterialId));
  return {
    id: newRowId(),
    itemName: name,
    name: material ? material.shortName || material.name : '',
    fullName: material ? material.name : undefined,
    qty: material ? Math.max(0, Number(defaultQty) || 0) : 0,
    unit: material ? material.unit || '' : '',
    worksOf: worksOfId,
    price: material ? Number(material.defaultPrice) || 0 : 0,
    masterId: material ? material.id : null,
    isVisible: true,
  };
}

/** The rows of a new estimate built from a template, section by section in template order. */
export function buildTemplateMaterials(template: WorkTemplate, lib: RecipeLibrary): EstimateMaterial[] {
  const sectionIds = new Set(templateSectionIds(template, lib));
  const rows: EstimateMaterial[] = [];
  (template.sections || []).forEach((section) => {
    const sectionId = String(section.worksOfId);
    if (!sectionIds.has(sectionId)) return;
    (section.items || []).forEach((it) => {
      const name = itemName(String(it.masterItemId), lib);
      if (name) rows.push(templateRow(sectionId, name, it.defaultMaterialId, it.defaultQty, lib));
    });
  });
  return rows;
}

/** Empty rows for every library item of a section added to one estimate by hand. */
export function librarySectionRows(worksOfId: string, lib: RecipeLibrary): EstimateMaterial[] {
  return lib.masterItems
    .filter((i) => String(i.worksOfId) === String(worksOfId))
    .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0))
    .map((i) => templateRow(String(worksOfId), i.name, null, 0, lib));
}

export interface RecipeRowRef {
  rowId: string | number;
  worksOfId: string;
  itemName: string;
  materialName: string;
}

export interface RecipeSectionRef {
  worksOfId: string;
  filledCount: number;
}

export interface RecipeDiff {
  /** Sections the template now has and the estimate does not. */
  addedSections: string[];
  /** New template items (in sections the estimate already has or is getting). */
  addedItems: Array<{ worksOfId: string; itemName: string }>;
  /** Empty rows that will take the template's new default material and quantity. */
  refreshedRows: RecipeRowRef[];
  /** Empty rows of items the template dropped: removed without asking. */
  removedEmptyRows: RecipeRowRef[];
  /** Filled rows of items the template dropped: the user decides (kept unless told otherwise). */
  removedFilledRows: RecipeRowRef[];
  /** Estimate sections the template no longer has (or never had, if added by hand): the user decides. */
  sectionsNotInTemplate: RecipeSectionRef[];
  /** The order of the shared sections differs from the template's. */
  orderChanged: boolean;
}

export function isRecipeDiffEmpty(diff: RecipeDiff): boolean {
  return (
    diff.addedSections.length === 0 &&
    diff.addedItems.length === 0 &&
    diff.refreshedRows.length === 0 &&
    diff.removedEmptyRows.length === 0 &&
    diff.removedFilledRows.length === 0 &&
    diff.sectionsNotInTemplate.length === 0 &&
    !diff.orderChanged
  );
}

const rowRef = (row: EstimateMaterial): RecipeRowRef => ({
  rowId: row.id,
  worksOfId: String(row.worksOf),
  itemName: row.itemName || '',
  materialName: row.name || '',
});

/** Whether a template item would give an empty row a material (its default still exists in the library). */
function givesDefaultMaterial(
  defaultMaterialId: string | number | null | undefined,
  lib: RecipeLibrary
): boolean {
  if (defaultMaterialId == null || defaultMaterialId === '') return false;
  return lib.masterMaterials.some((m) => String(m.id) === String(defaultMaterialId));
}

/** What merging the template's current version into the estimate would change. */
export function diffRecipe(
  materials: ReadonlyArray<EstimateMaterial>,
  sectionIds: ReadonlyArray<string>,
  template: WorkTemplate,
  lib: RecipeLibrary
): RecipeDiff {
  const tplSectionIds = templateSectionIds(template, lib);
  const tplSet = new Set(tplSectionIds);
  const current = sectionIds.map(String);
  const currentSet = new Set(current);

  const diff: RecipeDiff = {
    addedSections: tplSectionIds.filter((id) => !currentSet.has(id)),
    addedItems: [],
    refreshedRows: [],
    removedEmptyRows: [],
    removedFilledRows: [],
    sectionsNotInTemplate: current
      .filter((id) => !tplSet.has(id))
      .map((id) => ({
        worksOfId: id,
        filledCount: materials.filter((m) => String(m.worksOf) === id && isRowFilled(m)).length,
      })),
    orderChanged: false,
  };

  const sharedInEstimate = current.filter((id) => tplSet.has(id));
  const sharedInTemplate = tplSectionIds.filter((id) => currentSet.has(id));
  diff.orderChanged = sharedInEstimate.join('|') !== sharedInTemplate.join('|');

  (template.sections || []).forEach((section) => {
    const sectionId = String(section.worksOfId);
    if (!tplSet.has(sectionId)) return;
    const sectionRows = materials.filter((m) => String(m.worksOf) === sectionId);
    const tplNames: string[] = [];
    (section.items || []).forEach((it) => {
      const name = itemName(String(it.masterItemId), lib);
      if (!name) return;
      tplNames.push(name);
      const row = sectionRows.find((m) => sameText(m.itemName, name));
      if (!row) {
        diff.addedItems.push({ worksOfId: sectionId, itemName: name });
      } else if (!isRowFilled(row) && givesDefaultMaterial(it.defaultMaterialId, lib)) {
        diff.refreshedRows.push(rowRef(row));
      }
    });
    if (!currentSet.has(sectionId)) return;
    // Rows tied to a library item of this section that the template no longer lists.
    sectionRows.forEach((row) => {
      const name = row.itemName || '';
      if (!name.trim() || tplNames.some((n) => sameText(n, name))) return;
      const isLibraryItem = lib.masterItems.some(
        (i) => String(i.worksOfId) === sectionId && sameText(i.name, name)
      );
      if (!isLibraryItem) return;
      (isRowFilled(row) ? diff.removedFilledRows : diff.removedEmptyRows).push(rowRef(row));
    });
  });

  return diff;
}

export interface RecipeChoices {
  /** Filled rows to delete although the template dropped their item (others are kept). */
  dropFilledRowIds: ReadonlySet<string | number>;
  /** Sections outside the template to keep (others are removed with their rows). */
  keepSectionIds: ReadonlySet<string>;
}

/**
 * Default choices remove nothing the user can see: every filled row and every section outside the template
 * stays (a section may have been added to this estimate by hand, which the estimate cannot tell apart).
 */
export function defaultRecipeChoices(diff: RecipeDiff): RecipeChoices {
  return {
    dropFilledRowIds: new Set(),
    keepSectionIds: new Set(diff.sectionsNotInTemplate.map((s) => s.worksOfId)),
  };
}

/**
 * Merges the template's current version into the estimate: filled rows are never changed, empty rows of
 * template items take the new defaults, new sections and items are added, and the sections follow the
 * template order with any kept non-template sections after them.
 */
export function applyRecipeUpdate(
  materials: ReadonlyArray<EstimateMaterial>,
  sectionIds: ReadonlyArray<string>,
  template: WorkTemplate,
  lib: RecipeLibrary,
  choices: RecipeChoices
): { materials: EstimateMaterial[]; sectionIds: string[] } {
  const diff = diffRecipe(materials, sectionIds, template, lib);
  const dropRow = new Set<string | number>([
    ...diff.removedEmptyRows.map((r) => r.rowId),
    ...[...choices.dropFilledRowIds],
  ]);
  const refresh = new Set(diff.refreshedRows.map((r) => r.rowId));
  const tplSectionIds = templateSectionIds(template, lib);
  const extraSections = sectionIds
    .map(String)
    .filter((id) => !tplSectionIds.includes(id) && choices.keepSectionIds.has(id));
  const finalSectionIds = [...tplSectionIds, ...extraSections];
  const finalSet = new Set(finalSectionIds);

  const listed = new Set(sectionIds.map(String));
  // Drop chosen rows and the rows of removed sections; rows of sections never listed stay untouched.
  const kept = materials.filter(
    (m) => !dropRow.has(m.id) && (!m.worksOf || finalSet.has(String(m.worksOf)) || !listed.has(String(m.worksOf)))
  );
  const result: EstimateMaterial[] = [];
  const used = new Set<string | number>();

  finalSectionIds.forEach((sectionId) => {
    const rows = kept.filter((m) => String(m.worksOf) === sectionId);
    const section = (template.sections || []).find((s) => String(s.worksOfId) === sectionId);
    (section?.items || []).forEach((it) => {
      const name = itemName(String(it.masterItemId), lib);
      if (!name) return;
      const row = rows.find((m) => !used.has(m.id) && sameText(m.itemName, name));
      if (!row) {
        result.push(templateRow(sectionId, name, it.defaultMaterialId, it.defaultQty, lib));
        return;
      }
      used.add(row.id);
      result.push(
        refresh.has(row.id)
          ? { ...templateRow(sectionId, name, it.defaultMaterialId, it.defaultQty, lib), id: row.id }
          : row
      );
    });
    rows.forEach((row) => {
      if (used.has(row.id)) return;
      used.add(row.id);
      result.push(row);
    });
  });
  // Rows of sections that were never in the estimate's list (e.g. a deleted section) stay at the end.
  kept.forEach((row) => {
    if (!used.has(row.id)) result.push(row);
  });

  return { materials: result, sectionIds: finalSectionIds };
}

/**
 * Adds items typed in an estimate to its template (after they were added to the library), each with the
 * row's material and quantity as the default. Items already in the template, or in a section the template
 * does not have, are skipped. The version goes up only when something was added.
 */
export function addItemsToTemplate(
  template: WorkTemplate,
  items: ReadonlyArray<{ worksOfId: string; name: string }>,
  rows: ReadonlyArray<EstimateMaterial>,
  masterItems: ReadonlyArray<MasterItem>
): WorkTemplate {
  let added = false;
  const sections = (template.sections || []).map((section) => {
    const wanted = items.filter((it) => String(it.worksOfId) === String(section.worksOfId));
    if (wanted.length === 0) return section;
    const next = [...(section.items || [])];
    wanted.forEach((it) => {
      const master = masterItems.find((m) => String(m.worksOfId) === String(it.worksOfId) && sameText(m.name, it.name));
      if (!master || next.some((x) => String(x.masterItemId) === String(master.id))) return;
      const row = rows.find((r) => String(r.worksOf) === String(it.worksOfId) && sameText(r.itemName, it.name));
      const materialId = row?.masterId ?? null;
      next.push({
        masterItemId: String(master.id),
        defaultMaterialId: materialId,
        defaultQty: materialId ? Math.max(0, Number(row?.qty) || 0) : 0,
      });
      added = true;
    });
    return { ...section, items: next };
  });
  return added ? { ...template, sections, version: (Number(template.version) || 1) + 1 } : template;
}

/**
 * "حفظ كقالب": a new template from an estimate. An estimate with its own section list keeps those
 * sections, in order, with every library item it lists; any other estimate keeps only the sections and
 * items it actually filled. A filled row's material and quantity become the item's defaults.
 */
export function templateFromEstimate(params: {
  id: string;
  name: string;
  materials: ReadonlyArray<EstimateMaterial>;
  sectionIds: ReadonlyArray<string> | null;
  categoryId?: string | null;
  profitPercentage?: number | null;
  orderIndex: number;
  lib: RecipeLibrary;
}): WorkTemplate {
  const { materials, sectionIds, lib } = params;
  const known = (id: string) => lib.worksOf.some((w) => String(w.id) === id);
  const usedSections = (rows: ReadonlyArray<EstimateMaterial>) =>
    lib.worksOf.map((w) => String(w.id)).filter((id) => rows.some((r) => String(r.worksOf ?? '') === id));
  const keepAll = Array.isArray(sectionIds);
  const rows = keepAll ? materials : materials.filter(isRowFilled);
  const order = (keepAll ? [...sectionIds] : usedSections(rows)).filter(known);

  const sections = order.map((worksOfId) => {
    const items: WorkTemplate['sections'][number]['items'] = [];
    rows
      .filter((r) => String(r.worksOf ?? '') === worksOfId)
      .forEach((r) => {
        const item = lib.masterItems.find(
          (i) => String(i.worksOfId) === worksOfId && sameText(i.name, r.itemName)
        );
        if (!item || items.some((it) => it.masterItemId === String(item.id))) return;
        const filled = isRowFilled(r);
        const material = filled && r.masterId != null && r.masterId !== '' ? r.masterId : null;
        items.push({
          masterItemId: String(item.id),
          ...(material != null ? { defaultMaterialId: material } : {}),
          ...(filled && Number(r.qty) > 0 ? { defaultQty: Number(r.qty) } : {}),
        });
      });
    return { worksOfId, items };
  });

  return {
    id: params.id,
    name: params.name.trim(),
    categoryId: params.categoryId || null,
    sections,
    defaultProfitPercentage: params.profitPercentage ?? null,
    isActive: true,
    orderIndex: params.orderIndex,
    version: 1,
  };
}
