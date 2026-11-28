import { useState } from 'react';
import * as XLSX from 'xlsx';
import { parseDateSafely } from '../../../utils/formatters';
import type { PurchaseInvoice } from '../../../types';
import type { ExportFilters } from '../../../components/ui/ExportFilterModal';
import type { CollectionSetter } from '../../../hooks/useDatabaseCollection';
import { useToast } from '../../../context/ToastContext';
import { useConfirm } from '../../../context/ConfirmContext';

export interface UsePurchasesActionsProps {
  purchaseInvoices: PurchaseInvoice[];
  setPurchaseInvoices: CollectionSetter<PurchaseInvoice>;
  filteredInvoices: PurchaseInvoice[];
  hasDeletePermission: boolean;
  hasPrintPermission: boolean;
  setPrintData: (val: { type: string; data: unknown } | null) => void;
}

export function usePurchasesActions({
  setPurchaseInvoices,
  filteredInvoices,
  hasDeletePermission,
  hasPrintPermission,
  setPrintData,
}: UsePurchasesActionsProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [showExportModal, setShowExportModal] = useState(false);
  const [viewingAttachmentsFor, setViewingAttachmentsFor] = useState<PurchaseInvoice | null>(null);
  const [activeAttachmentIdx, setActiveAttachmentIdx] = useState(0);
  const [viewingInvoiceDetails, setViewingInvoiceDetails] = useState<PurchaseInvoice | null>(null);

  const handleDeleteInvoice = async (id: string) => {
    if (!hasDeletePermission) { toast.error('ليس لديك صلاحية لحذف فاتورة المشتريات'); return; }
    const ok = await confirm({
      title: 'حذف فاتورة المشتريات',
      message: 'هل أنت متأكد من حذف فاتورة المشتريات هذه نهائياً؟',
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (!ok) return;
    setPurchaseInvoices((prev) => prev.filter((inv) => inv.id !== id));
    if (viewingInvoiceDetails?.id === id) setViewingInvoiceDetails(null);
    toast.success('تم حذف فاتورة المشتريات');
  };

  const handlePrintInvoice = (inv: PurchaseInvoice) => {
    if (!hasPrintPermission) { toast.error('ليس لديك صلاحية للطباعة'); return; }
    setPrintData({ type: 'PURCHASE_INVOICE', data: inv });
  };

  const exportPurchasesToExcel = (filters: ExportFilters) => {
    let data = filteredInvoices;
    if (filters.dateFrom) data = data.filter((inv) => parseDateSafely(inv.date || inv.id) >= new Date(filters.dateFrom));
    if (filters.dateTo) data = data.filter((inv) => parseDateSafely(inv.date || inv.id) <= new Date(filters.dateTo + 'T23:59:59'));
    if (filters.refIdFrom) data = data.filter((inv) => (inv.id || '') >= filters.refIdFrom!);
    if (filters.refIdTo) data = data.filter((inv) => (inv.id || '') <= filters.refIdTo!);

    const headers = [
      '#',
      'الرقم الإشاري',
      'التاريخ',
      'المورد',
      'رقم فاتورة المورد',
      'الحالة',
      'عدد الأصناف',
      'تفاصيل الأصناف والكميات',
      'الإجمالي قبل الخصم',
      'الخصم',
      'الصافي النهائي',
      'مُسجل الفاتورة',
      'ملاحظات',
    ];

    const rows = data.map((inv, idx) => {
      const itemsDetail =
        inv.items?.map((it) => `${it.itemName} (${it.qty || 1} ${it.unit || ''} × ${it.price || it.unitPrice || 0})`).join(' | ') || '';
      const isDraft = inv.status === 'draft' || !inv.items || inv.items.length === 0;
      return [
        idx + 1,
        inv.id || '',
        inv.date ? new Date(inv.date).toLocaleDateString('en-GB') : '',
        inv.supplierName || '',
        inv.invoiceNumber || '',
        isDraft ? 'مسودة' : 'مكتملة',
        inv.items?.length || 0,
        itemsDetail,
        inv.total || inv.netTotal || 0,
        inv.discount || 0,
        inv.netTotal || inv.total || 0,
        inv.createdBy || 'مدير النظام',
        inv.notes || '',
      ];
    });

    const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
    ws['!dir'] = 'rtl';
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'فواتير المشتريات');
    XLSX.writeFile(
      wb,
      `فواتير_المشتريات_${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}.xlsx`
    );
  };

  const handleOpenAttachments = (inv: PurchaseInvoice, idx = 0) => {
    setViewingAttachmentsFor(inv);
    setActiveAttachmentIdx(idx);
  };

  return {
    showExportModal,
    setShowExportModal,
    viewingAttachmentsFor,
    setViewingAttachmentsFor,
    activeAttachmentIdx,
    setActiveAttachmentIdx,
    viewingInvoiceDetails,
    setViewingInvoiceDetails,
    handleDeleteInvoice,
    handlePrintInvoice,
    exportPurchasesToExcel,
    handleOpenAttachments,
  };
}
