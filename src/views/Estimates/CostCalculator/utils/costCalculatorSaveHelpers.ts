import { isCompositeKind } from '../../../../config/compositeMaterials';
import type {
  EditableEstimateItem,
  Estimate,
  EstimateMaterial,
  MasterItem,
  MasterMaterial,
  WorkOrderItem,
  WorkOrderSectionStatus,
  WorksOf,
} from '../../../../types';
import type { MissingStructureItem, MissingStructureSection, PriceChangeEntry } from '../types';
import { didSectionMaterialsChange, normalizeCalculatorText } from './costCalculatorMath';
import { hasOwnSections, itemSections } from '../../../../utils/itemSections';

export function analyzeMissingStructure(
  cleanedMaterials: ReadonlyArray<EstimateMaterial>,
  worksOf: ReadonlyArray<WorksOf>,
  masterItems: ReadonlyArray<MasterItem>
): { missingSections: MissingStructureSection[]; missingItems: MissingStructureItem[] } {
  const missingSections: MissingStructureSection[] = [];
  const missingItems: MissingStructureItem[] = [];

  cleanedMaterials.forEach((mat) => {
    const matWorksOf = mat.worksOf;
    if (!matWorksOf) return;
    if (!worksOf.some((w) => w.id === matWorksOf)) {
      if (!missingSections.some((s) => s.id === matWorksOf)) {
        missingSections.push({
          id: matWorksOf,
          name: `قسم غير معروف (${matWorksOf.substring(0, 4)})`,
          action: 'delete',
        });
      }
      return;
    }

    const iName = (mat.itemName || '').trim();
    if (
      iName !== '' &&
      !masterItems.some(
        (i) =>
          i.worksOfId === matWorksOf &&
          normalizeCalculatorText(i.name) === normalizeCalculatorText(iName)
      ) &&
      !missingItems.some(
        (item) =>
          item.worksOfId === matWorksOf &&
          normalizeCalculatorText(item.name) === normalizeCalculatorText(iName)
      )
    ) {
      missingItems.push({
        worksOfId: matWorksOf,
        name: iName,
        sectionName: worksOf.find((w) => w.id === matWorksOf)?.name,
        action: 'delete',
      });
    }
  });

  return { missingSections, missingItems };
}

export function reconcileSavedMastersAndItems(params: {
  finalMaterials: EstimateMaterial[];
  resolvedChanges: ReadonlyArray<PriceChangeEntry>;
  masterMaterials: ReadonlyArray<MasterMaterial>;
  masterItems: ReadonlyArray<MasterItem>;
  itemsToNotSave: ReadonlyArray<{ worksOfId: string; name: string }>;
}): { updatedMasters: MasterMaterial[]; updatedMasterItems: MasterItem[] } {
  const { finalMaterials, resolvedChanges, masterMaterials, masterItems, itemsToNotSave } = params;
  const updatedMasters = masterMaterials.map((m) => ({ ...m }));
  // Composite (kit) prices are server-maintained from their components: never write them back.
  const isWritableMaster = (idx: number) => idx !== -1 && !isCompositeKind(updatedMasters[idx].kind);
  const updatedMasterItems = [...masterItems];

  resolvedChanges.forEach((change) => {
    const cleanChangeId = String(change.masterId ?? '').replace(/\.0$/, '').trim();
    if (change.action === 'modify') {
      finalMaterials[change.idx].price = change.modifiedPrice;
      const masterIdx = updatedMasters.findIndex(
        (m) => String(m.id).replace(/\.0$/, '').trim() === cleanChangeId
      );
      if (isWritableMaster(masterIdx)) {
        updatedMasters[masterIdx].defaultPrice = change.modifiedPrice;
      }
    } else if (change.action === 'update') {
      const masterIdx = updatedMasters.findIndex(
        (m) => String(m.id).replace(/\.0$/, '').trim() === cleanChangeId
      );
      if (isWritableMaster(masterIdx)) {
        updatedMasters[masterIdx].defaultPrice = change.newPrice;
      }
    } else if (change.action === 'revert') {
      finalMaterials[change.idx].price = change.oldPrice;
    }
  });

  finalMaterials.forEach((mat, idx) => {
    const iName = (mat.itemName || '').trim();
    if (iName !== '' && mat.worksOf) {
      const existingItem = updatedMasterItems.find(
        (i) =>
          i.worksOfId === mat.worksOf &&
          normalizeCalculatorText(i.name) === normalizeCalculatorText(iName)
      );
      const shouldSkip = itemsToNotSave.some(
        (it) =>
          it.worksOfId === mat.worksOf &&
          normalizeCalculatorText(it.name) === normalizeCalculatorText(iName)
      );
      if (!existingItem && !shouldSkip) {
        updatedMasterItems.push({ id: `I${Date.now() + idx}`, worksOfId: mat.worksOf, name: iName });
      }
    }

    const matName = mat.name.trim();
    if (matName === '' || mat.masterId) return;
    const existingByName = updatedMasters.find(
      (m) => normalizeCalculatorText(m.name) === normalizeCalculatorText(matName)
    );
    if (!existingByName) {
      const newMasterId = Date.now() + idx;
      updatedMasters.push({
        id: newMasterId,
        name: matName,
        defaultPrice: Number(mat.price),
        unit: mat.unit || 'قطعة',
      });
      finalMaterials[idx].masterId = newMasterId;
    } else {
      finalMaterials[idx].masterId = existingByName.id;
    }
  });

  return { updatedMasters, updatedMasterItems };
}

export function applyWorkOrderQualityGuard(params: {
  asNew: boolean;
  editingEstimate: EditableEstimateItem;
  estimateData: Estimate;
  finalWOItem: WorkOrderItem;
  worksOf: ReadonlyArray<WorksOf>;
}): {
  finalWOItem: WorkOrderItem;
  revertedSectionNames: string[];
  /** Stages a template product gained (tracked as not done) or lost (status dropped) in this save. */
  addedSectionNames: string[];
  droppedSectionNames: string[];
} {
  const { asNew, editingEstimate, estimateData, finalWOItem, worksOf } = params;
  const revertedSectionNames: string[] = [];
  const addedSectionNames: string[] = [];
  const droppedSectionNames: string[] = [];
  if (asNew) return { finalWOItem, revertedSectionNames, addedSectionNames, droppedSectionNames };
  // A product built from a work template tracks only its own stages (docs/design/work-templates.md).
  const ownSections = hasOwnSections(estimateData);
  const stages = itemSections(estimateData, worksOf || []);

  let existingStatuses: WorkOrderSectionStatus[] = Array.isArray(editingEstimate.sectionStatuses)
    ? [...editingEstimate.sectionStatuses]
    : [];

  if (
    existingStatuses.length === 0 &&
    (editingEstimate.mfgStatus === 'جاهز' || editingEstimate.status === 'جاهز')
  ) {
    existingStatuses = stages.map((w) => ({
      sectionId: w.id,
      sectionName: w.name,
      isCompleted: true,
      completedAt: editingEstimate.date || new Date().toISOString(),
    }));
  }

  if (ownSections) {
    const stageIds = new Set(stages.map((st) => st.id));
    existingStatuses.forEach((st) => {
      if (!stageIds.has(String(st.sectionId))) droppedSectionNames.push(st.sectionName);
    });
    const byId = new Map(existingStatuses.map((st) => [String(st.sectionId), st] as const));
    existingStatuses = stages.map((st) => {
      const found = byId.get(st.id);
      if (found) return { ...found, sectionName: st.isDeleted ? found.sectionName : st.name };
      if (Array.isArray(editingEstimate.sectionStatuses) && editingEstimate.sectionStatuses.length > 0) {
        addedSectionNames.push(st.name);
      }
      return { sectionId: st.id, sectionName: st.name, isCompleted: false };
    });
  }

  const dimensionsChanged =
    String(editingEstimate.length ?? '') !== String(estimateData.length ?? '') ||
    String(editingEstimate.width ?? '') !== String(estimateData.width ?? '') ||
    String(editingEstimate.height ?? '') !== String(estimateData.height ?? '') ||
    String(editingEstimate.chassis ?? '').trim() !== String(estimateData.chassis ?? '').trim();

  const updatedSectionStatuses = existingStatuses.map((sec) => {
    if (!sec.isCompleted) return sec;
    const oldEstimateMats = Array.isArray(editingEstimate.materials)
      ? (editingEstimate.materials as EstimateMaterial[])
      : [];
    const matsChanged = didSectionMaterialsChange(oldEstimateMats, estimateData.materials, sec.sectionId);
    if (matsChanged || dimensionsChanged) {
      revertedSectionNames.push(sec.sectionName);
      return { ...sec, isCompleted: false, completedAt: undefined, durationDays: undefined };
    }
    return sec;
  });

  const nextWOItem = { ...finalWOItem };
  if (revertedSectionNames.length > 0) {
    nextWOItem.sectionStatuses = updatedSectionStatuses;
    nextWOItem.mfgStatus = 'قيد التصنيع';
    nextWOItem.status = 'قيد التصنيع';
    nextWOItem.completedAt = undefined;
    nextWOItem.completionDays = undefined;
  } else if (existingStatuses.length > 0) {
    nextWOItem.sectionStatuses = updatedSectionStatuses;
    const allComplete =
      updatedSectionStatuses.length > 0 && updatedSectionStatuses.every((s) => s.isCompleted);
    if (!allComplete && (nextWOItem.mfgStatus === 'جاهز' || nextWOItem.status === 'جاهز')) {
      nextWOItem.mfgStatus = 'قيد التصنيع';
      nextWOItem.status = 'قيد التصنيع';
      nextWOItem.completedAt = undefined;
      nextWOItem.completionDays = undefined;
    }
  }

  return { finalWOItem: nextWOItem, revertedSectionNames, addedSectionNames, droppedSectionNames };
}
