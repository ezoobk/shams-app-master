import { useRef, useState } from 'react';
import { fetchProductionStock, type ProductionStockLine } from '../../../api/inventoryApi';
import { useInventory } from '../../../context/InventoryContext';
import type { WorkOrder, Invoice, ShippingOrder, WorkOrderSectionStatus } from '../../../types';
import type { FlattenedWorkOrderItem } from '../types';
import { getItemStatus } from '../utils/workOrderHelpers';
import { batchQtyOf, readyQtyOf } from '../../../config/productionBatch';
import { calculateDurationDays, formatDurationDaysAr, parseDateSafely } from '../../../utils/formatters';
import { logAudit } from '../../../context/AuditLogContext';
import { useToast } from '../../../context/ToastContext';
import { useConfirm } from '../../../context/ConfirmContext';

export interface UseWorkOrderStatusActionsProps {
  workOrders: WorkOrder[];
  setWorkOrders: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  invoices: Invoice[];
  shippingOrders: ShippingOrder[];
  hasPermission: (module: string, action: string) => boolean;
  setSelectedItemsForInvoice: React.Dispatch<React.SetStateAction<string[]>>;
}

export function useWorkOrderStatusActions({
  workOrders,
  setWorkOrders,
  invoices,
  shippingOrders,
  hasPermission,
  setSelectedItemsForInvoice,
}: UseWorkOrderStatusActionsProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [statusModalData, setStatusModalData] = useState<{
    item: FlattenedWorkOrderItem;
    woId: string;
    woDate?: string;
  } | null>(null);

  const { enabled: stockOn } = useInventory();
  const [readyStock, setReadyStock] = useState<{ lines: ProductionStockLine[]; pieces?: number; confirm: () => void } | null>(null);
  const checking = useRef(false);

  const toggleStatus = async (woId: string, serialNumber: string) => {
    if (!hasPermission('workOrders', 'change_status')) {
      toast.error('ليس لديك صلاحية لتغيير حالة التصنيع.');
      return;
    }
    const targetWo = workOrders.find((wo) => wo.id === woId);
    const targetItem = targetWo?.items?.find((i) => i.serialNumber === serialNumber);
    if (!targetItem) return;

    const stats = getItemStatus(targetItem, invoices, shippingOrders);

    if (stats.shippingStatus === 'منقولة') {
      toast.warning(
        `⚠️ حماية النظام ومنع التعارض:\nلا يمكن تغيير حالة التصنيع لمنتج تم شحنه ونقله بالفعل (${
          stats.so?.id || ''
        }).\nيرجى إلغاء أمر النقل أولاً إذا كنت بحاجة لإعادة المنتج إلى خط التصنيع.`,
        6000
      );
      return;
    }

    if (stats.saleStatus === 'مباع') {
      const confirmChange = await confirm({
        title: 'تأكيد تعديل منتج مباع',
        message: `تنبيه: هذا المنتج مباع بالفعل بموجب الفاتورة (${
          stats.inv?.id || ''
        }). هل تريد بالتأكيد تعديل حالة أقسام التصنيع؟`,
        confirmLabel: 'متابعة التعديل',
        variant: 'danger',
      });
      if (!confirmChange) return;
    }

    setStatusModalData({
      item: {
        ...targetItem,
        _mfgStatus: stats.mfgStatus,
        _shippingStatus: stats.shippingStatus,
        _saleStatus: stats.saleStatus,
        _woDate: targetWo?.date,
        _counts: { qty: stats.qty, readyQty: stats.readyQty, soldQty: stats.soldQty, shippedQty: stats.shippedQty },
      } as FlattenedWorkOrderItem,
      woId,
      woDate: targetWo?.date,
    });
  };

  /** A product becoming ready takes what was not issued yet from stock, so the user sees it first. */
  const handleSaveSectionStatuses = async (newStatuses: WorkOrderSectionStatus[], newMfgStatus: string, readyQty?: number) => {
    if (!statusModalData || checking.current) return;
    const { woId, item } = statusModalData;
    const current = workOrders.find((wo) => wo.id === woId)?.items?.find((i) => i.serialNumber === item.serialNumber);
    const readyBefore = current ? readyQtyOf(current) : 0;
    const readyAfter = readyQty ?? (newMfgStatus === 'جاهز' ? 1 : 0);
    if (!stockOn || readyAfter <= readyBefore) {
      saveSectionStatuses(newStatuses, newMfgStatus, readyQty);
      return;
    }
    checking.current = true;
    const res = await fetchProductionStock(item.serialNumber, readyQty);
    checking.current = false;
    if (!res.success || !res.data) {
      toast.error(res.error || 'تعذر معرفة المواد التي ستُصرف. أعد المحاولة.');
      return;
    }
    if (!res.data.lines.some((l) => l.onReady > 0)) {
      saveSectionStatuses(newStatuses, newMfgStatus, readyQty);
      return;
    }
    setReadyStock({
      lines: res.data.lines,
      pieces: readyQty === undefined ? undefined : readyAfter - readyBefore,
      confirm: () => {
        setReadyStock(null);
        saveSectionStatuses(newStatuses, newMfgStatus, readyQty);
      },
    });
  };

  const saveSectionStatuses = (newStatuses: WorkOrderSectionStatus[], newMfgStatus: string, readyQty?: number) => {
    if (!statusModalData) return;
    const { woId, item, woDate } = statusModalData;
    const serialNumber = item.serialNumber;

    const targetWo = workOrders.find((wo) => wo.id === woId);
    const targetItem = targetWo?.items?.find((i) => i.serialNumber === serialNumber);
    const currentMfg =
      targetItem?.mfgStatus || (targetItem?.status === 'جاهز' ? 'جاهز' : 'قيد التصنيع');

    const completedDates = newStatuses
      .filter((s) => s.isCompleted && s.completedAt)
      .map((s) => ({ raw: s.completedAt!, ts: parseDateSafely(s.completedAt).getTime() }))
      .filter((d) => d.ts > 0)
      .sort((a, b) => b.ts - a.ts);
    const latestCompletedAt =
      newMfgStatus === 'جاهز' && completedDates.length > 0 ? completedDates[0].raw : undefined;
    const completionDays = latestCompletedAt
      ? calculateDurationDays(woDate || targetWo?.date || targetItem?.date, latestCompletedAt) ??
        undefined
      : undefined;

    setWorkOrders(
      workOrders.map((wo) =>
        wo.id === woId
          ? {
              ...wo,
              items: (wo.items || []).map((it) => {
                if (it.serialNumber === serialNumber) {
                  return {
                    ...it,
                    ...(readyQty === undefined ? {} : { readyQty }),
                    mfgStatus: newMfgStatus,
                    status: newMfgStatus,
                    completedAt: latestCompletedAt,
                    completionDays,
                    sectionStatuses: newStatuses,
                  };
                }
                return it;
              }),
            }
          : wo
      )
    );

    const completedCount = newStatuses.filter((s) => s.isCompleted).length;
    logAudit({
      actionType: 'status_change',
      entityType: 'أوامر التصنيع',
      entityId: `${woId} (${serialNumber})`,
      title:
        readyQty === undefined || !targetItem
          ? `تحديث حالة أقسام التصنيع إلى "${newMfgStatus}"`
          : `تحديث الكمية الجاهزة للدفعة: ${readyQty} من ${batchQtyOf(targetItem)}`,
      details: `المنتج: ${targetItem?.desc || ''} | المكتمل: ${completedCount} من ${
        newStatuses.length
      } أقسام${completionDays !== undefined ? ` | مدة الإنجاز: ${formatDurationDaysAr(completionDays)}` : ''}`,
      targetCollection: 'work_orders',
      previousState: {
        woId,
        serialNumber,
        mfgStatus: currentMfg,
        ...(readyQty === undefined ? {} : { readyQty: targetItem?.readyQty ?? 0 }),
        sectionStatuses: targetItem?.sectionStatuses,
      },
      nextState: {
        woId,
        serialNumber,
        mfgStatus: newMfgStatus,
        ...(readyQty === undefined ? {} : { readyQty }),
        completedAt: latestCompletedAt,
        completionDays,
        sectionStatuses: newStatuses,
      },
    });

    if (readyQty === undefined && newMfgStatus !== 'جاهز') {
      setSelectedItemsForInvoice((prev) => prev.filter((sn) => sn !== serialNumber));
    }

    setStatusModalData(null);
  };

  return {
    statusModalData,
    setStatusModalData,
    toggleStatus,
    handleSaveSectionStatuses,
    readyStock,
    setReadyStock,
  };
}
