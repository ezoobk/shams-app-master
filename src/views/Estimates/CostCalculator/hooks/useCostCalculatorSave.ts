import { batchLineNumber, isBatchLine, readyQtyOf, withReadyQty } from '../../../../config/productionBatch';
import type React from 'react';
import { apiCalculateEstimatePricing } from '../../../../api/client';
import { logAudit } from '../../../../context/AuditLogContext';
import { useConfirm } from '../../../../context/ConfirmContext';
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
import {
  areCalculatorSpecsValid,
  hasDuplicateEstimateSpecs,
  missingEstimatePrice,
  normalizeCalculatorText,
  pricingRequest,
  type PricingBasis,
} from '../utils/costCalculatorMath';
import {
  analyzeMissingStructure,
  applyWorkOrderQualityGuard,
  reconcileSavedMastersAndItems,
} from '../utils/costCalculatorSaveHelpers';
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
  pricingBasisRef: React.MutableRefObject<PricingBasis>;
  pendingStructureData: PendingStructureState | null;
  setPendingStructureData: React.Dispatch<React.SetStateAction<PendingStructureState | null>>;
  setPendingSaveData: React.Dispatch<React.SetStateAction<PendingSaveState | null>>;
  setShowClosePrompt: React.Dispatch<React.SetStateAction<boolean>>;
  /** This estimate's own section list (null = every company section). */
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
  pricingBasisRef,
  pendingStructureData,
  setPendingStructureData,
  setPendingSaveData,
  setShowClosePrompt,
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
  } = useEstimates();
  const { generateId } = useSettings();
  const { masterMaterials, setMasterMaterials, worksOf, setWorksOf, masterItems, setMasterItems } =
    useMaterials();
  const { workOrders, setWorkOrders } = useWorkOrders();
  const toast = useToast();
  const confirm = useConfirm();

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
    itemsToNotSave: Array<{ worksOfId: string; name: string }> = []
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

      const mappedMatsForServer = finalMaterials.map((mat) => ({
        price: Number(mat.price) || 0,
        qty: Number(mat.qty) || 0,
        itemName: mat.itemName,
        name: mat.name,
        unit: mat.unit,
        worksOf: mat.worksOf,
      }));
      const pricing = pricingRequest(pricingBasisRef.current, sellPrice, profitPercentage);
      const serverCalcRes = await apiCalculateEstimatePricing({
        materials: mappedMatsForServer,
        ...(pricing.sellPrice === undefined ? { profitPercentage: 0 } : {}),
        ...pricing,
      });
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
        // The percentage as shown; the exact one behind a saved price is only used to work out the price.
        profitPercentage:
          pricing.sellPrice === undefined ? Number(profitPercentage) || 0 : serverCalcRes.data.profitPercentage,
        attachments: [...attachments],
        // Work templates were removed: an estimate saved in place keeps its old link as history, a new one has none.
        templateId: asNew || !editingEstimate ? null : (editingEstimate.templateId ?? null),
        templateVersion: asNew || !editingEstimate ? null : (editingEstimate.templateVersion ?? null),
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

        if (isBatchLine(editingEstimate)) {
          // A batch's state follows its ready pieces; a copy is the next line of the same order.
          const order = workOrders.find((wo) => wo.id === woId);
          const last = Math.max(
            0,
            ...(order?.items ?? []).map((i) => Number(/-(\d+)$/.exec(i.serialNumber ?? '')?.[1]) || 0)
          );
          finalWOItem = withReadyQty(finalWOItem, asNew ? 0 : readyQtyOf(editingEstimate ?? {}));
          if (asNew) finalWOItem.serialNumber = batchLineNumber(String(woId), last);
        } else if (asNew) finalWOItem.serialNumber = generateId('sn');

        if (asNew) {
          finalWOItem.id = Date.now();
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

  const handleSaveClick = async (asNew = false) => {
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

    const missingPrice = missingEstimatePrice(materials, sellPrice, pricingBasisRef.current.driver);
    if (missingPrice === 'empty' && !editingEstimate) {
      toast.warning('التقدير فارغ وسعره صفر. أضف مادة واحدة على الأقل بكميتها، أو اكتب سعر البيع، ثم احفظ.');
      return;
    }
    if (
      missingPrice &&
      !(await confirm({
        title: 'سعر التقدير صفر',
        message:
          missingPrice === 'empty'
            ? 'لا توجد مواد في هذا التقدير ولا سعر بيع. هل تحفظه بسعر صفر؟'
            : 'أسعار المواد المضافة صفر، فسيُحفظ التقدير بسعر صفر. أدخل أسعارها، أو احفظه هكذا وأكمله لاحقاً.',
        confirmLabel: 'حفظ بسعر صفر',
        cancelLabel: 'رجوع',
        variant: 'primary',
      }))
    )
      return;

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
      }
    });

    setPendingStructureData(null);
    executeSave(asNew, [], finalMats, newSections, itemsToNotSave);
  };

  return {
    handleCloseDirectly,
    discardAndExit,
    handleSaveClick,
    applyStructureUpdates,
    executeSave,
  };
}
