import React from 'react';
import {
  Building2,
  User,
  Paperclip,
  Clock,
  Check,
  Eye,
  Printer,
  Edit,
  Trash2,
  Wallet,
} from 'lucide-react';
import { formatCurrency, parseDateSafely } from '../../../utils/formatters';
import { remainingAmount } from '../../../config/payments';
import { PaymentStatusBadge } from '../../../components/payments';
import type { PurchaseInvoice } from '../../../types';

export interface PurchasesTableViewProps {
  invoices: PurchaseInvoice[];
  currentPage: number;
  rowsPerPage: number;
  onViewDetails: (inv: PurchaseInvoice) => void;
  onPrint: (inv: PurchaseInvoice) => void;
  onEdit: (inv: PurchaseInvoice) => void;
  onDelete: (id: string) => void;
  onViewAttachments: (inv: PurchaseInvoice) => void;
  hasPrintPermission: boolean;
  hasEditPermission: boolean;
  hasDeletePermission: boolean;
  /** Opens the supplier-payments modal; omitted when the user lacks `payments:view`. */
  onPayments?: (inv: PurchaseInvoice) => void;
}

export const PurchasesTableView: React.FC<PurchasesTableViewProps> = ({
  invoices,
  currentPage,
  rowsPerPage,
  onViewDetails,
  onPrint,
  onEdit,
  onDelete,
  onViewAttachments,
  hasPrintPermission,
  hasEditPermission,
  hasDeletePermission,
  onPayments,
}) => {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden mb-6">
      <div className="overflow-x-auto w-full">
        <table className="w-full text-start text-sm">
          <thead className="bg-slate-50 text-slate-700 border-b border-slate-200 text-xs font-bold uppercase tracking-wider">
            <tr>
              <th className="py-3 px-3 w-12 text-center text-slate-400">#</th>
              <th className="py-3 px-3 w-36 whitespace-nowrap">التاريخ / الإشاري</th>
              <th className="py-3 px-4 min-w-[180px]">المورد</th>
              <th className="py-3 px-3 w-32 text-center whitespace-nowrap">فاتورة المورد</th>
              <th className="py-3 px-3 w-28 text-center whitespace-nowrap">الحالة</th>
              <th className="py-3 px-4 min-w-[180px] max-w-sm">الأصناف والبنود</th>
              <th className="py-3 px-4 w-36 text-center whitespace-nowrap">المبلغ</th>
              <th className="py-3 px-3 w-32 text-center whitespace-nowrap">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {invoices.map((inv, idx) => {
              const isDraft = inv.status === 'draft' || !inv.items || inv.items.length === 0;
              const refCode = inv.id ? (inv.id.includes(' - ') ? inv.id.split(' - ')[0] : inv.id) : '-';
              return (
                <tr key={inv.id} className="hover:bg-indigo-50/20 transition-colors">
                  <td className="py-3.5 px-3 text-center text-slate-400 font-mono text-xs">
                    {(currentPage - 1) * rowsPerPage + idx + 1}
                  </td>

                  <td className="py-3.5 px-3 whitespace-nowrap">
                    <div className="font-bold text-slate-800 text-xs">
                      {parseDateSafely(inv.date || inv.id).toLocaleDateString('ar-LY')}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono mt-0.5" title={inv.id}>
                      {refCode}
                    </div>
                  </td>

                  <td className="py-3.5 px-4">
                    <div className="font-bold text-slate-800 text-sm flex items-center gap-1.5 break-words whitespace-normal leading-snug">
                      <Building2 className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                      <span>{inv.supplierName}</span>
                    </div>
                    {inv.createdBy && (
                      <div className="text-[11px] text-slate-400 flex items-center gap-1 mt-1 font-medium">
                        <User className="w-3 h-3 text-slate-400 shrink-0" />
                        <span>بواسطة: {inv.createdBy}</span>
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-3 text-center whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {inv.invoiceNumber ? (
                        <span className="font-mono bg-slate-100 text-slate-700 px-2 py-0.5 rounded text-xs font-bold border border-slate-200">
                          {inv.invoiceNumber}
                        </span>
                      ) : (
                        <span className="text-slate-300 text-xs font-mono">-</span>
                      )}
                      {inv.attachments && inv.attachments.length > 0 && (
                        <button
                          onClick={() => onViewAttachments(inv)}
                          className="inline-flex items-center gap-0.5 text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-1.5 py-0.5 rounded text-[11px] font-bold border border-indigo-100 transition-colors"
                          title={`عرض المرفقات (${inv.attachments.length})`}
                        >
                          <Paperclip className="w-3 h-3" />
                          <span>{inv.attachments.length}</span>
                        </button>
                      )}
                    </div>
                  </td>

                  <td className="py-3.5 px-3 text-center whitespace-nowrap">
                    {isDraft ? (
                      <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 text-[11px] font-bold px-2.5 py-1 rounded-full border border-amber-200">
                        <Clock className="w-3 h-3" /> مسودة
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 text-[11px] font-bold px-2.5 py-1 rounded-full border border-emerald-200">
                        <Check className="w-3 h-3" /> مكتملة
                      </span>
                    )}
                    {!isDraft && (
                      <div className="mt-1">
                        <PaymentStatusBadge netTotal={inv.netTotal} paidAmount={inv.paidAmount} />
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-4">
                    {inv.items && inv.items.length > 0 ? (
                      <div className="text-xs text-slate-700 leading-relaxed">
                        <span className="font-bold text-indigo-600 bg-indigo-50 px-1.5 py-0.5 rounded text-[10px] me-1.5 whitespace-nowrap">
                          {inv.items.length} {inv.items.length === 1 ? 'صنف' : 'أصناف'}
                        </span>
                        <span
                          className="text-slate-600 font-medium line-clamp-1"
                          title={inv.items.map((it) => it.itemName).join('، ')}
                        >
                          {inv.items.map((it) => it.itemName).join('، ')}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-amber-600 font-medium">مسودة بدون بنود</span>
                    )}
                  </td>

                  <td className="py-3.5 px-4 text-center whitespace-nowrap">
                    <div className="font-bold text-indigo-700 font-mono text-sm dir-ltr">
                      {formatCurrency(inv.netTotal || inv.total || 0)}
                    </div>
                    {inv.total && inv.netTotal && inv.total !== inv.netTotal && (
                      <div
                        className="text-[10px] text-slate-400 line-through font-mono dir-ltr"
                        title="الإجمالي قبل الخصم"
                      >
                        {formatCurrency(inv.total)}
                      </div>
                    )}
                    {!isDraft && remainingAmount(inv.netTotal, inv.paidAmount) > 0 && (inv.paidAmount ?? 0) > 0 && (
                      <div className="text-[11px] font-bold text-red-600 font-mono dir-ltr" title="المتبقي">
                        متبقٍ {formatCurrency(remainingAmount(inv.netTotal, inv.paidAmount))}
                      </div>
                    )}
                  </td>

                  <td className="py-3.5 px-3 text-center whitespace-nowrap">
                    <div className="flex justify-center gap-1 items-center">
                      <button
                        onClick={() => onViewDetails(inv)}
                        className="text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 p-1.5 rounded-lg transition-colors"
                        title="عرض التفاصيل"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      {onPayments && !isDraft && (
                        <button
                          onClick={() => onPayments(inv)}
                          className="text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 p-1.5 rounded-lg transition-colors"
                          title="سداد المورد"
                        >
                          <Wallet className="w-4 h-4" />
                        </button>
                      )}
                      {hasPrintPermission && (
                        <button
                          onClick={() => onPrint(inv)}
                          className="text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 p-1.5 rounded-lg transition-colors"
                          title="طباعة"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                      )}
                      {hasEditPermission && (
                        <button
                          onClick={() => onEdit(inv)}
                          className="text-blue-600 hover:text-blue-800 hover:bg-blue-50 p-1.5 rounded-lg transition-colors"
                          title="تعديل الفاتورة"
                        >
                          <Edit className="w-4 h-4" />
                        </button>
                      )}
                      {hasDeletePermission && (
                        <button
                          onClick={() => onDelete(inv.id)}
                          className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded-lg transition-colors"
                          title="حذف الفاتورة"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
