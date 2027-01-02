import React, { useState } from 'react';
import { useSubscription } from '../../../context/SubscriptionContext';
import { RefText } from '../../../components/ui/RefText';
import { Printer, FileEdit, Trash2, Undo2 } from 'lucide-react';
import { ReturnInvoiceDialog } from '../../../components/payments';
import { Button, IconButton } from '../../../components/ui/Button';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { ConvertProformaButton } from './ConvertProformaButton';
import { OutboundTableFooter, RefChip, SortableTh } from './OutboundTableParts';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import type { OutboundGeneralRecord, Invoice, ShippingOrder, Letter } from '../types';
import { useConfirm } from '../../../context/ConfirmContext';
import { useToast } from '../../../context/ToastContext';

export interface GeneralOutboundTableProps {
  viewMode: ResponsiveViewMode;
  paginatedGeneral: OutboundGeneralRecord[];
  filteredGeneral: OutboundGeneralRecord[];
  currentPage: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  rowsPerPage: number;
  totalGeneralPages: number;
  handleSort: (key: string) => void;
  getSortIcon: (key: string) => React.ReactNode;
  hasPermission: (resource: string, action: string) => boolean;
  setPrintData: (val: { type: string; data: unknown } | null) => void;
  handlePrintShippingOrder: (so: ShippingOrder) => void;
  openEditShippingOrder: (so: ShippingOrder) => void;
  setEditingInvoice: (inv: Invoice) => void;
  setViewState: (state: string) => void;
  deleteInvoice: (inv: Invoice) => void;
  deleteShippingOrder: (so: ShippingOrder) => void;
  letters: Letter[];
  setLetters: React.Dispatch<React.SetStateAction<Letter[]>>;
  setExportModalTarget: (target: string | null) => void;
}

export const GeneralOutboundTable: React.FC<GeneralOutboundTableProps> = ({
  viewMode,
  paginatedGeneral,
  filteredGeneral,
  currentPage,
  setCurrentPage,
  rowsPerPage,
  totalGeneralPages,
  handleSort,
  getSortIcon,
  hasPermission,
  setPrintData,
  handlePrintShippingOrder,
  openEditShippingOrder,
  setEditingInvoice,
  setViewState,
  deleteInvoice,
  deleteShippingOrder,
  letters,
  setLetters,
  setExportModalTarget,
}) => {
  const confirm = useConfirm();
  const toast = useToast();
  const handlePrintRecord = (record: OutboundGeneralRecord) => {
    if (record.sourceType === 'invoice' || record.sourceType === 'tech_invoice') {
      setPrintData({ type: 'INVOICE', data: record.original });
    } else if (record.sourceType === 'shipping') {
      handlePrintShippingOrder(record.original);
    } else if (record.sourceType === 'letter') {
      setPrintData({ type: 'LETTER', data: record.original });
    }
  };

  const handleDeleteRecord = async (record: OutboundGeneralRecord) => {
    if (record.sourceType === 'invoice' || record.sourceType === 'tech_invoice') {
      deleteInvoice(record.original);
    } else if (record.sourceType === 'shipping') {
      deleteShippingOrder(record.original);
    } else if (record.sourceType === 'letter') {
      const ok = await confirm({
        title: 'حذف المراسلة',
        message: 'هل أنت متأكد من حذف هذه الرسالة؟',
        confirmLabel: 'حذف',
        variant: 'danger',
      });
      if (!ok) return;
      setLetters(letters.filter((l) => l.id !== record.original.id));
      toast.success('تم حذف الرسالة');
    }
  };

  const SOURCE_TONE: Record<OutboundGeneralRecord['sourceType'], BadgeTone> = {
    tech_invoice: 'neutral',
    invoice: 'brand',
    shipping: 'success',
    letter: 'info',
  };
  const canEdit = (record: OutboundGeneralRecord) =>
    hasPermission('invoices', 'edit') && record.sourceType !== 'letter';
  const editRecord = (record: OutboundGeneralRecord) => {
    if (record.sourceType === 'shipping') {
      openEditShippingOrder(record.original);
    } else if (record.sourceType === 'invoice' || record.sourceType === 'tech_invoice') {
      setEditingInvoice(record.original);
      setViewState('edit_invoice');
      window.scrollTo(0, 0);
    }
  };
  const editLabel = (record: OutboundGeneralRecord) => (record.sourceType === 'shipping' ? 'تعديل أمر النقل' : 'تعديل الفاتورة');
  const [returnTarget, setReturnTarget] = useState<Invoice | null>(null);
  const { hasFeature } = useSubscription();
  const returnButton = (record: OutboundGeneralRecord) => {
    if (record.sourceType !== 'invoice') return null;
    const inv = record.original as Invoice;
    const allowed =
      hasFeature('sales_returns') &&
      inv.type === 'نهائية' &&
      !inv.isDraft &&
      (hasPermission('invoices', 'return') || (inv.source === 'pos' && hasPermission('pos', 'return')));
    return allowed ? (
      <IconButton
        icon={Undo2}
        label="استرجاع الفاتورة"
        size="sm"
        className="text-warning-ink hover:bg-warning-soft hover:text-warning-ink"
        onClick={() => setReturnTarget(inv)}
      />
    ) : null;
  };
  const convertButton = (record: OutboundGeneralRecord) =>
    record.sourceType === 'invoice' ? (
      <ConvertProformaButton
        invoice={record.original as Invoice}
        canCreate={hasPermission('invoices', 'create')}
      />
    ) : null;
  const deleteButton = (record: OutboundGeneralRecord) =>
    hasPermission('invoices', 'delete') ? (
      <IconButton
        icon={Trash2}
        label="حذف السجل"
        size="sm"
        className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
        onClick={() => handleDeleteRecord(record)}
      />
    ) : null;

  return (
    <Card flush>
      {viewMode === 'table' ? (
        <div className="overflow-x-auto w-full">
          <table className="w-full text-start text-sm">
            <thead className="bg-surface-muted text-ink-muted text-xs border-b border-border-subtle">
              <tr>
                <SortableTh label="الرقم الإشاري" sortKey="id" handleSort={handleSort} getSortIcon={getSortIcon} className="text-start" />
                <SortableTh label="التاريخ" sortKey="date" handleSort={handleSort} getSortIcon={getSortIcon} className="text-center" />
                <SortableTh label="العميل / الجهة" sortKey="customerName" handleSort={handleSort} getSortIcon={getSortIcon} className="text-start" />
                <SortableTh label="الموضوع" sortKey="subject" handleSort={handleSort} getSortIcon={getSortIcon} className="text-start" />
                <th scope="col" className="px-4 py-3 font-semibold text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {paginatedGeneral.map((record, idx) => (
                <tr key={`general-${record.id}-${idx}`} className="hover:bg-surface-muted/60 transition-colors">
                  <td className="px-4 py-3 font-mono font-semibold text-ink break-words whitespace-normal leading-relaxed max-w-xs md:max-w-sm lg:max-w-md">
                    <RefText value={record.id} />
                  </td>
                  <td className="px-4 py-3 text-center whitespace-nowrap text-ink-muted tabular-nums">
                    {new Date(record.date).toLocaleDateString('ar-LY')}
                  </td>
                  <td className="px-4 py-3 font-semibold text-ink">{record.customerName}</td>
                  <td className="px-4 py-3">
                    <Badge tone={SOURCE_TONE[record.sourceType]}>{record.subject}</Badge>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <div className="flex gap-1 justify-center">
                      {convertButton(record)}
                      <Button variant="ghost" size="sm" icon={Printer} onClick={() => handlePrintRecord(record)}>
                        طباعة
                      </Button>
                      {canEdit(record) && (
                        <IconButton icon={FileEdit} label={editLabel(record)} size="sm" onClick={() => editRecord(record)} />
                      )}
                      {returnButton(record)}
                      {deleteButton(record)}
                    </div>
                  </td>
                </tr>
              ))}
              {paginatedGeneral.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-10 text-center text-ink-muted">
                    لا توجد سجلات مطابقة.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-4 bg-surface-app">
          {paginatedGeneral.length === 0 ? (
            <div className="col-span-full p-10 text-center text-ink-muted">لا توجد سجلات.</div>
          ) : (
            paginatedGeneral.map((record, idx) => (
              <div
                key={`general-card-${record.id}-${idx}`}
                className="bg-surface-card p-4 rounded-card shadow-card border border-border-subtle flex flex-col"
              >
                <div className="flex flex-wrap justify-between items-start gap-2 mb-3 border-b border-border-subtle pb-3">
                  <div className="min-w-0 flex-1">
                    <RefChip value={record.id} className="mb-1.5" />
                    <div className="text-xs text-ink-muted tabular-nums">{new Date(record.date).toLocaleDateString('ar-LY')}</div>
                  </div>
                  <Badge tone={SOURCE_TONE[record.sourceType]} className="shrink-0">
                    {record.subject}
                  </Badge>
                </div>
                <div className="flex-1 mb-4">
                  <div className="text-xs text-ink-muted mb-1">العميل / الجهة</div>
                  <div className="font-bold text-ink">{record.customerName}</div>
                </div>
                <div className="flex flex-wrap justify-end gap-1.5 border-t border-border-subtle pt-3">
                  {convertButton(record)}
                  <Button variant="secondary" size="sm" icon={Printer} onClick={() => handlePrintRecord(record)}>
                    طباعة
                  </Button>
                  {canEdit(record) && (
                    <Button variant="secondary" size="sm" icon={FileEdit} onClick={() => editRecord(record)}>
                      تعديل
                    </Button>
                  )}
                  {returnButton(record)}
                      {deleteButton(record)}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <OutboundTableFooter
        onExport={() => setExportModalTarget('general')}
        total={filteredGeneral.length}
        noun="سجل"
        currentPage={currentPage}
        rowsPerPage={rowsPerPage}
        totalPages={totalGeneralPages}
        setCurrentPage={setCurrentPage}
      />
      {returnTarget && <ReturnInvoiceDialog invoice={returnTarget} onClose={() => setReturnTarget(null)} />}
    </Card>
  );
};
