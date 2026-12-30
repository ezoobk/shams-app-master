import { activeMaterials } from '../../../../config/materialDetails';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useEstimates } from '../../../../context/EstimatesContext';
import { useCostMaterials } from '../../../../hooks/useCostMaterials';
import { useMaterials } from '../../../../context/MaterialsContext';
import { useToast } from '../../../../context/ToastContext';
import type { Estimate, EstimateMaterial, EstimateSpecsDraft, MasterItem, MasterMaterial, WorksOf } from '../../../../types';
import type {
  MaterialModalState,
  NewMaterialFormState,
  PendingSaveState,
  PendingStructureState,
  PriceModalState,
} from '../types';
import { buildInitialCalculatorMaterials, normalizeCalculatorText } from '../utils/costCalculatorMath';
import { blankEstimateStart, copyEstimateForNew, librarySectionRows, rowsWithNewSections } from '../utils/estimateStart';
import { useCostCalculatorAttachments } from './useCostCalculatorAttachments';
import { useCostCalculatorPricing } from './useCostCalculatorPricing';

export function useCostCalculatorState() {
  const { estimates, estimateCategories, editingEstimate, editingContext, calculatorDraftRef } = useEstimates();
  const { setMasterMaterials, worksOf, setWorksOf, masterItems } = useMaterials();
  // Read-only: what is saved to the materials goes through setMasterMaterials' previous list.
  const masterMaterials = useCostMaterials();
  const toast = useToast();
  const confirm = useConfirm();

  const initialDraft = calculatorDraftRef.current;
  const isSameEstimate = Boolean(
    initialDraft && initialDraft.estimateId === (editingEstimate ? editingEstimate.id ?? null : null)
  );

  const [specs, setSpecs] = useState<EstimateSpecsDraft>(() => {
    if (initialDraft && isSameEstimate) return initialDraft.specs;
    if (editingEstimate) {
      return {
        desc: editingEstimate.desc || '',
        chassis: editingEstimate.chassis || '',
        length: editingEstimate.length ?? '',
        width: editingEstimate.width ?? '',
        height: editingEstimate.height ?? '',
        notes: editingEstimate.notes || '',
        categoryId: editingEstimate.categoryId || '',
      };
    }
    return { desc: '', chassis: '', length: '', width: '', height: '', notes: '', categoryId: '' };
  });

  const [materials, setMaterials] = useState<EstimateMaterial[]>(() =>
    buildInitialCalculatorMaterials({
      initialDraft,
      isSameEstimate,
      editingEstimate,
      masterItems,
      worksOf,
    })
  );

  // The estimate's own section list (null = every company section).
  const restoringDraft = Boolean(initialDraft && isSameEstimate);
  const [sectionIds, setSectionIds] = useState<string[] | null>(() => {
    const source = restoringDraft ? initialDraft?.sectionIds : editingEstimate?.sectionIds;
    return Array.isArray(source) ? source.map(String) : null;
  });
  // A new estimate first asks how to start: blank with chosen sections, or a copy of a previous estimate.
  const [startPicked, setStartPicked] = useState<boolean>(() =>
    restoringDraft ? Boolean(initialDraft?.startPicked) : Boolean(editingEstimate)
  );
  const copySources = useMemo(
    () => (estimates || []).filter((e) => Array.isArray(e.materials) && e.materials.length > 0),
    [estimates]
  );
  const showStartChooser = !startPicked && (worksOf.length > 1 || copySources.length > 0);

  const attachmentsState = useCostCalculatorAttachments(editingEstimate, initialDraft, isSameEstimate);
  const { attachments } = attachmentsState;

  const [isSavingEstimate, setIsSavingEstimate] = useState<boolean>(false);
  const [pendingSaveData, setPendingSaveData] = useState<PendingSaveState | null>(null);
  const [pendingStructureData, setPendingStructureData] = useState<PendingStructureState | null>(null);
  const [showClosePrompt, setShowClosePrompt] = useState(false);
  const [materialModal, setMaterialModal] = useState<MaterialModalState | null>(null);
  const [priceModal, setPriceModal] = useState<PriceModalState | null>(null);
  const [modalSearch, setModalSearch] = useState('');
  const [showNewMaterialForm, setShowNewMaterialForm] = useState(false);
  const [newMatForm, setNewMatForm] = useState<NewMaterialFormState>({
    name: '',
    shortName: '',
    defaultPrice: '',
    unit: 'قطعة',
  });
  const inputRefs = useRef<Record<string | number, HTMLElement | null>>({});

  const pricing = useCostCalculatorPricing({
    editingEstimate,
    initialDraft,
    isSameEstimate,
    materials,
    masterMaterials,
    setMaterials,
    setMasterMaterials,
    setPriceModal,
    calculatorDraftRef,
  });

  const { sellPrice, profitPercentage, setProfitPercentageValue, pricingBasisRef } = pricing;

  /** Starts a blank estimate with the ticked sections (all ticked = every company section, as before). */
  const startBlank = (selectedIds: string[]) => {
    setStartPicked(true);
    const next = blankEstimateStart(selectedIds, worksOf, materials);
    setSectionIds(next.sectionIds);
    setMaterials(next.materials);
  };

  /** Starts from a copy of a previous estimate, at today's material prices. */
  const startFromCopy = (source: Estimate) => {
    setStartPicked(true);
    const copy = copyEstimateForNew(source, masterMaterials);
    setSpecs(copy.specs);
    setMaterials(copy.materials);
    setSectionIds(copy.sectionIds);
    setProfitPercentageValue(copy.profitPercentage, copy.exactPercentage);
    if (copy.sectionIds) {
      setExpandedSections((prev) => ({ ...prev, ...Object.fromEntries(copy.sectionIds!.map((id) => [id, true])) }));
    }
    toast.info(
      copy.repricedCount > 0
        ? `نُسخ التقدير بأسعار المواد الحالية (تغيّر سعر ${copy.repricedCount} من المواد). غيّر المواصفات قبل الحفظ.`
        : 'نُسخ التقدير بأسعار المواد الحالية. غيّر المواصفات قبل الحفظ.'
    );
  };

  /** Adds a library section (with empty rows for its items) to this estimate only. */
  const addLibrarySection = (worksOfId: string) => {
    if (!sectionIds || sectionIds.includes(worksOfId)) return;
    setSectionIds([...sectionIds, worksOfId]);
    setMaterials((prev) => [...prev, ...librarySectionRows(worksOfId, masterItems)]);
    setExpandedSections((prev) => ({ ...prev, [worksOfId]: true }));
  };

  const [initialStateStr] = useState(() => {
    if (initialDraft && isSameEstimate && initialDraft.initialStateStr) {
      return initialDraft.initialStateStr;
    }
    return JSON.stringify({ specs, materials, sellPrice, profitPercentage, attachments });
  });

  const initialExpanded = worksOf.reduce<Record<string, boolean>>((acc, w) => ({ ...acc, [w.id]: true }), {});
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>(initialExpanded);
  const toggleSection = (id: string) => setExpandedSections((prev) => ({ ...prev, [id]: !prev[id] }));

  useEffect(() => {
    calculatorDraftRef.current = {
      estimateId: editingEstimate && editingEstimate.id != null ? String(editingEstimate.id) : null,
      specs,
      materials,
      sellPrice,
      profitPercentage,
      attachments,
      initialStateStr,
      sectionIds,
      startPicked,
      pricingBasis: pricingBasisRef.current,
    };
  }, [
    specs,
    materials,
    sellPrice,
    profitPercentage,
    attachments,
    editingEstimate,
    initialStateStr,
    calculatorDraftRef,
    sectionIds,
    startPicked,
    pricingBasisRef,
  ]);

  /** Shows sections the company has just got (from the starter data) in the open estimate. */
  const showNewSections = (sections: WorksOf[], items: MasterItem[]) => {
    setMaterials((prev) => rowsWithNewSections(prev, sections, items));
    setExpandedSections((prev) => ({ ...prev, ...Object.fromEntries(sections.map((w) => [w.id, true])) }));
  };

  /** The company's first section, added from the calculator itself. */
  const addFirstSection = (name: string) => {
    const section: WorksOf = { id: `W${Date.now()}`, name, orderIndex: worksOf.length };
    setStartPicked(true);
    setWorksOf([...worksOf, section]);
    showNewSections([section], []);
    addMaterial(section.id);
  };

  const addMaterial = (worksOfId?: string) => {
    const newId = Date.now();
    setMaterials((prev) => [
      ...prev,
      {
        id: newId,
        itemName: '',
        name: '',
        qty: 1,
        unit: 'قطعة',
        worksOf: worksOfId || sectionIds?.[0] || worksOf[0]?.id || '',
        price: 0,
        masterId: null,
        isVisible: true,
      },
    ]);
    setTimeout(() => inputRefs.current[newId]?.focus(), 50);
  };

  const removeMaterial = (id: number | string) => {
    const mat = materials.find((m) => m.id === id);
    if (!mat) return;
    const isMasterItem = masterItems.some(
      (i) =>
        i.worksOfId === mat.worksOf &&
        normalizeCalculatorText(i.name) === normalizeCalculatorText(mat.itemName || '')
    );
    if (isMasterItem) {
      setMaterials(
        materials.map((m) =>
          m.id === id ? { ...m, name: '', fullName: '', qty: 1, price: 0, unit: '', masterId: null } : m
        )
      );
    } else {
      setMaterials(materials.filter((m) => m.id !== id));
    }
  };

  const clearSection = async (sectionId: string, sectionName: string) => {
    const ok = await confirm({
      title: 'تفريغ القسم',
      message: `هل أنت متأكد من تفريغ جميع البنود في قسم "${sectionName}"؟\nسيعود القسم لحالته الافتراضية.`,
      confirmLabel: 'تفريغ',
      variant: 'danger',
    });
    if (!ok) return;
    setMaterials((prev) =>
      prev.map((m) =>
        m.worksOf === sectionId
          ? { ...m, name: '', fullName: '', qty: 1, price: 0, unit: '', masterId: null }
          : m
      )
    );
    toast.success(`تم تفريغ قسم "${sectionName}"`);
  };

  const moveMaterial = (id: number | string, direction: 'up' | 'down') => {
    const index = materials.findIndex((m) => m.id === id);
    if (index === -1) return;
    const next = [...materials];
    if (direction === 'up' && index > 0) {
      [next[index - 1], next[index]] = [next[index], next[index - 1]];
    } else if (direction === 'down' && index < next.length - 1) {
      [next[index + 1], next[index]] = [next[index], next[index + 1]];
    }
    setMaterials(next);
  };

  const updateMaterial = (
    id: number | string,
    field: keyof EstimateMaterial,
    value: string | number | boolean
  ) => {
    setMaterials(materials.map((m) => (m.id === id ? { ...m, [field]: value } : m)));
  };

  const toggleVisibility = (id: number | string) => {
    setMaterials(materials.map((m) => (m.id === id ? { ...m, isVisible: !m.isVisible } : m)));
  };

  const selectModalMaterial = (masterMat: MasterMaterial | null) => {
    if (!materialModal) return;
    const rowId = materialModal.matId;
    if (masterMat) {
      const updated = materials.map((m) =>
        m.id === rowId
          ? {
              ...m,
              name: masterMat.shortName || masterMat.name,
              fullName: masterMat.name,
              price: masterMat.defaultPrice,
              unit: masterMat.unit || m.unit,
              masterId: masterMat.id,
            }
          : m
      );
      if (calculatorDraftRef.current) calculatorDraftRef.current.materials = updated;
      setMaterials(updated);
      const currentMat = materials.find((m) => m.id === rowId);
      if (currentMat?.worksOf && (!masterMat.worksOfIds || !masterMat.worksOfIds.includes(currentMat.worksOf))) {
        const newWorksOfIds = [...(masterMat.worksOfIds || []), currentMat.worksOf];
        setMasterMaterials((prev) =>
          prev.map((mm) => (mm.id === masterMat.id ? { ...mm, worksOfIds: newWorksOfIds } : mm))
        );
      }
    } else {
      const newMat: MasterMaterial = {
        id: Date.now(),
        name: newMatForm.name,
        shortName: newMatForm.shortName || newMatForm.name,
        defaultPrice: Number(newMatForm.defaultPrice) || 0,
        unit: newMatForm.unit || 'قطعة',
        worksOfIds: [materialModal.worksOfId],
      };
      const updated = materials.map((m) =>
        m.id === rowId
          ? {
              ...m,
              name: newMatForm.name,
              fullName: newMatForm.name,
              price: Number(newMatForm.defaultPrice) || 0,
              unit: newMatForm.unit || 'قطعة',
              masterId: newMat.id,
            }
          : m
      );
      if (calculatorDraftRef.current) calculatorDraftRef.current.materials = updated;
      setMaterials(updated);
      setMasterMaterials((prev) => [...prev, newMat]);
    }
    setMaterialModal(null);
    setTimeout(() => document.getElementById(`mat-qty-${rowId}`)?.focus(), 50);
  };

  const submitNewMaterial = () => {
    if (!newMatForm.name.trim() || newMatForm.defaultPrice === '') {
      toast.warning('يرجى إدخال اسم المادة والسعر الافتراضي.');
      return;
    }
    selectModalMaterial(null);
    setShowNewMaterialForm(false);
  };

  const activeModalSuggestions = useMemo(() => {
    if (!materialModal) return [];
    const lowerSearch = modalSearch.toLowerCase();
    const sectionId = materialModal.worksOfId;
    const filtered = activeMaterials(masterMaterials).filter(
      (mm) =>
        mm.name.toLowerCase().includes(lowerSearch) ||
        (mm.shortName && mm.shortName.toLowerCase().includes(lowerSearch))
    );
    if (sectionId) {
      filtered.sort((a, b) => {
        const aHas = a.worksOfIds?.includes(sectionId) ? 1 : 0;
        const bHas = b.worksOfIds?.includes(sectionId) ? 1 : 0;
        if (aHas !== bHas) return bHas - aHas;
        return a.name.localeCompare(b.name, 'ar');
      });
    }
    return filtered;
  }, [masterMaterials, modalSearch, materialModal]);

  return {
    estimateCategories,
    editingEstimate,
    editingContext,
    worksOf,
    masterItems,
    masterMaterials,
    specs,
    setSpecs,
    materials,
    initialStateStr,
    expandedSections,
    toggleSection,
    isSavingEstimate,
    setIsSavingEstimate,
    pendingSaveData,
    setPendingSaveData,
    pendingStructureData,
    setPendingStructureData,
    showClosePrompt,
    setShowClosePrompt,
    materialModal,
    setMaterialModal,
    priceModal,
    setPriceModal,
    modalSearch,
    setModalSearch,
    showNewMaterialForm,
    setShowNewMaterialForm,
    newMatForm,
    setNewMatForm,
    inputRefs,
    activeModalSuggestions,
    addMaterial,
    removeMaterial,
    clearSection,
    moveMaterial,
    updateMaterial,
    toggleVisibility,
    selectModalMaterial,
    submitNewMaterial,
    sectionIds,
    copySources,
    showStartChooser,
    startBlank,
    startFromCopy,
    addLibrarySection,
    showNewSections,
    skipStartChooser: () => setStartPicked(true),
    addFirstSection,
    ...attachmentsState,
    ...pricing,
  };
}
