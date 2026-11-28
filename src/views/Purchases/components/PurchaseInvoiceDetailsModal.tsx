import React, { useEffect } from 'react';
import { ShoppingBag, Printer, X, User, Clock, CheckCircle2, Paperclip, FileText } from 'lucide-react';
import { isImageAttachment, resolveAttachmentSource } from '../../../api/storageApi';
import { formatCurrency, parseDateSafely } from '../../../utils/formatters';
import type { PurchaseInvoice } from '../../../types';

export interface PurchaseInvoiceDetailsModalProps {
  invoice: PurchaseInvoice | null;
  onClose: () => void;
  onPrint: (inv: PurchaseInvoice) => void;
  onOpenAttachment: (inv: PurchaseInvoice, idx: number) => void;
  hasPrintPermission: boolean;
}

export const PurchaseInvoiceDetailsModal: React.FC<PurchaseInvoiceDetailsModalProps> = ({
  invoice,
  onClose,
  onPrint,
  onOpenAttachment,
  hasPrintPermission,
}) => {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (invoice && e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [invoice, onClose]);

  if (!invoice) return null;

  const isDraft = invoice.status === 'draft' || (!invoice.items || invoice.items.length === 0);

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 overflow-y-auto animate-in fade-in duration-150">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[95vh] overflow-hidden flex flex-col my-auto border border-slate-200">
        <div className="p-4 sm:p-5 border-b border-slate-200 flex justify-between items-center bg-slate-50 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-6 h-6 text-indigo-600 flex-shrink-0" />
            <div>
              <h2 className="font-black text-slate-800 text-base sm:text-lg">تفاصيل فاتورة المشتريات</h2>
              <div className="text-xs text-slate-500 font-mono">{invoice.id}</div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {hasPrintPermission && (
              <button
                onClick={() => onPrint(invoice)}
                className="p-2 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 rounded-lg transition-colors flex items-center gap-1.5 text-xs font-bold"
              >
                <Printer className="w-4 h-4" />
                <span className="hidden sm:inline">طباعة</span>
              </button>
            )}
            <button
              onClick={onClose}
              className="p-1.5 hover:bg-slate-200 rounded-lg text-slate-500 hover:text-slate-800 transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-6 space-y-6 text-start overflow-y-auto">
          {/* Meta Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200 text-sm">
            <div>
              <div className="text-xs text-slate-400 font-bold mb-1">المورد</div>
              <div className="font-bold text-slate-800">{invoice.supplierName}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400 font-bold mb-1">التاريخ</div>
              <div className="font-bold text-slate-800">
                {parseDateSafely(invoice.date).toLocaleDateString('ar-LY')}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-400 font-bold mb-1">فاتورة المورد</div>
              <div className="font-bold font-mono text-slate-800">{invoice.invoiceNumber || '-'}</div>
            </div>
            <div>
              <div className="text-xs text-slate-400 font-bold mb-1">أنشئت بواسطة</div>
              <div className="font-bold text-indigo-700 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-indigo-500" />
                {invoice.createdBy || 'مدير النظام'}
              </div>
            </div>
          </div>

          {/* Status Banner */}
          {isDraft ? (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-center gap-2 text-xs font-bold text-amber-800">
              <Clock className="w-4 h-4 text-amber-600 flex-shrink-0" />
              هذه الفاتورة مسودة تحتاج إكمال بنودها التفصيلية.
            </div>
          ) : (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex items-center gap-2 text-xs font-bold text-emerald-800">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              فاتورة مكتملة تم إدراج بنودها ومراجعتها.
            </div>
          )}

          {/* Items Table */}
          <div>
            <h4 className="font-bold text-sm text-slate-800 mb-2">قائمة الأصناف والبنود</h4>
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <table className="w-full text-start text-sm">
                <thead className="bg-slate-100 text-slate-700 text-xs">
                  <tr>
                    <th className="p-3 text-center w-10">#</th>
                    <th className="p-3">الصنف / المادة</th>
                    <th className="p-3 text-center">الكمية</th>
                    <th className="p-3 text-center">سعر الوحدة</th>
                    <th className="p-3 text-center">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoice.items && invoice.items.length > 0 ? (
                    invoice.items.map((it, idx) => (
                      <tr key={idx}>
                        <td className="p-3 text-center text-slate-400 font-mono text-xs">{idx + 1}</td>
                        <td className="p-3 font-bold text-slate-800">{it.itemName}</td>
                        <td className="p-3 text-center font-semibold text-slate-700">
                          {it.qty} {it.unit}
                        </td>
                        <td className="p-3 text-center font-mono dir-ltr">{formatCurrency(it.unitPrice)}</td>
                        <td className="p-3 text-center font-mono font-bold text-slate-800 dir-ltr">
                          {formatCurrency(it.totalPrice)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={5} className="p-4 text-center text-slate-400 text-xs">
                        لا توجد بنود مضافة (تم إرفاق صورة الفاتورة فقط)
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Totals */}
          <div className="flex justify-end">
            <div className="w-full sm:w-72 bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-sm">
              <div className="flex justify-between items-center">
                <span className="text-slate-500 font-bold">المجموع:</span>
                <span className="font-bold font-mono dir-ltr">{formatCurrency(invoice.total)}</span>
              </div>
              {invoice.discount > 0 && (
                <div className="flex justify-between items-center text-amber-600">
                  <span className="font-bold">الخصم:</span>
                  <span className="font-bold font-mono dir-ltr">-{formatCurrency(invoice.discount)}</span>
                </div>
              )}
              <div className="pt-2 border-t border-slate-300 flex justify-between items-center text-base">
                <span className="font-black text-slate-800">الصافي الإجمالي:</span>
                <span className="font-black text-indigo-700 font-mono dir-ltr">
                  {formatCurrency(invoice.netTotal)}
                </span>
              </div>
            </div>
          </div>

          {/* Notes */}
          {invoice.notes && (
            <div className="bg-amber-50/60 p-4 rounded-xl border border-amber-200 text-sm">
              <div className="font-bold text-amber-900 mb-1 text-xs">ملاحظات:</div>
              <div className="text-amber-800 whitespace-pre-wrap">{invoice.notes}</div>
            </div>
          )}

          {/* Attachments */}
          {invoice.attachments && invoice.attachments.length > 0 && (
            <div>
              <h4 className="font-bold text-sm text-slate-800 mb-3 flex items-center gap-1.5">
                <Paperclip className="w-4 h-4 text-indigo-600" />
                المرفقات ({invoice.attachments.length})
              </h4>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {invoice.attachments.map((att, attIdx) => {
                  const resolvedSrc = resolveAttachmentSource(att);
                  return (
                    <div
                      key={attIdx}
                      onClick={() => onOpenAttachment(invoice, attIdx)}
                      className="cursor-pointer border border-slate-200 rounded-xl overflow-hidden shadow-sm hover:ring-2 hover:ring-indigo-400 aspect-square flex flex-col items-center justify-center p-1 bg-white transition-all"
                    >
                      {isImageAttachment(att) && resolvedSrc ? (
                        <img
                          src={resolvedSrc}
                          crossOrigin="anonymous"
                          alt={att.name}
                          className="w-full h-full object-cover rounded-lg"
                        />
                      ) : (
                        <div className="flex flex-col items-center justify-center text-slate-500">
                          <FileText className="w-8 h-8 text-indigo-500 mb-1" />
                          <span className="text-[10px] truncate max-w-[90px]">{att.name}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 flex-shrink-0">
          <button
            onClick={onClose}
            className="px-6 py-2 rounded-xl font-bold text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 transition-colors text-sm"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
