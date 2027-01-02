import React, { useState } from 'react';
import { RefText } from '../../../components/ui/RefText';
import { Printer, Receipt, FileEdit, Trash2, Undo2, Wallet } from 'lucide-react';
import { Button, IconButton } from '../../../components/ui/Button';
import { Badge, type BadgeTone } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';
import { ConvertProformaButton } from './ConvertProformaButton';
import { OutboundTableFooter, RefChip, SortableTh } from './OutboundTableParts';
import { formatCurrency } from '../../../utils/formatters';
import { RECEIVABLE_INVOICE_TYPE, remainingAmount } from '../../../config/payments';
import { PaymentStatusBadge, RecordPaymentModal, ReturnInvoiceDialog, type PayableDocument } from '../../../components/payments';
import { useSubscription } from '../../../context/SubscriptionContext';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import type { PrintData } from '../../../types';
import type { Invoice } from '../types';

export interface InvoicesTableProps {
  viewMode: ResponsiveViewMode;
  paginatedInvoices: Invoice[];
  filteredInvoices: Invoice[];
  currentPage: number;
  setCurrentPage: React.Dispatch<React.SetStateAction<number>>;
  rowsPerPage: number;
  totalInvoicesPages: number;
  filterType: string;
  handleSort: (key: string) => void;
  getSortIcon: (key: string) => React.ReactNode;
  hasPermission: (resource: string, action: string) => boolean;
  setPrintData: (val: PrintData | null) => void;
  setEditingInvoice: (inv: Invoice) => void;
  setViewState: (state: string) => void;
  deleteInvoice: (inv: Invoice) => void;
  setExportModalTarget: (target: string | null) => void;
}

export const InvoicesTable: React.FC<InvoicesTableProps> = ({
  viewMode,
  paginatedInvoices,
  filteredInvoices,
  currentPage,
  setCurrentPage,
  rowsPerPage,
  totalInvoicesPages,
  filterType,
  handleSort,
  getSortIcon,
  hasPermission,
  setPrintData,
  setEditingInvoice,
  setViewState,
  deleteInvoice,
  setExportModalTarget,
}) => {
  const [paymentTarget, setPaymentTarget] = useState<PayableDocument | null>(null);
  const [returnTarget, setReturnTarget] = useState<Invoice | null>(null);
  const { hasFeature } = useSubscription();
  const canReturn = (inv: Invoice) =>
    hasFeature('sales_returns') &&
    inv.type === RECEIVABLE_INVOICE_TYPE &&
    !inv.isDraft &&
    (hasPermission('invoices', 'return') || (inv.source === 'pos' && hasPermission('pos', 'return')));
  const returnButton = (inv: Invoice) =>
    filterType !== 'محذوفة' && canReturn(inv) ? (
      <IconButton
        icon={Undo2}
        label="استرجاع الفاتورة"
        size="sm"
        className="text-warning-ink hover:bg-warning-soft hover:text-warning-ink"
        onClick={() => setReturnTarget(inv)}
      />
    ) : null;
  const archivedBadge = (inv: Invoice) =>
    inv.archiveReason === 'returned' ? (
      <Badge tone="warning">
        مسترجعة{inv.returnedOn ? ` في: ${new Date(`${inv.returnedOn}T12:00:00`).toLocaleDateString('ar-LY')}` : ''}
        {inv.returnMode === 'refund' ? ' · رُدّ المبلغ' : inv.returnMode === 'credit' ? ' · رصيد للعميل' : ''}
      </Badge>
    ) : (
      <Badge tone="danger">حُذفت في: {deletedOn(inv)}</Badge>
    );
  const canSeePayments = hasPermission('payments', 'view');
  const isReceivable = (inv: Invoice) => inv.type === RECEIVABLE_INVOICE_TYPE && filterType !== 'محذوفة';
  const openPayments = (inv: Invoice) =>
    setPaymentTarget({ id: inv.id, partyName: inv.customerName, netTotal: inv.netTotal, paidAmount: inv.paidAmount });
  const paymentButton = (inv: Invoice) =>
    canSeePayments && isReceivable(inv) ? (
      <IconButton
        icon={Wallet}
        label="الدفعات والتحصيل"
        variant="ghost"
        size="sm"
        className="text-success-ink hover:bg-success-soft hover:text-success-ink"
        onClick={() => openPayments(inv)}
      />
    ) : null;

  const typeTone = (type: string): BadgeTone => (type === 'نهائية' ? 'brand' : type === 'إنتاجية' ? 'info' : 'neutral');
  const typeLabel = (type: string) => (type === 'إنتاجية' ? 'إنتاجية فنيين' : type);
  const openEditor = (inv: Invoice) => {
    setEditingInvoice(inv);
    setViewState('edit_invoice');
    window.scrollTo(0, 0);
  };
  const deletedOn = (inv: Invoice) => (inv.deletedAt ? new Date(inv.deletedAt).toLocaleDateString('ar-LY') : 'غير معروف');

  const specialties = (inv: Invoice) =>
    inv.type === 'إنتاجية' ? (
      <div className="flex flex-wrap gap-1 mt-1.5">
        {Array.from(new Set((inv.items || []).map((it) => it.specialty).filter((s): s is string => Boolean(s)))).map((spec) => (
          <Badge key={spec} tone="warning" className="!text-[10px] !px-1.5 !py-0">
            {spec}
          </Badge>
        ))}
        {(inv.items?.length || 0) > 0 && (
          <span className="text-[11px] text-ink-muted self-center">
            ({inv.items.length} {inv.items.length === 1 ? 'منتج' : 'منتجات'})
          </span>
        )}
      </div>
    ) : null;

  const rowActions = (inv: Invoice) => (
    <>
      {paymentButton(inv)}
      {hasPermission('invoices', 'print') && (
        <>
          <IconButton icon={Printer} label="طباعة A4" size="sm" onClick={() => setPrintData({ type: 'INVOICE', data: inv, printMode: 'a4' })} />
          <Button
            variant="ghost"
            size="sm"
            icon={Receipt}
            title="إيصال حراري (80mm)"
            onClick={() => setPrintData({ type: 'INVOICE', data: inv, printMode: 'thermal_80mm' })}
            className="!px-2"
          >
            80mm
          </Button>
        </>
      )}
    </>
  );

  const deleteButton = (inv: Invoice) =>
    hasPermission('invoices', 'delete') ? (
      <IconButton
        icon={Trash2}
        label="إلغاء وحذف الفاتورة"
        size="sm"
        className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
        onClick={() => deleteInvoice(inv)}
      />
    ) : null;

  const isDeletedView = filterType === 'محذوفة';

  return (
    <Card flush>
      {viewMode === 'table' ? (
        <div className="overflow-x-auto w-full">
          <table className="w-full text-start text-sm">
            <thead className="bg-surface-muted text-ink-muted text-xs border-b border-border-subtle">
              <tr>
                <SortableTh label="الرقم الإشاري" sortKey="id" handleSort={handleSort} getSortIcon={getSortIcon} className="w-64 whitespace-nowrap text-start" />
                <SortableTh label="النوع" sortKey="type" handleSort={handleSort} getSortIcon={getSortIcon} className="text-center" />
                <SortableTh
                  label={filterType === 'إنتاجية' ? 'الفني' : 'الزبون / الفني'}
                  sortKey="customerName"
                  handleSort={handleSort}
                  getSortIcon={getSortIcon}
                  className="text-start"
                />
                <SortableTh label="التاريخ" sortKey="date" handleSort={handleSort} getSortIcon={getSortIcon} className="w-32 whitespace-nowrap text-center" />
                <SortableTh label="المبلغ" sortKey="netTotal" handleSort={handleSort} getSortIcon={getSortIcon} className="text-center" />
                <th scope="col" className="px-4 py-3 font-semibold text-center whitespace-nowrap">السداد</th>
                <th scope="col" className="px-4 py-3 font-semibold text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {paginatedInvoices.map((inv, idx) => (
                <tr key={`inv-${inv.id}-${idx}`} className="hover:bg-surface-muted/60 transition-colors">
                  <td className="px-4 py-3 font-mono font-semibold text-ink break-words whitespace-normal leading-relaxed max-w-xs md:max-w-sm lg:max-w-md"><RefText value={inv.id} /></td>
                  <td className="px-4 py-3 text-center">
                    <Badge tone={typeTone(inv.type)}>{typeLabel(inv.type)}</Badge>
                  </td>
                  <td className="px-4 py-3 font-semibold text-ink">
                    <div>{inv.customerName}</div>
                    {specialties(inv)}
                  </td>
                  <td className="px-4 py-3 text-center text-ink-muted whitespace-nowrap tabular-nums">{new Date(inv.date).toLocaleDateString('ar-LY')}</td>
                  <td className="px-4 py-3 text-center font-bold text-ink tabular-nums" dir="ltr">{formatCurrency(inv.netTotal)}</td>
                  <td className="px-4 py-3 text-center">
                    {isReceivable(inv) ? (
                      <div className="flex flex-col items-center gap-1">
                        <PaymentStatusBadge netTotal={inv.netTotal} paidAmount={inv.paidAmount} />
                        {remainingAmount(inv.netTotal, inv.paidAmount) > 0 && (
                          <span className="text-[11px] font-semibold text-danger-ink tabular-nums" dir="ltr">
                            {formatCurrency(remainingAmount(inv.netTotal, inv.paidAmount))}
                          </span>
                        )}
                      </div>
                    ) : (
                      // A proforma is never paid: its next step goes here instead.
                      <ConvertProformaButton
                        invoice={inv}
                        canCreate={!isDeletedView && hasPermission('invoices', 'create')}
                        fallback={<span className="text-ink-muted/50">—</span>}
                      />
                    )}
                  </td>
                  <td className="px-4 py-3 text-center">
                    {isDeletedView ? (
                      archivedBadge(inv)
                    ) : (
                      <div className="flex gap-1 justify-center">
                        {rowActions(inv)}
                        {hasPermission('invoices', 'edit') && <IconButton icon={FileEdit} label="تعديل" size="sm" onClick={() => openEditor(inv)} />}
                        {returnButton(inv)}
                        {deleteButton(inv)}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {paginatedInvoices.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-10 text-center text-ink-muted">
                    لا توجد فواتير مطابقة.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3 sm:gap-4 bg-surface-app">
          {paginatedInvoices.length === 0 ? (
            <div className="col-span-full p-10 text-center text-ink-muted">لا توجد فواتير مطابقة.</div>
          ) : (
            paginatedInvoices.map((inv) => (
              <div
                key={`inv-card-${inv.id}`}
                className={`bg-surface-card p-4 rounded-card shadow-card border flex flex-col ${isDeletedView ? 'border-danger-ink/30' : 'border-border-subtle'}`}
              >
                <div className="flex flex-wrap justify-between items-start gap-2 mb-3 border-b border-border-subtle pb-3">
                  <div className="min-w-0 flex-1">
                    <RefChip value={inv.id} className="mb-1.5" />
                    <div className="text-xs text-ink-muted tabular-nums">{new Date(inv.date).toLocaleDateString('ar-LY')}</div>
                  </div>
                  <Badge tone={typeTone(inv.type)} className="shrink-0">
                    {typeLabel(inv.type)}
                  </Badge>
                </div>
                <div className="flex-1 mb-4">
                  <div className="text-xs text-ink-muted mb-1">{inv.type === 'إنتاجية' ? 'الفني' : 'العميل'}</div>
                  <div className="font-bold text-ink text-base break-words">{inv.customerName}</div>
                  {specialties(inv)}
                </div>
                <div className="grid grid-cols-2 gap-2 bg-surface-muted p-2.5 rounded-control mb-4 text-center">
                  <div>
                    <div className="text-[11px] text-ink-muted">الإجمالي</div>
                    <div className="font-bold text-ink text-sm tabular-nums" dir="ltr">{formatCurrency(inv.netTotal)}</div>
                  </div>
                  {isReceivable(inv) ? (
                    <div>
                      <div className="text-[11px] text-ink-muted">المتبقي</div>
                      <div className="font-bold text-danger-ink text-sm tabular-nums" dir="ltr">
                        {formatCurrency(remainingAmount(inv.netTotal, inv.paidAmount))}
                      </div>
                      <PaymentStatusBadge netTotal={inv.netTotal} paidAmount={inv.paidAmount} className="mt-1" />
                    </div>
                  ) : (
                    <div>
                      <div className="text-[11px] text-ink-muted">السداد</div>
                      <div className="text-ink-muted/50 text-sm">—</div>
                    </div>
                  )}
                </div>
                <div className="flex flex-wrap justify-between items-center gap-2 border-t border-border-subtle pt-3">
                  <div className="flex flex-wrap gap-1">
                    {!isDeletedView && (
                      <ConvertProformaButton invoice={inv} canCreate={hasPermission('invoices', 'create')} />
                    )}
                    {rowActions(inv)}
                    {returnButton(inv)}
                    {!isDeletedView && deleteButton(inv)}
                  </div>
                  {!isDeletedView && (
                    <Button variant="soft" size="sm" onClick={() => openEditor(inv)}>
                      تعديل / عرض
                    </Button>
                  )}
                  {isDeletedView && (inv.deletedAt || inv.archiveReason === 'returned') && archivedBadge(inv)}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      <OutboundTableFooter
        onExport={() => setExportModalTarget('invoices')}
        total={filteredInvoices.length}
        noun="فاتورة"
        currentPage={currentPage}
        rowsPerPage={rowsPerPage}
        totalPages={totalInvoicesPages}
        setCurrentPage={setCurrentPage}
      />
      {returnTarget && <ReturnInvoiceDialog invoice={returnTarget} onClose={() => setReturnTarget(null)} />}
      {paymentTarget && <RecordPaymentModal partyType="customer" document={paymentTarget} onClose={() => setPaymentTarget(null)} />}
    </Card>
  );
};
