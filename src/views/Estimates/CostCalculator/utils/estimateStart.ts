import type { Estimate, EstimateMaterial, EstimateSpecsDraft, MasterItem, MasterMaterial, WorksOf } from '../../../../types';
import { savedPriceBasis, shownPercentage } from './costCalculatorMath';

/**
 * How a new estimate starts (this replaced work templates): blank with the sections the user ticks, or a
 * copy of a previous estimate at today's material prices. Either way the estimate keeps its own section
 * list (`sectionIds`), so its work order only tracks those stages.
 */

let rowSeq = 0;
const newRowId = () => Date.now() * 1000 + (rowSeq++ % 1000);

/** Empty rows for every library item of one section, in library order. */
export function librarySectionRows(worksOfId: string, masterItems: ReadonlyArray<MasterItem>): EstimateMaterial[] {
  return masterItems
    .filter((i) => String(i.worksOfId) === String(worksOfId))
    .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0))
    .map((i) => ({
      id: newRowId(),
      itemName: i.name,
      name: '',
      qty: 0,
      unit: '',
      worksOf: String(worksOfId),
      price: 0,
      masterId: null,
      isVisible: true,
    }));
}

/** The rows of an estimate after its company got its first sections: empty rows for the new sections' items. */
export function rowsWithNewSections(
  rows: ReadonlyArray<EstimateMaterial>,
  worksOf: ReadonlyArray<WorksOf>,
  masterItems: ReadonlyArray<MasterItem>
): EstimateMaterial[] {
  // A blank row that belongs to no section has nowhere to show.
  const kept = rows.filter((m) => m.worksOf || (m.itemName || '').trim() || (m.name || '').trim());
  const used = new Set(kept.map((m) => String(m.worksOf ?? '')));
  return [...kept, ...worksOf.filter((w) => !used.has(String(w.id))).flatMap((w) => librarySectionRows(String(w.id), masterItems))];
}

/**
 * A blank estimate limited to the ticked sections. Ticking every section keeps today's behaviour (no own
 * list, so sections added to the library later show up too).
 */
export function blankEstimateStart(
  selectedIds: ReadonlyArray<string>,
  worksOf: ReadonlyArray<WorksOf>,
  materials: ReadonlyArray<EstimateMaterial>
): { sectionIds: string[] | null; materials: EstimateMaterial[] } {
  const selected = new Set(selectedIds.map(String));
  const ordered = worksOf.map((w) => String(w.id)).filter((id) => selected.has(id));
  if (ordered.length === worksOf.length) return { sectionIds: null, materials: [...materials] };
  return {
    sectionIds: ordered,
    materials: materials.filter((m) => m.worksOf != null && selected.has(String(m.worksOf))),
  };
}

export interface CopiedEstimate {
  specs: EstimateSpecsDraft;
  materials: EstimateMaterial[];
  sectionIds: string[] | null;
  profitPercentage: number | string;
  /** The unrounded percentage behind the source's price, so an unchanged copy costs the same. */
  exactPercentage: number | null;
  /** Rows whose material price changed since the source estimate. */
  repricedCount: number;
}

/**
 * A new estimate from a previous one: its specs, sections, rows and profit percentage. Rows that point at a
 * library material take that material's current price; the customer, dates, number and attachments are not
 * copied.
 */
export function copyEstimateForNew(source: Estimate, masterMaterials: ReadonlyArray<MasterMaterial>): CopiedEstimate {
  let repricedCount = 0;
  const materials = (source.materials || []).map((m) => {
    const master =
      m.masterId == null || m.masterId === ''
        ? undefined
        : masterMaterials.find((mm) => String(mm.id) === String(m.masterId));
    const current = master ? Number(master.defaultPrice) || 0 : Number(m.price) || 0;
    if (master && current !== (Number(m.price) || 0)) repricedCount += 1;
    return { ...m, id: newRowId(), price: current, isVisible: m.isVisible !== false };
  });
  const profitPercentage = source.profitPercentage ?? 30;
  const saved = savedPriceBasis(source.materials, source.sellPrice).exactPercentage;
  // A stored percentage that does not belong to the stored price is copied as it is.
  const exactPercentage = saved !== null && shownPercentage(profitPercentage, saved) === profitPercentage ? saved : null;
  return {
    specs: {
      desc: source.desc || '',
      chassis: source.chassis || '',
      length: source.length ?? '',
      width: source.width ?? '',
      height: source.height ?? '',
      notes: source.notes || '',
      categoryId: source.categoryId || '',
    },
    materials,
    sectionIds: Array.isArray(source.sectionIds) ? source.sectionIds.map(String) : null,
    profitPercentage,
    exactPercentage,
    repricedCount,
  };
}
