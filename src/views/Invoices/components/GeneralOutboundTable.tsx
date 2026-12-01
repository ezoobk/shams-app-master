import React from 'react';
import { Download, Printer, FileEdit, Trash2 } from 'lucide-react';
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

  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
      {viewMode === 'table' ? (
        <div className="overflow-x-auto w-full">
          <table className="w-full text-start text-sm">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th
                  className="p-4 cursor-pointer group select-none hover:bg-slate-100 transition-colors"
                  onClick={() => handleSort('id')}
                >
                  الرقم الإشاري {getSortIcon('id')}
                </th>
                <th
                  className="p-4 text-center cursor-pointer group select-none hover:bg-slate-100 transition-colors"
                  onClick={() => handleSort('date')}
                >
                  التاريخ {getSortIcon('date')}
                </th>
                <th
                  className="p-4 cursor-pointer group select-none hover:bg-slate-100 transition-colors"
                  onClick={() => handleSort('customerName')}
                >
                  العميل / الجهة {getSortIcon('customerName')}
                </th>
                <th
                  className="p-4 cursor-pointer group select-none hover:bg-slate-100 transition-colors"
                  onClick={() => handleSort('subject')}
                >
                  الموضوع {getSortIcon('subject')}
                </th>
                <th className="p-4 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody>
              {paginatedGeneral.map((record, idx) => (
                <tr key={`general-${record.id}-${idx}`} className="border-b border-slate-100 hover:bg-slate-50">
                  <td className="p-4 font-mono font-bold text-slate-800 break-words whitespace-normal leading-relaxed max-w-xs md:max-w-sm lg:max-w-md">
                    {record.id}
                  </td>
                  <td className="p-4 text-center whitespace-nowrap">
                    {new Date(record.date).toLocaleDateString('ar-LY')}
                  </td>
                  <td className="p-4 font-bold">{record.customerName}</td>
                  <td className="p-4">
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold ${
                        record.sourceType === 'tech_invoice'
                          ? 'bg-amber-100 text-amber-800 border border-amber-300'
                          : record.sourceType === 'invoice'
                          ? 'bg-indigo-100 text-indigo-700'
                          : record.sourceType === 'shipping'
                          ? 'bg-emerald-100 text-emerald-700'
                          : 'bg-blue-100 text-blue-700'
                      }`}
                    >
                      {record.subject}
                    </span>
                  </td>
                  <td className="p-4 text-center">
                    <div className="flex gap-2 justify-center">
                      <button
                        onClick={() => handlePrintRecord(record)}
                        className="text-slate-600 hover:text-blue-600 bg-slate-100 hover:bg-blue-50 p-2 rounded flex items-center gap-1 font-bold text-xs"
                      >
                        <Printer className="w-4 h-4" /> طباعة
                      </button>
                      {hasPermission('invoices', 'edit') && record.sourceType === 'shipping' && (
                        <button
                          onClick={() => openEditShippingOrder(record.original)}
                          className="text-slate-600 hover:text-orange-600 bg-slate-100 hover:bg-orange-50 p-2 rounded flex items-center gap-1 font-bold text-xs"
                          title="تعديل أمر النقل"
                        >
                          <FileEdit className="w-4 h-4" />
                        </button>
                      )}
                      {hasPermission('invoices', 'edit') &&
                        (record.sourceType === 'invoice' || record.sourceType === 'tech_invoice') && (
                          <button
                            onClick={() => {
                              setEditingInvoice(record.original);
                              setViewState('edit_invoice');
                              window.scrollTo(0, 0);
                            }}
                            className="text-slate-600 hover:text-orange-600 bg-slate-100 hover:bg-orange-50 p-2 rounded flex items-center gap-1 font-bold text-xs"
                            title="تعديل الفاتورة"
                          >
                            <FileEdit className="w-4 h-4" />
                          </button>
                        )}
                      {hasPermission('invoices', 'delete') && (
                        <button
                          onClick={() => handleDeleteRecord(record)}
                          className="text-red-500 hover:bg-red-50 p-2 rounded"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {paginatedGeneral.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-400">
                    لا توجد سجلات مطابقة.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 bg-slate-50/50">
          {paginatedGeneral.length === 0 ? (
            <div className="col-span-full p-10 text-center text-slate-400">لا توجد سجلات.</div>
          ) : (
            paginatedGeneral.map((record, idx) => (
              <div
                key={`general-card-${record.id}-${idx}`}
                className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 transition-shadow hover:shadow-md flex flex-col"
              >
                <div className="flex flex-wrap justify-between items-start gap-2 mb-3 border-b border-slate-100 pb-3">
                  <div className="min-w-0 flex-1">
                    <span className="font-mono tabular-nums text-xs font-bold text-slate-700 bg-slate-100 px-2 py-1 rounded inline-block mb-2 break-words whitespace-normal max-w-full leading-relaxed">
                      {record.id}
                    </span>
                    <div className="text-xs text-slate-500 flex items-center gap-1 font-bold tabular-nums">
                      {new Date(record.date).toLocaleDateString('ar-LY')}
                    </div>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
                      record.sourceType === 'tech_invoice'
                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                        : record.sourceType === 'invoice'
                        ? 'bg-indigo-100 text-indigo-700'
                        : record.sourceType === 'shipping'
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-blue-100 text-blue-700'
                    }`}
                  >
                    {record.subject}
                  </span>
                </div>
                <div className="flex-1 mb-4">
                  <div className="text-xs uppercase font-bold text-slate-400 mb-1">العميل / الجهة</div>
                  <div className="font-black text-slate-800">{record.customerName}</div>
                </div>
                <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-3">
                  <button
                    onClick={() => handlePrintRecord(record)}
                    className="text-slate-600 hover:text-blue-600 bg-slate-100 hover:bg-blue-50 px-3 py-2 min-h-[38px] rounded-lg flex items-center gap-1 font-bold text-xs"
                  >
                    <Printer className="w-4 h-4" /> طباعة
                  </button>
                  {hasPermission('invoices', 'edit') && record.sourceType === 'shipping' && (
                    <button
                      onClick={() => openEditShippingOrder(record.original)}
                      className="text-slate-600 hover:text-orange-600 bg-slate-100 hover:bg-orange-50 px-3 py-2 min-h-[38px] rounded-lg flex items-center gap-1 font-bold text-xs"
                    >
                      <FileEdit className="w-4 h-4" /> تعديل
                    </button>
                  )}
                  {hasPermission('invoices', 'edit') &&
                    (record.sourceType === 'invoice' || record.sourceType === 'tech_invoice') && (
                      <button
                        onClick={() => {
                          setEditingInvoice(record.original);
                          setViewState('edit_invoice');
                          window.scrollTo(0, 0);
                        }}
                        className="text-slate-600 hover:text-orange-600 bg-slate-100 hover:bg-orange-50 px-3 py-2 min-h-[38px] rounded-lg flex items-center gap-1 font-bold text-xs"
                      >
                        <FileEdit className="w-4 h-4" /> تعديل
                      </button>
                    )}
                  {hasPermission('invoices', 'delete') && (
                    <button
                      onClick={() => handleDeleteRecord(record)}
                      className="text-red-500 hover:text-red-600 bg-red-50 hover:bg-red-100 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg font-bold text-xs"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {filteredGeneral.length > 0 && (
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-col md:flex-row gap-4 items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setExportModalTarget('general')}
              className="flex items-center gap-2 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 px-4 py-2 rounded-lg font-bold transition-colors"
            >
              <Download className="w-4 h-4" /> تصدير Excel
            </button>
            <span className="text-sm text-slate-500 font-medium">
              عرض {(currentPage - 1) * rowsPerPage + 1} إلى{' '}
              {Math.min(currentPage * rowsPerPage, filteredGeneral.length)} من {filteredGeneral.length} سجل
            </span>
          </div>
          {totalGeneralPages > 1 && (
            <div className="flex gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="px-3 py-1.5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
              >
                السابق
              </button>
              <div className="flex gap-1 items-center px-4 font-mono text-sm text-slate-600 font-bold bg-white border border-slate-200 rounded">
                {currentPage} / {totalGeneralPages}
              </div>
              <button
                onClick={() => setCurrentPage((p) => Math.min(totalGeneralPages, p + 1))}
                disabled={currentPage === totalGeneralPages}
                className="px-3 py-1.5 rounded bg-white border border-slate-300 text-slate-700 hover:bg-slate-100 disabled:opacity-50 disabled:cursor-not-allowed text-sm font-medium transition-colors"
              >
                التالي
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
