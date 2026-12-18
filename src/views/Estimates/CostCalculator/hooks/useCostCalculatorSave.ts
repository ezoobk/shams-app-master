import type React from 'react';
import { apiCalculateEstimatePricing } from '../../../../api/client';
import { logAudit } from '../../../../context/AuditLogContext';
import { useAuth } from '../../../../context/AuthContext';
import { useEstimates } from '../../../../context/EstimatesContext';
import { useMaterials } from '../../../../context/MaterialsContext';
import { useSettings } from '../../../../context/SettingsContext';
import { useToast } from '../../../../context/ToastContext';
import { useWorkOrders } from '../../../../context/WorkOrdersContext';
import { useProductFields } from '../../../../hooks/useProductFields';
import { formatProductSpecs } from '../../../../config/industryProfiles';
import type { AttachmentItem, Estimate, EstimateMaterial, EstimateSpecsDraft, WorkOrderItem, WorksOf } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import type { PendingSaveState, PendingStructureState, PriceChangeEntry } from '../types';
import { areCalculatorSpecsValid, hasDuplicateEstimateSpecs, normalizeCalculatorText } from '../utils/costCalculatorMath';
import {
  analyzeMissingStructure,
  applyWorkOrderQualityGuard,
  reconcileSavedMastersAndItems,
} from '../utils/costCalculatorSaveHelpers';
import { addItemsToTemplate } from '../utils/templateRecipe';
import { localDateTimeISO } from '../../../../utils/localDate';

export interface UseCostCalculatorSaveParams {
  setViewState: (state: string) => void;
  specs: EstimateSpecsDraft;
  materials: EstimateMaterial[];
  sellPrice: number | string;
  profitPercentage: number | string;
  attachments: AttachmentItem[];
  initialStateStr: string;
  isSavingEstimate: boolean;
  isUploadingAttachments?: boolean;
  setIsSavingEstimate: React.Dispatch<React.SetStateAction<boolean>>;
  pricingDriverRef: React.MutableRefObject<'profitPercentage' | 'sellPrice'>;
  pendingStructureData: PendingStructureState | null;
  setPendingStructureData: React.Dispatch<React.SetStateAction<PendingStructureState | null>>;
  setPendingSaveData: React.Dispatch<React.SetStateAction<PendingSaveState | null>>;
  setShowClosePrompt: React.Dispatch<React.SetStateAction<boolean>>;
  /** Work template fields of the estimate being edited (null when it is not built from one). */
  templateId?: string | null;
  templateVersion?: number | null;
  sectionIds?: string[] | null;
}

export function useCostCalculatorSave({
  setViewState,
  specs,
  materials,
  sellPrice,
  profitPercentage,
  attachments,
  initialStateStr,
  isSavingEstimate,
  isUploadingAttachments = false,
  setIsSavingEstimate,
  pricingDriverRef,
  pendingStructureData,
  setPendingStructureData,
  setPendingSaveData,
  setShowClosePrompt,
  templateId = null,
  templateVersion = null,
  sectionIds = null,
}: UseCostCalculatorSaveParams) {
  const { hasPermission } = useAuth();
  const { fields: productFields } = useProductFields();
  const {
    estimates,
    setEstimates,
    editingEstimate,
    setEditingEstimate,
    editingContext,
    setEditingContext,
    calculatorDraftRef,
    workTemplates,
    setWorkTemplates,
  } = useEstimates();
  const { generateId } = useSettings();
  const { masterMaterials, setMasterMaterials, worksOf, setWorksOf, masterItems, setMasterItems } =
    useMaterials();
  const { workOrders, setWorkOrders } = useWorkOrders();
  const toast = useToast();

  const discardAndExit = () => {
    setViewState('list');
    setEditingEstimate(null);
    setEditingContext(null);
    calculatorDraftRef.current = null;
    window.scrollTo(0, 0);
  };

  const handleCloseDirectly = () => {
    if (isSavingEstimate || isUploadingAttachments) {
      toast.warning('يرجى الانتظار حتى اكتمال معالجة ورفع المرفقات قبل الإغلاق.');
      return;
    }
    const currentStateStr = JSON.stringify({ specs, materials, sellPrice, profitPercentage, attachments });
    if (currentStateStr === initialStateStr) discardAndExit();
    else setShowClosePrompt(true);
  };

  const executeSave = async (
    asNew = false,
    resolvedChanges: PriceChangeEntry[] = [],
    finalMatsOverride: EstimateMaterial[] | null = null,
    newSections: WorksOf[] = [],
    itemsToNotSave: Array<{ worksOfId: string; name: string }> = [],
    itemsToAddToTemplate: Array<{ worksOfId: string; name: string }> = []
  ) => {
    if (isSavingEstimate) return;
    setIsSavingEstimate(true);
    try {
      const finalMaterials: EstimateMaterial[] = finalMatsOverride
        ? (JSON.parse(JSON.stringify(finalMatsOverride)) as EstimateMaterial[])
        : (JSON.parse(JSON.stringify(materials)) as EstimateMaterial[]);

      if (newSections.length > 0) setWorksOf((prev) => [...prev, ...newSections]);

      const { updatedMasters, updatedMasterItems } = reconcileSavedMastersAndItems({
        finalMaterials,
        resolvedChanges,
        masterMaterials,
        masterItems,
        itemsToNotSave,
      });
      setMasterMaterials(updatedMasters);
      setMasterItems(updatedMasterItems);

      // Items the user chose to add to the estimate's template too (with the row's material as default).
      let savedTemplateVersion = templateVersion;
      const template = templateId ? workTemplates.find((t) => t.id === templateId) : undefined;
      if (template && itemsToAddToTemplate.length > 0) {
        const updatedTemplate = addItemsToTemplate(template, itemsToAddToTemplate, finalMaterials, updatedMasterItems);
        if (updatedTemplate.version !== template.version) {
          setWorkTemplates(workTemplates.map((t) => (t.id === template.id ? updatedTemplate : t)));
          // An estimate that matched the template before still matches it: it holds those items.
          if ((Number(templateVersion) || 0) >= (Number(template.version) || 1)) {
            savedTemplateVersion = updatedTemplate.version ?? savedTemplateVersion;
          }
        }
      }

      const mappedMatsForServer = finalMaterials.map((mat) => ({
        price: Number(mat.price) || 0,
        qty: Number(mat.qty) || 0,
        itemName: mat.itemName,
        name: mat.name,
        unit: mat.unit,
        worksOf: mat.worksOf,
      }));
      const serverCalcRes = await apiCalculateEstimatePricing(
        pricingDriverRef.current === 'sellPrice' && sellPrice !== ''
          ? { materials: mappedMatsForServer, sellPrice: Number(sellPrice) || 0 }
          : { materials: mappedMatsForServer, profitPercentage: Number(profitPercentage) || 0 }
      );
      if (!serverCalcRes.success || !serverCalcRes.data) {
        toast.error(serverCalcRes.error || 'تعذر التحقق من حساب التقدير عبر الخادم قبل الحفظ.');
        return;
      }

      const estimateData: Estimate = {
        id:
          asNew || !editingEstimate
            ? String(Date.now())
            : String(editingEstimate.id ?? Date.now()).replace(/\.0$/, ''),
        ...specs,
        materials: finalMaterials,
        totalCost: serverCalcRes.data.totalCost,
        sellPrice: serverCalcRes.data.sellPrice,
        profit: serverCalcRes.data.profit,
        profitPercentage: serverCalcRes.data.profitPercentage,
        attachments: [...attachments],
        templateId,
        templateVersion: templateId ? savedTemplateVersion : null,
        sectionIds: Array.isArray(sectionIds)
          ? sectionIds.filter(
              (id) =>
                worksOf.some((w) => w.id === id) ||
                newSections.some((w) => w.id === id) ||
                finalMaterials.some((m) => m.worksOf === id)
            )
          : null,
        date:
          !asNew && editingEstimate && editingEstimate.date
            ? editingEstimate.date
            : localDateTimeISO(),
        lastUpdated: new Date().toISOString(),
      };

      if (editingContext?.type === 'workOrder') {
        const woId = editingContext.woId;
        let finalWOItem: WorkOrderItem = {
          ...(editingEstimate || {}),
          ...estimateData,
          attachments: [...attachments],
          serialNumber: editingEstimate?.serialNumber || '',
        };
        if (editingEstimate) {
          const guarded = applyWorkOrderQualityGuard({
            asNew,
            editingEstimate,
            estimateData,
            finalWOItem,
            worksOf,
          });
          finalWOItem = guarded.finalWOItem;
          if (guarded.addedSectionNames.length > 0 || guarded.droppedSectionNames.length > 0) {
            toast.info(
              [
                guarded.addedSectionNames.length > 0
                  ? `مراحل جديدة في أمر التصنيع (غير مكتملة): ${guarded.addedSectionNames.join('، ')}`
                  : '',
                guarded.droppedSectionNames.length > 0
                  ? `مراحل أُزيلت من أمر التصنيع: ${guarded.droppedSectionNames.join('، ')}`
                  : '',
              ]
                .filter(Boolean)
                .join('\n'),
              7000
            );
          }
          if (guarded.revertedSectionNames.length > 0) {
            toast.warning(
              `⚠️ حماية جودة وتطابق التصنيع:\n\n` +
                `تم إرجاع حالة الأقسام التالية إلى (غير مكتمل / قيد التصنيع) بسبب تعديل المواد أو المواصفات التابعة لها:\n` +
                guarded.revertedSectionNames.map((s) => `• ${s}`).join('\n') +
                `\n\nتم تحديث حالة المنتج العامة إلى "قيد التصنيع".`,
              7000
            );
          }
        }

        if (asNew) {
          finalWOItem.id = Date.now();
          finalWOItem.serialNumber = generateId('sn');
          setWorkOrders(
            workOrders.map((wo) => (wo.id === woId ? { ...wo, items: [finalWOItem, ...wo.items] } : wo))
          );
        } else {
          setWorkOrders(
            workOrders.map((wo) =>
              wo.id === woId
                ? {
                    ...wo,
                    items: wo.items.map((i) =>
                      i.serialNumber === finalWOItem.serialNumber ? finalWOItem : i
                    ),
                  }
                : wo
            )
          );
        }

        const targetWo = workOrders.find((wo) => wo.id === woId);
        logAudit({
          actionType: 'edit',
          entityType: 'أوامر التصنيع',
          entityId: `${woId} (${finalWOItem.serialNumber})`,
          title: `تعديل مواد أمر التصنيع: ${finalWOItem.desc || ''}`,
          details: `رقم أمر التصنيع: ${woId} | الرقم التسلسلي: ${finalWOItem.serialNumber} | التكلفة: ${formatCurrency(serverCalcRes.data.totalCost)}`,
          targetCollection: 'work_orders',
          previousState: targetWo,
          nextState: targetWo
            ? {
                ...targetWo,
                items: targetWo.items.map((i: WorkOrderItem) =>
                  i.serialNumber === finalWOItem.serialNumber ? finalWOItem : i
                ),
              }
            : undefined,
        });
      } else if (asNew || !editingEstimate) {
        logAudit({
          actionType: 'create',
          entityType: 'التقديرات',
          entityId: String(estimateData.id),
          title: `إضافة تقدير جديد: ${estimateData.desc || ''}`,
          details: `سعر البيع المقترح: ${formatCurrency(estimateData.sellPrice)} | ${formatProductSpecs(estimateData, productFields) || '--'}`,
          targetCollection: 'estimates',
          nextState: estimateData,
        });
        setEstimates([estimateData, ...estimates]);
      } else {
        logAudit({
          actionType: 'edit',
          entityType: 'التقديرات',
          entityId: String(estimateData.id),
          title: `تعديل تقدير: ${estimateData.desc || ''}`,
          details: `سعر البيع: ${formatCurrency(estimateData.sellPrice)} | ${formatProductSpecs(estimateData, productFields) || '--'}`,
          targetCollection: 'estimates',
          previousState: editingEstimate,
          nextState: estimateData,
        });
        setEstimates(estimates.map((e) => (e.id === estimateData.id ? estimateData : e)));
      }

      setPendingSaveData(null);
      discardAndExit();
    } finally {
      setIsSavingEstimate(false);
    }
  };

  const handleSaveClick = (asNew = false) => {
    if (isSavingEstimate || isUploadingAttachments) {
      toast.warning('يرجى الانتظار حتى اكتمال معالجة ورفع المرفقات.');
      return;
    }
    const permResource = editingContext?.type === 'workOrder' ? 'workOrders' : 'estimates';
    if (editingEstimate && !asNew) {
      if (!hasPermission(permResource, 'edit')) {
        toast.error('ليس لديك صلاحية للتعديل');
        return;
      }
    } else if (!hasPermission(permResource, 'create')) {
      toast.error('ليس لديك صلاحية للإضافة');
      return;
    }

    if (!areCalculatorSpecsValid(specs, productFields)) {
      toast.warning('الرجاء إدخال وصف المنتج وجميع المواصفات الفنية الإلزامية بشكل صحيح.');
      return;
    }
    if (hasDuplicateEstimateSpecs(estimates, specs, asNew, editingEstimate?.id)) {
      toast.warning(
        'يوجد منتج بنفس المواصفات تماماً! لتجنب التكرار يرجى تغيير المواصفات، الوصف، أو كتابة ملاحظة مميزة.'
      );
      return;
    }

    const cleanedMaterials = materials.filter((mat) => {
      const isMasterItem =
        worksOf.some((w) => w.id === mat.worksOf) &&
        masterItems.some(
          (i) =>
            i.worksOfId === mat.worksOf &&
            normalizeCalculatorText(i.name) === normalizeCalculatorText(mat.itemName || '')
        );
      if (isMasterItem) return true;
      return (mat.itemName || '').trim() !== '' || (mat.name || '').trim() !== '';
    });

    const { missingSections, missingItems } = analyzeMissingStructure(cleanedMaterials, worksOf, masterItems);
    if (missingSections.length > 0 || missingItems.length > 0) {
      setPendingStructureData({
        asNew,
        missingSections,
        missingItems,
        originalMaterials: cleanedMaterials,
      });
      return;
    }

    executeSave(asNew, [], cleanedMaterials, [], []);
  };

  const applyStructureUpdates = () => {
    if (!pendingStructureData) return;
    const { asNew, missingSections, missingItems, originalMaterials } = pendingStructureData;
    let finalMats = [...originalMaterials];
    const newSections: WorksOf[] = [];
    const itemsToNotSave: Array<{ worksOfId: string; name: string }> = [];
    const itemsToAddToTemplate: Array<{ worksOfId: string; name: string }> = [];

    missingSections.forEach((sec) => {
      if (sec.action === 'delete') finalMats = finalMats.filter((m) => m.worksOf !== sec.id);
      else if (sec.action === 'restore') {
        newSections.push({ id: sec.id, name: `قسم مستعاد ${sec.id.substring(0, 4)}` });
      }
    });
    missingItems.forEach((item) => {
      if (item.action === 'delete') {
        finalMats = finalMats.filter(
          (m) =>
            m.worksOf !== item.worksOfId ||
            normalizeCalculatorText(m.itemName || '') !== normalizeCalculatorText(item.name)
        );
      } else if (item.action === 'keep') {
        itemsToNotSave.push({ worksOfId: item.worksOfId, name: item.name });
      } else if (item.action === 'template') {
        itemsToAddToTemplate.push({ worksOfId: item.worksOfId, name: item.name });
      }
    });

    setPendingStructureData(null);
    executeSave(asNew, [], finalMats, newSections, itemsToNotSave, itemsToAddToTemplate);
  };

  return {
    handleCloseDirectly,
    discardAndExit,
    handleSaveClick,
    applyStructureUpdates,
    executeSave,
  };
}
