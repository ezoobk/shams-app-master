import type {
  EditableEstimateItem,
  Estimate,
  EstimateCalculatorDraft,
  EstimateMaterial,
  EstimateSpecsDraft,
  MasterItem,
  MasterMaterial,
  WorksOf,
} from '../../../../types';
import type { SectionViewItem } from '../types';
import {
  getIndustryProfile,
  LEGACY_INDUSTRY,
  type ProductFieldConfig,
} from '../../../../config/industryProfiles';

export interface LocalPricingInput {
  materials: ReadonlyArray<{ qty?: number | string; price?: number | string }>;
  profitPercentage?: number | string;
  sellPrice?: number | string;
}

export interface LocalPricingOutput {
  totalCost: number;
  profit: number;
  profitPercentage: number;
  sellPrice: number;
}

export function normalizeCalculatorText(text?: string | number | null): string {
  return String(text ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

export function safeFiniteNumber(value: unknown): number {
  if (value === '' || value === null || value === undefined) return 0;
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

export function roundCurrency3(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 1000) / 1000;
}

export function roundPercent2(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

export function calcMaterialLineTotal(qty?: number | string, price?: number | string): number {
  const safeQty = Math.max(0, safeFiniteNumber(qty));
  const safePrice = Math.max(0, safeFiniteNumber(price));
  return roundCurrency3(safeQty * safePrice);
}

export function computeMaterialsTotalCost(
  materials: ReadonlyArray<{ qty?: number | string; price?: number | string }>
): number {
  if (!Array.isArray(materials) || materials.length === 0) return 0;
  const sum = materials.reduce((acc, mat) => acc + calcMaterialLineTotal(mat?.qty, mat?.price), 0);
  return roundCurrency3(sum);
}

/** What decides the price: the profit percentage, or a price the user fixed. */
export type PricingDriver = 'profitPercentage' | 'sellPrice';

export interface PricingBasis {
  driver: PricingDriver;
  /**
   * The unrounded percentage behind a saved price. The stored percentage has 2-3 decimals, so a price
   * worked out from it again drifts (1,030.000 became 1,030.001); this one gives back the same price.
   */
  exactPercentage: number | null;
}

/** The basis that reproduces `sellPrice` exactly for these materials. */
export function savedPriceBasis(
  materials: ReadonlyArray<{ qty?: number | string; price?: number | string }> | null | undefined,
  sellPrice: number | string | null | undefined
): PricingBasis {
  const price = safeFiniteNumber(sellPrice);
  if (price <= 0) return { driver: 'profitPercentage', exactPercentage: null };
  // Rounded once on the sum, as the server does.
  const cost = roundCurrency3(
    (materials || []).reduce((sum, m) => sum + safeFiniteNumber(m?.qty) * safeFiniteNumber(m?.price), 0)
  );
  // Without costed materials no percentage can lead back to the price, so the price itself decides.
  if (cost <= 0) return { driver: 'sellPrice', exactPercentage: null };
  return { driver: 'profitPercentage', exactPercentage: ((price - cost) / cost) * 100 };
}

/** The percentage to show for a saved price: the stored one, unless it does not belong to that price. */
export function shownPercentage(stored: number | string | null | undefined, exact: number): number | string {
  const isStored = stored !== undefined && stored !== null && stored !== '';
  return isStored && Math.abs(Number(stored) - exact) <= 0.01 ? stored : roundPercent2(exact);
}

/** The price or percentage to send to the server's calculation. */
export function pricingRequest(
  basis: PricingBasis,
  sellPrice: number | string,
  profitPercentage: number | string
): { sellPrice?: number; profitPercentage?: number } {
  if (basis.driver === 'sellPrice' && sellPrice !== '') return { sellPrice: Number(sellPrice) || 0 };
  if (basis.exactPercentage !== null) return { profitPercentage: basis.exactPercentage };
  return profitPercentage !== '' ? { profitPercentage: Number(profitPercentage) || 0 } : {};
}

export function computeEstimatePricingLocal({
  materials,
  profitPercentage,
  sellPrice,
}: LocalPricingInput): LocalPricingOutput {
  const totalCost = computeMaterialsTotalCost(materials);

  const hasProfitPct =
    profitPercentage !== undefined &&
    profitPercentage !== null &&
    profitPercentage !== '' &&
    Number.isFinite(Number(profitPercentage));

  const hasSellPrice =
    sellPrice !== undefined &&
    sellPrice !== null &&
    sellPrice !== '' &&
    Number.isFinite(Number(sellPrice));

  if (hasProfitPct) {
    const pct = Number(profitPercentage);
    const finalSellPrice = roundCurrency3(totalCost * (1 + pct / 100));
    const finalProfit = roundCurrency3(finalSellPrice - totalCost);
    return {
      totalCost,
      profit: finalProfit,
      profitPercentage: pct,
      sellPrice: finalSellPrice,
    };
  }

  if (hasSellPrice) {
    const finalSellPrice = roundCurrency3(Math.max(0, Number(sellPrice)));
    const finalProfit = roundCurrency3(finalSellPrice - totalCost);
    const finalProfitPercentage =
      totalCost > 0 ? roundPercent2(((finalSellPrice - totalCost) / totalCost) * 100) : 0;
    return {
      totalCost,
      profit: finalProfit,
      profitPercentage: finalProfitPercentage,
      sellPrice: finalSellPrice,
    };
  }

  return {
    totalCost,
    profit: 0,
    profitPercentage: 0,
    sellPrice: totalCost,
  };
}

export function computeSectionSubtotal(
  materials: ReadonlyArray<EstimateMaterial>,
  sectionId: string
): number {
  return (materials || [])
    .filter((m) => m.worksOf === sectionId)
    .reduce((sum, m) => sum + safeFiniteNumber(m.qty) * safeFiniteNumber(m.price), 0);
}

/**
 * Sections the calculator shows: every company section, or, for an estimate limited to some sections,
 * only its own sections in its own order. Sections still used by rows but gone from the list or the
 * library are added at the end (marked deleted when the library no longer has them).
 */
export function buildSectionsToRender(
  worksOf: ReadonlyArray<WorksOf>,
  materials: ReadonlyArray<EstimateMaterial>,
  sectionIds?: ReadonlyArray<string> | null
): SectionViewItem[] {
  if (Array.isArray(sectionIds)) {
    const listed: SectionViewItem[] = sectionIds.map((id) => {
      const found = (worksOf || []).find((w) => String(w.id) === String(id));
      return found ?? { id: String(id), name: `قسم محذوف (${String(id).substring(0, 6)})`, isDeleted: true };
    });
    const extra = [
      ...new Set(
        (materials || [])
          .map((m) => m.worksOf)
          .filter((w): w is string => typeof w === 'string' && w.length > 0 && !sectionIds.includes(w))
      ),
    ].map((id): SectionViewItem => {
      const found = (worksOf || []).find((w) => String(w.id) === id);
      return found ?? { id, name: `قسم محذوف (${id.substring(0, 6)})`, isDeleted: true };
    });
    return [...listed, ...extra];
  }
  const usedSectionIds = [
    ...new Set(
      (materials || [])
        .map((m) => m.worksOf)
        .filter((w): w is string => typeof w === 'string' && w.length > 0)
    ),
  ];
  return [
    ...(worksOf || []),
    ...usedSectionIds
      .filter((id) => !(worksOf || []).some((w) => w.id === id))
      .map((id) => ({
        id,
        name: `قسم محذوف (${id.substring(0, 6)})`,
        isDeleted: true,
      })),
  ];
}

function getNormalizedSectionMats(mats: ReadonlyArray<EstimateMaterial>, secId: string) {
  return (mats || [])
    .filter(
      (m) =>
        (String(m.worksOf || '') === String(secId) || (!m.worksOf && String(secId) === 'other')) &&
        m.isVisible !== false
    )
    .map((m) => ({
      name: (m.name || m.itemName || '').trim(),
      qty: Number(m.qty || 0),
      price: Number(m.price || 0),
      unit: (m.unit || '').trim(),
    }))
    .filter((m) => m.name !== '' || m.qty > 0)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function didSectionMaterialsChange(
  oldMats: ReadonlyArray<EstimateMaterial>,
  newMats: ReadonlyArray<EstimateMaterial>,
  secId: string
): boolean {
  const oldNorm = getNormalizedSectionMats(oldMats, secId);
  const newNorm = getNormalizedSectionMats(newMats, secId);
  if (oldNorm.length !== newNorm.length) return true;
  for (let i = 0; i < oldNorm.length; i++) {
    if (
      oldNorm[i].name !== newNorm[i].name ||
      oldNorm[i].qty !== newNorm[i].qty ||
      oldNorm[i].price !== newNorm[i].price ||
      oldNorm[i].unit !== newNorm[i].unit
    ) {
      return true;
    }
  }
  return false;
}

/** Has the material's price changed since an estimate used `price`? A stock average counts from 1%. */
export function isPriceOutdated(price: number, material: Pick<MasterMaterial, 'defaultPrice' | 'cardPrice'>): boolean {
  const current = Number(material.defaultPrice) || 0;
  if (material.cardPrice === undefined) return price !== current;
  return price !== material.cardPrice && Math.abs(price - current) > Math.abs(current) * 0.01;
}

export function findMasterMaterialMatch(
  mat: EstimateMaterial,
  masterMaterials: ReadonlyArray<MasterMaterial>
): MasterMaterial | null {
  if (!mat) return null;
  if (mat.masterId != null) {
    const cleanMasterId = String(mat.masterId).replace(/\.0$/, '').trim();
    const found = masterMaterials.find(
      (mm) => String(mm.id).replace(/\.0$/, '').trim() === cleanMasterId
    );
    if (found) return found;
  }
  const cleanName = (mat.name || mat.fullName || '').trim();
  if (cleanName) {
    const norm = normalizeCalculatorText(cleanName);
    const found = masterMaterials.find(
      (mm) =>
        normalizeCalculatorText(mm.name) === norm ||
        (mm.shortName && normalizeCalculatorText(mm.shortName) === norm)
    );
    if (found) return found;
  }
  return null;
}

/**
 * Validates the calculator specs: the description is always required, then every enabled required
 * product field (per the tenant's industry profile) must be filled — numbers must be > 0.
 * Defaults to the legacy trailers layout (all four slots required).
 */
export function areCalculatorSpecsValid(
  specs: EstimateSpecsDraft,
  fields: ProductFieldConfig[] = getIndustryProfile(LEGACY_INDUSTRY).productFields
): boolean {
  if ((specs.desc?.trim() ?? '') === '') return false;
  return fields
    .filter((f) => f.enabled && f.required)
    .every((f) => {
      const raw = specs[f.key];
      return f.type === 'number' ? Number(raw) > 0 : String(raw ?? '').trim() !== '';
    });
}

/**
 * Why an estimate about to be saved would have no price: nothing was added to it ('empty'), or what was
 * added costs nothing ('zero'). null when it has a price.
 */
export function missingEstimatePrice(
  materials: ReadonlyArray<EstimateMaterial>,
  sellPrice: number | string,
  driver: PricingBasis['driver']
): 'empty' | 'zero' | null {
  // Worked out here: the price on screen follows a moment after the last edit.
  const cost = materials.reduce((sum, m) => sum + (Number(m.qty) || 0) * (Number(m.price) || 0), 0);
  if (driver === 'sellPrice' && sellPrice !== '' ? Number(sellPrice) > 0 : cost > 0) return null;
  return materials.some((m) => (m.name || '').trim() !== '' && Number(m.qty) > 0) ? 'zero' : 'empty';
}

export function hasDuplicateEstimateSpecs(
  estimates: ReadonlyArray<Estimate>,
  specs: EstimateSpecsDraft,
  asNew: boolean,
  editingEstimateId?: string | number | null
): boolean {
  const currentId = asNew || editingEstimateId == null ? null : editingEstimateId;
  return (estimates || []).some(
    (est) =>
      est.id !== currentId &&
      normalizeCalculatorText(est.desc) === normalizeCalculatorText(specs.desc) &&
      normalizeCalculatorText(est.chassis) === normalizeCalculatorText(specs.chassis) &&
      Number(est.length) === Number(specs.length) &&
      Number(est.width) === Number(specs.width) &&
      Number(est.height) === Number(specs.height) &&
      normalizeCalculatorText(est.notes || '') === normalizeCalculatorText(specs.notes || '')
  );
}

export function buildInitialCalculatorMaterials(params: {
  initialDraft: EstimateCalculatorDraft | null;
  isSameEstimate: boolean;
  editingEstimate: EditableEstimateItem | null;
  masterItems: ReadonlyArray<MasterItem>;
  worksOf: ReadonlyArray<WorksOf>;
}): EstimateMaterial[] {
  const { initialDraft, isSameEstimate, editingEstimate, masterItems, worksOf } = params;
  let resultMaterials: EstimateMaterial[] = [];

  if (initialDraft && isSameEstimate) {
    resultMaterials = [...initialDraft.materials];
  } else if (editingEstimate) {
    const rawMats = (editingEstimate.materials || []) as EstimateMaterial[];
    const loadedMaterials: EstimateMaterial[] = rawMats.map((m) => ({
      ...m,
      isVisible: m.isVisible !== false,
    }));
    // An estimate with its own section list keeps exactly its own items: no other library item is added.
    const ownSections = Array.isArray(editingEstimate.sectionIds);
    masterItems.forEach((mItem) => {
      if (ownSections) return;
      const exists = loadedMaterials.some(
        (m) =>
          m.worksOf === mItem.worksOfId &&
          normalizeCalculatorText(m.itemName) === normalizeCalculatorText(mItem.name)
      );
      if (!exists) {
        loadedMaterials.push({
          id: Date.now() + Math.random(),
          itemName: mItem.name,
          name: '',
          qty: 0,
          unit: '',
          worksOf: mItem.worksOfId,
          price: 0,
          masterId: null,
          isVisible: true,
        });
      }
    });
    resultMaterials = loadedMaterials;
  } else {
    const initialMaterials: EstimateMaterial[] = masterItems.map((item, idx) => ({
      id: Date.now() + idx,
      itemName: item.name,
      name: '',
      qty: 0,
      unit: '',
      worksOf: item.worksOfId,
      price: 0,
      masterId: null,
      isVisible: true,
    }));
    resultMaterials =
      initialMaterials.length > 0
        ? initialMaterials
        : [
            {
              id: Date.now(),
              itemName: '',
              name: '',
              qty: 1,
              unit: 'قطعة',
              worksOf: worksOf[0]?.id || '',
              price: 0,
              masterId: null,
              isVisible: true,
            },
          ];
  }

  resultMaterials.sort((a, b) => {
    if (a.worksOf !== b.worksOf) {
      const aSectionIdx = worksOf.findIndex((w) => w.id === a.worksOf);
      const bSectionIdx = worksOf.findIndex((w) => w.id === b.worksOf);
      const aIdx = aSectionIdx !== -1 ? aSectionIdx : 999;
      const bIdx = bSectionIdx !== -1 ? bSectionIdx : 999;
      if (aIdx !== bIdx) return aIdx - bIdx;
    }
    const aMasterIdx = masterItems.findIndex(
      (i) =>
        i.worksOfId === a.worksOf &&
        normalizeCalculatorText(i.name) === normalizeCalculatorText(a.itemName || '')
    );
    const bMasterIdx = masterItems.findIndex(
      (i) =>
        i.worksOfId === b.worksOf &&
        normalizeCalculatorText(i.name) === normalizeCalculatorText(b.itemName || '')
    );
    if (aMasterIdx !== -1 && bMasterIdx !== -1) return aMasterIdx - bMasterIdx;
    if (aMasterIdx !== -1) return -1;
    if (bMasterIdx !== -1) return 1;
    return 0;
  });

  return resultMaterials;
}
