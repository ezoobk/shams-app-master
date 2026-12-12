import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../../../context/AuthContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useEstimates } from '../../../../context/EstimatesContext';
import { useMaterials } from '../../../../context/MaterialsContext';
import { useToast } from '../../../../context/ToastContext';
import type { EstimateMaterial, EstimateSpecsDraft, MasterMaterial, WorkTemplate } from '../../../../types';
import type {
  MaterialModalState,
  NewMaterialFormState,
  PendingSaveState,
  PendingStructureState,
  PriceModalState,
} from '../types';
import { buildInitialCalculatorMaterials, normalizeCalculatorText } from '../utils/costCalculatorMath';
import {
  applyRecipeUpdate,
  buildTemplateMaterials,
  defaultRecipeChoices,
  diffRecipe,
  librarySectionRows,
  templateFromEstimate,
  templateSectionIds,
  type RecipeChoices,
  type RecipeDiff,
} from '../utils/templateRecipe';
import { isTemplateNameTaken } from '../../../WorkTemplates/workTemplateUtils';
import { useCostCalculatorAttachments } from './useCostCalculatorAttachments';
import { useCostCalculatorPricing } from './useCostCalculatorPricing';

export function useCostCalculatorState() {
  const { estimateCategories, editingEstimate, editingContext, calculatorDraftRef, workTemplates, setWorkTemplates } =
    useEstimates();
  const { hasPermission } = useAuth();
  const { masterMaterials, setMasterMaterials, worksOf, masterItems } = useMaterials();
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

  // Work template the estimate is built from (docs/design/work-templates.md).
  const restoringDraft = Boolean(initialDraft && isSameEstimate);
  const [templateId, setTemplateId] = useState<string | null>(() =>
    restoringDraft ? initialDraft?.templateId ?? null : editingEstimate?.templateId ?? null
  );
  const [templateVersion, setTemplateVersion] = useState<number | null>(() =>
    restoringDraft ? initialDraft?.templateVersion ?? null : editingEstimate?.templateVersion ?? null
  );
  const [sectionIds, setSectionIds] = useState<string[] | null>(() => {
    const source = restoringDraft ? initialDraft?.sectionIds : editingEstimate?.sectionIds;
    return Array.isArray(source) ? source.map(String) : null;
  });
  const [templatePicked, setTemplatePicked] = useState<boolean>(() =>
    restoringDraft ? Boolean(initialDraft?.templatePicked) : Boolean(editingEstimate)
  );
  const [recipeUpdate, setRecipeUpdate] = useState<{ diff: RecipeDiff; choices: RecipeChoices } | null>(null);
  const [recipePromptOpen, setRecipePromptOpen] = useState(false);

  const activeTemplates = useMemo(
    () =>
      workTemplates
        .filter((t) => t.isActive !== false && (t.sections || []).length > 0)
        .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0)),
    [workTemplates]
  );
  const currentTemplate = templateId ? workTemplates.find((t) => t.id === templateId) : undefined;
  const canUpdateRecipe = Boolean(currentTemplate && currentTemplate.isActive !== false && sectionIds);
  const isTemplateOutdated =
    canUpdateRecipe && (Number(templateVersion) || 0) < (Number(currentTemplate?.version) || 1);
  const showTemplatePicker = !templatePicked && activeTemplates.length > 0;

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

  const { sellPrice, profitPercentage, setProfitPercentageValue } = pricing;
  const recipeLibrary = { worksOf, masterItems, masterMaterials };

  /** Starts a new estimate from a template, or (null) from every company section as before. */
  const applyTemplate = (template: WorkTemplate | null) => {
    setTemplatePicked(true);
    if (!template) return;
    setMaterials(buildTemplateMaterials(template, recipeLibrary));
    setSectionIds(templateSectionIds(template, recipeLibrary));
    setTemplateId(template.id);
    setTemplateVersion(Number(template.version) || 1);
    if (template.categoryId && estimateCategories.some((c) => c.id === template.categoryId)) {
      setSpecs((s) => ({ ...s, categoryId: s.categoryId || String(template.categoryId) }));
    }
    if (template.defaultProfitPercentage !== null && template.defaultProfitPercentage !== undefined) {
      setProfitPercentageValue(template.defaultProfitPercentage);
    }
  };

  /** Adds a library section (with empty rows for its items) to this estimate only. */
  const addLibrarySection = (worksOfId: string) => {
    if (!sectionIds || sectionIds.includes(worksOfId)) return;
    setSectionIds([...sectionIds, worksOfId]);
    setMaterials((prev) => [...prev, ...librarySectionRows(worksOfId, recipeLibrary)]);
    setExpandedSections((prev) => ({ ...prev, [worksOfId]: true }));
  };

  /** Opens the "update recipe" confirmation with what the template's current version would change. */
  const openRecipeUpdate = () => {
    setRecipePromptOpen(false);
    if (!currentTemplate || !sectionIds) return;
    const diff = diffRecipe(materials, sectionIds, currentTemplate, recipeLibrary);
    setRecipeUpdate({ diff, choices: defaultRecipeChoices(diff) });
  };

  const confirmRecipeUpdate = () => {
    if (!recipeUpdate || !currentTemplate || !sectionIds) return;
    const merged = applyRecipeUpdate(materials, sectionIds, currentTemplate, recipeLibrary, recipeUpdate.choices);
    setMaterials(merged.materials);
    setSectionIds(merged.sectionIds);
    setTemplateVersion(Number(currentTemplate.version) || 1);
    setExpandedSections((prev) => ({
      ...prev,
      ...Object.fromEntries(merged.sectionIds.map((id) => [id, prev[id] ?? true])),
    }));
    setRecipeUpdate(null);
    toast.success('تم تحديث الوصفة. راجع التقدير ثم احفظه لاعتماد التحديث.');
  };

  // "حفظ كقالب": a new template from this estimate; the estimate itself is left as it is.
  const canSaveAsTemplate = hasPermission('workTemplates', 'create');
  const [saveAsTemplateOpen, setSaveAsTemplateOpen] = useState(false);
  const isNewTemplateNameTaken = (name: string) => isTemplateNameTaken(name, workTemplates);
  const saveAsTemplate = async (name: string) => {
    if (isNewTemplateNameTaken(name)) return;
    const template = templateFromEstimate({
      id: `TPL${Date.now()}`,
      name,
      materials,
      sectionIds,
      categoryId: specs.categoryId || null,
      profitPercentage: Math.round((Number(profitPercentage) || 0) * 100) / 100 || null,
      orderIndex: workTemplates.reduce((max, t) => Math.max(max, Number(t.orderIndex) || 0), 0) + 1,
      lib: recipeLibrary,
    });
    if (template.sections.length === 0) {
      toast.warning('لا توجد أقسام معبّأة في التقدير لإنشاء قالب منها.');
      return;
    }
    setSaveAsTemplateOpen(false);
    try {
      await setWorkTemplates((prev) => [...prev, template]);
      toast.success(`تم إنشاء القالب «${template.name}». يمكنك تعديله من «قوالب الأعمال».`);
    } catch {
      toast.error('تعذر حفظ القالب. يرجى المحاولة مرة أخرى.');
    }
  };

  // Opening an estimate whose template changed since: offer to pull the change in (once).
  const recipePromptCheckedRef = useRef(!editingEstimate || restoringDraft);
  useEffect(() => {
    if (recipePromptCheckedRef.current || workTemplates.length === 0) return;
    recipePromptCheckedRef.current = true;
    if (isTemplateOutdated) setRecipePromptOpen(true);
  }, [workTemplates, isTemplateOutdated]);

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
      templateId,
      templateVersion,
      sectionIds,
      templatePicked,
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
    templateId,
    templateVersion,
    sectionIds,
    templatePicked,
  ]);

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
    const filtered = masterMaterials.filter(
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
    templateId,
    templateVersion,
    sectionIds,
    activeTemplates,
    currentTemplate,
    canUpdateRecipe,
    isTemplateOutdated,
    showTemplatePicker,
    applyTemplate,
    addLibrarySection,
    recipeUpdate,
    setRecipeUpdate,
    openRecipeUpdate,
    confirmRecipeUpdate,
    recipePromptOpen,
    setRecipePromptOpen,
    canSaveAsTemplate,
    saveAsTemplateOpen,
    setSaveAsTemplateOpen,
    isNewTemplateNameTaken,
    saveAsTemplate,
    ...attachmentsState,
    ...pricing,
  };
}
