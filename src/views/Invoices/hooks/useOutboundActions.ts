import { isBatchLine } from '../../../config/productionBatch';
import { useState } from 'react';
import * as XLSX from 'xlsx';
import type { ExportFilters } from '../../../components/ui/ExportFilterModal';
import { formatCurrency } from '../../../utils/formatters';
import { logAudit } from '../../../context/AuditLogContext';
import { useToast } from '../../../context/ToastContext';
import { useConfirm } from '../../../context/ConfirmContext';
import type { Invoice, ShippingOrder, OutboundGeneralRecord, WorkOrder, WorkOrderItem, AppUser } from '../types';
import { localDateTimeISO } from '../../../utils/localDate';

export interface UseOutboundActionsProps {
  hasPermission: (resource: string, action: string) => boolean;
  currentUser: AppUser | null;
  invoices: Invoice[];
  setInvoices: React.Dispatch<React.SetStateAction<Invoice[]>>;
  deletedInvoices: Invoice[];
  setDeletedInvoices: React.Dispatch<React.SetStateAction<Invoice[]>>;
  shippingOrders: ShippingOrder[];
  setShippingOrders: React.Dispatch<React.SetStateAction<ShippingOrder[]>>;
  workOrders: WorkOrder[];
  setWorkOrders: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  setPrintData: (val: { type: string; data: unknown; excludeAttachments?: boolean } | null) => void;
  setEditingInvoice: (val: Invoice | null) => void;
  setViewState: (state: string) => void;
  filteredInvoices: Invoice[];
  filteredShipping: ShippingOrder[];
  filteredGeneral: OutboundGeneralRecord[];
}

export function useOutboundActions({
  hasPermission,
  currentUser,
  invoices,
  setInvoices,
  deletedInvoices,
  setDeletedInvoices,
  shippingOrders,
  setShippingOrders,
  setWorkOrders,
  setPrintData,
  setEditingInvoice,
  setViewState,
  filteredInvoices,
  filteredShipping,
  filteredGeneral,
}: UseOutboundActionsProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [exportModalTarget, setExportModalTarget] = useState<string | null>(null);
  const [galleryImages, setGalleryImages] = useState<Array<{ name?: string; type?: string; data: string }>>([]);
  const [galleryIndex, setGalleryIndex] = useState<number>(0);
  const [isGalleryOpen, setIsGalleryOpen] = useState<boolean>(false);
  const [galleryTitle, setGalleryTitle] = useState<string>('معاينة المرفقات');
  const [shippingPrintPrompt, setShippingPrintPrompt] = useState<ShippingOrder | null>(null);

  const openGallery = (
    images: Array<{ name?: string; type?: string; data?: string; size?: number }>,
    startIndex = 0,
    title = 'معاينة المرفقات'
  ) => {
    if (!images || images.length === 0) return;
    const valid = images.filter(
      (img): img is { name?: string; type?: string; data: string; size?: number } => Boolean(img.data)
    );
    if (valid.length === 0) return;
    setGalleryImages(valid);
    setGalleryIndex(startIndex);
    setGalleryTitle(title);
    setIsGalleryOpen(true);
  };

  const handlePrintShippingOrder = (so: ShippingOrder) => {
    if (so.attachments && so.attachments.length > 0) {
      setShippingPrintPrompt(so);
    } else {
      setPrintData({ type: 'SHIPPING_ORDER', data: so });
    }
  };

  const handleCreateInvoice = (type: 'مبدئية' | 'نهائية') => {
    if (!hasPermission('invoices', 'create')) {
      toast.error('ليس لديك صلاحية لإنشاء الفواتير.');
      return;
    }

    const newInvoice: Invoice = {
      id: '',
      isDraft: true,
      type,
      customerName: '',
      date: localDateTimeISO(),
      items: [],
      total: 0,
      discount: 0,
      netTotal: 0,
      notes: '',
      terms: '',
      sourceTab: 'invoices',
      createdBy: currentUser
        ? {
            id: currentUser.id,
            name: currentUser.displayName,
            jobTitle: currentUser.jobTitle || 'مدير مبيعات',
            signature: currentUser.signature || '',
            stamp: currentUser.stamp || '',
          }
        : undefined,
    };

    setEditingInvoice(newInvoice);
    setViewState('edit_invoice');
    window.scrollTo(0, 0);
  };

  const deleteInvoice = async (inv: Invoice) => {
    if (!hasPermission('invoices', 'delete')) { toast.error('ليس لديك صلاحية لحذف الفواتير.'); return; }
    const ok = await confirm({
      title: 'حذف الفاتورة',
      message: 'هل أنت متأكد من حذف هذه الفاتورة؟ (سيتم إرجاع المنتجات المباعة لحالتها السابقة في أوامر التصنيع وسيتم نقل الفاتورة إلى سجل المحذوفات)',
      confirmLabel: 'حذف الفاتورة',
      variant: 'danger',
    });
    if (ok) {
      if (inv.type === 'نهائية') {
        const sns = (inv.items || []).map((i) => i.serialNumber).filter(Boolean);
        setWorkOrders((prev: WorkOrder[]) =>
          prev.map((wo) => {
            let changed = false;
            const newWoItems = (wo.items || []).map((wi: WorkOrderItem) => {
              if (wi.serialNumber && !isBatchLine(wi) && sns.includes(wi.serialNumber)) {
                changed = true;
                return { ...wi, status: wi.mfgStatus || 'جاهز' };
              }
              return wi;
            });
            return changed ? { ...wo, items: newWoItems } : wo;
          })
        );
      }
      setDeletedInvoices([{ ...inv, deletedAt: new Date().toISOString() }, ...deletedInvoices]);
      setInvoices(invoices.filter((i) => i.id !== inv.id));
      logAudit({
        actionType: 'delete',
        entityType: 'فواتير المبيعات',
        entityId: inv.id,
        title: `حذف فاتورة ونقلها للمحذوفات: ${inv.id}`,
        details: `النوع: ${inv.type} | العميل: ${inv.customerName || '--'} | الإجمالي: ${
          inv.totalAmount ? formatCurrency(inv.totalAmount) : '--'
        } د.ل`,
        targetCollection: 'invoices',
        previousState: inv,
      });
    }
  };

  const deleteShippingOrder = async (so: ShippingOrder) => {
    if (!hasPermission('invoices', 'delete')) { toast.error('ليس لديك صلاحية لحذف أوامر النقل.'); return; }
    const ok = await confirm({
      title: 'حذف أمر النقل',
      message: 'هل أنت متأكد من حذف أمر النقل هذا من السجل؟ (سيتم إرجاع حالة المنتجات لـ "غير منقولة")',
      confirmLabel: 'حذف أمر النقل',
      variant: 'danger',
    });
    if (ok) {
      const sns = (so.items || []).map((i) => (i.serialNumber || i.sn)?.trim()).filter(Boolean);
      setWorkOrders((prev: WorkOrder[]) =>
        prev.map((wo) => {
          let changed = false;
          const newWoItems = (wo.items || []).map((wi: WorkOrderItem) => {
            const sn = isBatchLine(wi) ? undefined : wi.serialNumber?.trim();
            if (sn && sns.includes(sn)) {
              changed = true;
              const copy = { ...wi, shippingStatus: 'غير منقولة' };
              delete copy.shippingOrderId;
              delete copy.shippingOrderDate;
              return copy;
            }
            return wi;
          });
          return changed ? { ...wo, items: newWoItems } : wo;
        })
      );
      setShippingOrders(shippingOrders.filter((x) => x.id !== so.id));
      logAudit({
        actionType: 'delete',
        entityType: 'أوامر النقل',
        entityId: so.id,
        title: `حذف أمر نقل: ${so.id}`,
        details: `السائق: ${so.driverName || so.driver?.name || '--'} | الوجهة: ${so.destination || '--'}`,
        targetCollection: 'shipping_orders',
        previousState: so,
      });
    }
  };

  const exportInvoicesToExcel = (filters: ExportFilters) => {
    let data = filteredInvoices;
    if (filters.dateFrom) data = data.filter((inv) => new Date(inv.date) >= new Date(filters.dateFrom));
    if (filters.dateTo) data = data.filter((inv) => new Date(inv.date) <= new Date(filters.dateTo + 'T23:59:59'));
    if (filters.refIdFrom) data = data.filter((inv) => String(inv.id) >= String(filters.refIdFrom));
    if (filters.refIdTo) data = data.filter((inv) => String(inv.id) <= String(filters.refIdTo));
    const headers = ['الرقم الإشاري', 'النوع', 'الزبون / الفني', 'التاريخ', 'المبلغ', 'ملاحظات / تخصص'];
    const rows = data.map((inv) => [
      inv.id || '',
      inv.type === 'إنتاجية' ? 'إنتاجية فنيين' : inv.type || '',
      inv.customerName || '',
      inv.date ? new Date(inv.date).toLocaleDateString('en-GB') : '',
      inv.netTotal || 0,
      inv.notes || inv.items?.map((it) => it.specialty).filter(Boolean).join(', ') || '',
    ]);
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws['!dir'] = 'rtl';
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'الفواتير');
    XLSX.writeFile(wb, `الفواتير_${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}.xlsx`);
  };

  const exportShippingToExcel = (filters: ExportFilters) => {
    let data = filteredShipping;
    if (filters.dateFrom) data = data.filter((so) => new Date(so.date) >= new Date(filters.dateFrom));
    if (filters.dateTo) data = data.filter((so) => new Date(so.date) <= new Date(filters.dateTo + 'T23:59:59'));
    const headers = ['الرقم الإشاري', 'التاريخ', 'الوجهة', 'السائق والمركبة', 'عدد المنتجات'];
    const rows = data.map((so) => [
      so.id || '',
      so.date ? new Date(so.date).toLocaleDateString('en-GB') : '',
      so.destination || '',
      `${so.driver?.name || so.driverName || ''} (${so.driver?.truckNumber || ''})`,
      so.items?.length || 0,
    ]);
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws['!dir'] = 'rtl';
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'أوامر النقل');
    XLSX.writeFile(wb, `أوامر_النقل_${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}.xlsx`);
  };

  const exportGeneralToExcel = (filters: ExportFilters) => {
    let data = filteredGeneral;
    if (filters.dateFrom) data = data.filter((r) => new Date(r.date) >= new Date(filters.dateFrom));
    if (filters.dateTo) data = data.filter((r) => new Date(r.date) <= new Date(filters.dateTo + 'T23:59:59'));
    if (filters.refIdFrom) data = data.filter((r) => String(r.id) >= String(filters.refIdFrom));
    if (filters.refIdTo) data = data.filter((r) => String(r.id) <= String(filters.refIdTo));
    const headers = ['الرقم الإشاري', 'التاريخ', 'العميل / الجهة', 'الموضوع'];
    const rows = data.map((record) => [
      record.id || '',
      record.date ? new Date(record.date).toLocaleDateString('en-GB') : '',
      record.customerName || '',
      record.subject || '',
    ]);
    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws['!dir'] = 'rtl';
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'السجل العام');
    XLSX.writeFile(wb, `السجل_العام_${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}.xlsx`);
  };

  return {
    exportModalTarget,
    setExportModalTarget,
    galleryImages,
    galleryIndex,
    isGalleryOpen,
    galleryTitle,
    openGallery,
    setIsGalleryOpen,
    shippingPrintPrompt,
    setShippingPrintPrompt,
    handlePrintShippingOrder,
    handleCreateInvoice,
    deleteInvoice,
    deleteShippingOrder,
    exportInvoicesToExcel,
    exportShippingToExcel,
    exportGeneralToExcel,
  };
}
