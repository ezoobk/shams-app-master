import React from 'react';
import {
  Building2,
  Clock,
  CheckCircle2,
  Calendar,
  User,
  AlertCircle,
  Paperclip,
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

export interface PurchasesCardsViewProps {
  invoices: PurchaseInvoice[];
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

export const PurchasesCardsView: React.FC<PurchasesCardsViewProps> = ({
  invoices,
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
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
      {invoices.map((inv) => {
        const isDraft = inv.status === 'draft' || !inv.items || inv.items.length === 0;
        return (
          <div
            key={inv.id}
            className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-all flex flex-col justify-between overflow-hidden"
          >
            {/* Card Top */}
            <div className="p-4 sm:p-5">
              <div className="flex flex-wrap justify-between items-start gap-2 mb-3">
                <div className="min-w-0 flex-1">
                  <h3 className="font-black text-slate-800 text-base sm:text-lg flex items-center gap-1.5 leading-snug break-words">
                    <Building2 className="w-4 h-4 text-indigo-600 flex-shrink-0" />
                    <span className="min-w-0 break-words">{inv.supplierName}</span>
                  </h3>
                  <div className="text-xs text-slate-400 font-mono tabular-nums mt-0.5 break-all">{inv.id}</div>
                </div>

                {isDraft ? (
                  <span className="inline-flex items-center gap-1 bg-amber-50 text-amber-700 border border-amber-200 text-[11px] font-black px-2.5 py-1 rounded-full whitespace-nowrap">
                    <Clock className="w-3 h-3" />
                    مسودة تحتاج إكمال
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-black px-2.5 py-1 rounded-full whitespace-nowrap">
                    <CheckCircle2 className="w-3 h-3" />
                    مكتملة
                  </span>
                )}
              </div>

              {/* Metadata */}
              <div className="grid grid-cols-2 gap-2 text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100 mb-3">
                <div className="flex items-center gap-1 text-slate-700">
                  <Calendar className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                  <span>{parseDateSafely(inv.date || inv.id).toLocaleDateString('ar-LY')}</span>
                </div>

                <div className="flex items-center gap-1 text-slate-700 truncate" title={inv.createdBy || 'غير محدد'}>
                  <User className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                  <span className="font-bold truncate">{inv.createdBy || 'مدير النظام'}</span>
                </div>

                {inv.invoiceNumber && (
                  <div className="col-span-2 flex items-center gap-1 text-slate-700 pt-1 border-t border-slate-200/60">
                    <span className="text-slate-400 font-bold">فاتورة المورد:</span>
                    <span className="font-mono font-bold text-indigo-700">{inv.invoiceNumber}</span>
                  </div>
                )}
              </div>

              {/* Items Summary */}
              <div className="mb-3 text-xs">
                {inv.items && inv.items.length > 0 ? (
                  <div>
                    <span className="font-bold text-slate-700">الأصناف ({inv.items.length}): </span>
                    <span className="text-slate-500 line-clamp-2">
                      {inv.items.map((it) => `${it.itemName} (${it.qty} ${it.unit})`).join('، ')}
                    </span>
                  </div>
                ) : (
                  <div className="text-amber-700 bg-amber-50/70 p-2 rounded-lg border border-amber-200/50 flex items-center gap-1.5 text-xs font-bold">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    لم يتم إدراج بنود بعد (تم حفظ المرفق كمسودة)
                  </div>
                )}
              </div>

              {inv.notes && (
                <div
                  className="text-xs text-slate-500 bg-yellow-50/60 p-2 rounded-lg border border-yellow-200/50 mb-3 truncate"
                  title={inv.notes}
                >
                  <span className="font-bold text-yellow-800">ملاحظة: </span>
                  {inv.notes}
                </div>
              )}

              {/* Financials & Attachments Bar */}
              <div className="flex justify-between items-end pt-2 border-t border-slate-100">
                <div>
                  <div className="text-[11px] font-bold text-slate-400">الصافي الإجمالي</div>
                  <div className="text-lg font-black text-indigo-700 font-mono dir-ltr">
                    {formatCurrency(inv.netTotal)}
                  </div>
                  {!isDraft && (
                    <div className="flex items-center gap-1.5 mt-1">
                      <PaymentStatusBadge netTotal={inv.netTotal} paidAmount={inv.paidAmount} />
                      {remainingAmount(inv.netTotal, inv.paidAmount) > 0 && (inv.paidAmount ?? 0) > 0 && (
                        <span className="text-[11px] font-bold text-red-600 font-mono dir-ltr">
                          {formatCurrency(remainingAmount(inv.netTotal, inv.paidAmount))}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                {inv.attachments && inv.attachments.length > 0 ? (
                  <button
                    onClick={() => onViewAttachments(inv)}
                    className="inline-flex items-center gap-1 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors"
                    title="عرض المرفقات"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>{inv.attachments.length} مرفقات</span>
                  </button>
                ) : (
                  <span className="text-xs text-slate-300">بدون مرفقات</span>
                )}
              </div>
            </div>

            {/* Card Actions Footer */}
            <div className="bg-slate-50 p-2.5 sm:px-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-1.5">
              <button
                onClick={() => onViewDetails(inv)}
                className="flex-1 min-w-[100px] min-h-[38px] py-1.5 px-2.5 bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 rounded-lg text-xs font-bold border border-slate-200 transition-colors flex items-center justify-center gap-1"
                title="عرض التفاصيل"
              >
                <Eye className="w-3.5 h-3.5" />
                تفاصيل
              </button>

              {onPayments && !isDraft && (
                <button
                  onClick={() => onPayments(inv)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center bg-white hover:bg-emerald-50 text-emerald-600 rounded-lg border border-slate-200 transition-colors"
                  title="سداد المورد"
                >
                  <Wallet className="w-4 h-4" />
                </button>
              )}

              {hasPrintPermission && (
                <button
                  onClick={() => onPrint(inv)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center bg-white hover:bg-indigo-50 text-slate-700 hover:text-indigo-700 rounded-lg border border-slate-200 transition-colors"
                  title="طباعة"
                >
                  <Printer className="w-4 h-4" />
                </button>
              )}

              {hasEditPermission && (
                <button
                  onClick={() => onEdit(inv)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center bg-white hover:bg-blue-50 text-blue-600 rounded-lg border border-slate-200 transition-colors"
                  title="تعديل الفاتورة"
                >
                  <Edit className="w-4 h-4" />
                </button>
              )}

              {hasDeletePermission && (
                <button
                  onClick={() => onDelete(inv.id)}
                  className="min-h-[38px] min-w-[38px] flex items-center justify-center bg-white hover:bg-red-50 text-red-500 rounded-lg border border-slate-200 transition-colors"
                  title="حذف الفاتورة"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
