import React, { useState } from 'react';
import { Download, Printer, Receipt, FileEdit, Trash2, Wallet } from 'lucide-react';
import { formatCurrency } from '../../../utils/formatters';
import { RECEIVABLE_INVOICE_TYPE, remainingAmount } from '../../../config/payments';
import { PaymentStatusBadge, RecordPaymentModal, type PayableDocument } from '../../../components/payments';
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
  const canSeePayments = hasPermission('payments', 'view');
  const isReceivable = (inv: Invoice) => inv.type === RECEIVABLE_INVOICE_TYPE && filterType !== 'محذوفة';
  const openPayments = (inv: Invoice) =>
    setPaymentTarget({ id: inv.id, partyName: inv.customerName, netTotal: inv.netTotal, paidAmount: inv.paidAmount });
  const paymentButton = (inv: Invoice, size: 'sm' | 'lg') =>
    canSeePayments && isReceivable(inv) ? (
      <button
        onClick={() => openPayments(inv)}
        className={`text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded inline-flex items-center justify-center ${size === 'lg' ? 'min-h-[38px] min-w-[38px] rounded-lg' : 'p-2'}`}
        title="الدفعات والتحصيل"
      >
        <Wallet className="w-4 h-4" />
      </button>
    ) : null;

  const getBadgeClass = (type: string) =>
    type === 'نهائية'
      ? 'bg-indigo-100 text-indigo-700'
      : type === 'إنتاجية'
      ? 'bg-amber-100 text-amber-800 border border-amber-300'
      : 'bg-slate-100 text-slate-600';

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {viewMode === 'table' ? (
        <div className="overflow-x-auto w-full">
          <table className="w-full text-start text-sm">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="p-4 w-64 whitespace-nowrap cursor-pointer group select-none hover:bg-slate-100 transition-colors" onClick={() => handleSort('id')}>
                  الرقم الإشاري {getSortIcon('id')}
                </th>
                <th className="p-4 text-center cursor-pointer group select-none hover:bg-slate-100 transition-colors" onClick={() => handleSort('type')}>
                  النوع {getSortIcon('type')}
                </th>
                <th className="p-4 cursor-pointer group select-none hover:bg-slate-100 transition-colors" onClick={() => handleSort('customerName')}>
                  {filterType === 'إنتاجية' ? 'الفني' : 'الزبون / الفني'} {getSortIcon('customerName')}
                </th>
                <th className="p-4 text-center w-32 whitespace-nowrap cursor-pointer group select-none hover:bg-slate-100 transition-colors" onClick={() => handleSort('date')}>
                  التاريخ {getSortIcon('date')}
                </th>
                <th className="p-4 text-center cursor-pointer group select-none hover:bg-slate-100 transition-colors" onClick={() => handleSort('netTotal')}>
                  المبلغ {getSortIcon('netTotal')}
                </th>
                <th className="p-4 text-center whitespace-nowrap">السداد</th>
                <th className="p-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {paginatedInvoices.map((inv, idx) => (
                <tr key={`inv-${inv.id}-${idx}`} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="p-4 font-mono font-bold text-slate-700 break-words whitespace-normal leading-relaxed max-w-xs md:max-w-sm lg:max-w-md">{inv.id}</td>
                  <td className="p-4 text-center">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold ${getBadgeClass(inv.type)}`}>
                      {inv.type === 'إنتاجية' ? 'إنتاجية فنيين' : inv.type}
                    </span>
                  </td>
                  <td className="p-4 font-semibold text-slate-800">
                    <div>{inv.customerName}</div>
                    {inv.type === 'إنتاجية' && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {Array.from(new Set((inv.items || []).map((it) => it.specialty).filter((s): s is string => Boolean(s)))).map((spec, sIdx) => (
                          <span key={sIdx} className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">{spec}</span>
                        ))}
                        {(inv.items?.length || 0) > 0 && (
                          <span className="text-[10px] text-slate-400 font-medium self-center">({inv.items.length} {inv.items.length === 1 ? 'منتج' : 'منتجات'})</span>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="p-4 text-center text-slate-500 whitespace-nowrap">{new Date(inv.date).toLocaleDateString('ar-LY')}</td>
                  <td className="p-4 text-center font-bold text-blue-600 dir-ltr">{formatCurrency(inv.netTotal)}</td>
                  <td className="p-4 text-center">
                    {isReceivable(inv) ? (
                      <div className="flex flex-col items-center gap-1">
                        <PaymentStatusBadge netTotal={inv.netTotal} paidAmount={inv.paidAmount} />
                        {remainingAmount(inv.netTotal, inv.paidAmount) > 0 && (
                          <span className="text-[11px] font-bold text-red-600 tabular-nums" dir="ltr">
                            {formatCurrency(remainingAmount(inv.netTotal, inv.paidAmount))}
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-300">—</span>
                    )}
                  </td>
                  <td className="p-4 text-center">
                    {filterType === 'محذوفة' ? (
                      <span className="text-xs text-red-500 font-bold bg-red-50 px-2 py-1 rounded">
                        حُذفت في: {inv.deletedAt ? new Date(inv.deletedAt).toLocaleDateString('ar-LY') : 'غير معروف'}
                      </span>
                    ) : (
                      <div className="flex gap-2 justify-center">
                        {paymentButton(inv, 'sm')}
                        {hasPermission('invoices', 'print') && (
                          <>
                            <button onClick={() => setPrintData({ type: 'INVOICE', data: inv, printMode: 'a4' })} className="text-slate-600 hover:text-blue-600 bg-slate-100 hover:bg-blue-50 p-2 rounded" title="طباعة A4">
                              <Printer className="w-4 h-4" />
                            </button>
                            <button onClick={() => setPrintData({ type: 'INVOICE', data: inv, printMode: 'thermal_80mm' })} className="text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-2 py-1.5 rounded inline-flex items-center gap-1 text-xs font-bold" title="إيصال حراري (80mm)">
                              <Receipt className="w-3.5 h-3.5" />
                              <span>80mm</span>
                            </button>
                          </>
                        )}
                        {hasPermission('invoices', 'edit') && (
                          <button onClick={() => { setEditingInvoice(inv); setViewState('edit_invoice'); window.scrollTo(0, 0); }} className="text-slate-600 hover:text-orange-600 bg-slate-100 hover:bg-orange-50 p-2 rounded" title="تعديل">
                            <FileEdit className="w-4 h-4" />
                          </button>
                        )}
                        {hasPermission('invoices', 'delete') && (
                          <button onClick={() => deleteInvoice(inv)} className="text-red-500 hover:text-red-600 bg-red-50 hover:bg-red-100 p-2 rounded" title="إلغاء وحذف الفاتورة">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {paginatedInvoices.length === 0 && (
                <tr><td colSpan={7} className="p-8 text-center text-slate-400">لا توجد فواتير مطابقة.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 bg-slate-50/50">
          {paginatedInvoices.length === 0 ? (
            <div className="col-span-full p-10 text-center text-slate-400">لا توجد فواتير مطابقة.</div>
          ) : (
            paginatedInvoices.map((inv) => {
              const isDeleted = filterType === 'محذوفة';
              return (
                <div key={`inv-card-${inv.id}`} className={`bg-white p-4 rounded-xl shadow-sm border transition-shadow hover:shadow-md flex flex-col ${isDeleted ? 'border-red-200 bg-red-50/10' : 'border-slate-200'}`}>
                  <div className="flex flex-wrap justify-between items-start gap-2 mb-3 border-b border-slate-100 pb-3">
                    <div className="min-w-0 flex-1">
                      <span className="font-mono tabular-nums text-xs font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded inline-block mb-2 break-words whitespace-normal max-w-full leading-relaxed">{inv.id}</span>
                      <div className="text-xs text-slate-500 flex items-center gap-1 font-bold tabular-nums">{new Date(inv.date).toLocaleDateString('ar-LY')}</div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${getBadgeClass(inv.type)}`}>
                      {inv.type === 'إنتاجية' ? 'إنتاجية فنيين' : inv.type}
                    </span>
                  </div>
                  <div className="flex-1 mb-4">
                    <div className="text-xs uppercase font-bold text-slate-400 mb-1">{inv.type === 'إنتاجية' ? 'الفني' : 'العميل'}</div>
                    <div className="font-black text-slate-800 text-base break-words">{inv.customerName}</div>
                    {inv.type === 'إنتاجية' && (
                      <div className="flex flex-wrap gap-1 mt-1.5">
                        {Array.from(new Set((inv.items || []).map((it) => it.specialty).filter((s): s is string => Boolean(s)))).map((spec, sIdx) => (
                          <span key={sIdx} className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">{spec}</span>
                        ))}
                        {(inv.items?.length || 0) > 0 && (
                          <span className="text-[10px] text-slate-400 font-medium self-center">({inv.items.length} {inv.items.length === 1 ? 'منتج' : 'منتجات'})</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2 bg-slate-50 p-2 rounded-lg mb-4 text-center">
                    <div>
                      <div className="text-[10px] uppercase font-bold text-slate-400">الإجمالي</div>
                      <div className="font-bold text-emerald-600 text-sm tabular-nums" dir="ltr">{formatCurrency(inv.netTotal)}</div>
                    </div>
                    {isReceivable(inv) ? (
                      <div>
                        <div className="text-[10px] uppercase font-bold text-slate-400">المتبقي</div>
                        <div className="font-bold text-red-600 text-sm tabular-nums" dir="ltr">{formatCurrency(remainingAmount(inv.netTotal, inv.paidAmount))}</div>
                        <PaymentStatusBadge netTotal={inv.netTotal} paidAmount={inv.paidAmount} className="mt-1" />
                      </div>
                    ) : (
                      <div>
                        <div className="text-[10px] uppercase font-bold text-slate-400">السداد</div>
                        <div className="text-slate-300 text-sm">—</div>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap justify-between items-center gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      {paymentButton(inv, 'lg')}
                      {hasPermission('invoices', 'print') && (
                        <>
                          <button onClick={() => setPrintData({ type: 'INVOICE', data: inv, printMode: 'a4' })} className="text-slate-600 hover:text-blue-600 bg-slate-100 hover:bg-blue-50 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg" title="طباعة A4">
                            <Printer className="w-4 h-4" />
                          </button>
                          <button onClick={() => setPrintData({ type: 'INVOICE', data: inv, printMode: 'thermal_80mm' })} className="text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-2.5 min-h-[38px] rounded-lg inline-flex items-center gap-1 text-xs font-bold" title="إيصال حراري (80mm)">
                            <Receipt className="w-3.5 h-3.5" />
                            <span>80mm</span>
                          </button>
                        </>
                      )}
                      {!isDeleted && hasPermission('invoices', 'delete') && (
                        <button onClick={() => deleteInvoice(inv)} className="text-red-500 hover:text-red-600 bg-red-50 hover:bg-red-100 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg" title="إلغاء الفاتورة">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    {!isDeleted && (
                      <button onClick={() => { setEditingInvoice(inv); setViewState('edit_invoice'); window.scrollTo(0, 0); }} className="text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-3 min-h-[38px] rounded-lg font-bold text-xs flex items-center gap-1">
                        تعديل / عرض التفاصيل
                      </button>
                    )}
                    {isDeleted && inv.deletedAt && (
                      <div className="text-xs text-red-500 font-bold self-center">حُذفت في: {new Date(inv.deletedAt).toLocaleDateString('ar-LY')}</div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {filteredInvoices.length > 0 && (
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-col md:flex-row gap-4 items-center justify-between">
          <div className="flex items-center gap-4">
            <button onClick={() => setExportModalTarget('invoices')} className="flex items-center gap-2 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 px-4 py-2 rounded-lg font-bold transition-colors">
              <Download className="w-4 h-4" /> تصدير Excel
            </button>
            <span className="text-sm text-slate-500 font-medium">
              عرض {(currentPage - 1) * rowsPerPage + 1} إلى {Math.min(currentPage * rowsPerPage, filteredInvoices.length)} من {filteredInvoices.length} فاتورة
            </span>
          </div>
          {totalInvoicesPages > 1 && (
            <div className="flex gap-2">
              <button onClick={() => setCurrentPage((p) => Math.max(1, p - 1))} disabled={currentPage === 1} className="px-3 py-1.5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors">
                السابق
              </button>
              <div className="flex gap-1 items-center px-4 font-mono text-sm text-slate-600 font-bold bg-white border border-slate-200 rounded">
                {currentPage} / {totalInvoicesPages}
              </div>
              <button onClick={() => setCurrentPage((p) => Math.min(totalInvoicesPages, p + 1))} disabled={currentPage === totalInvoicesPages} className="px-3 py-1.5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors">
                التالي
              </button>
            </div>
          )}
        </div>
      )}
      {paymentTarget && (
        <RecordPaymentModal partyType="customer" document={paymentTarget} onClose={() => setPaymentTarget(null)} />
      )}
    </div>
  );
};
