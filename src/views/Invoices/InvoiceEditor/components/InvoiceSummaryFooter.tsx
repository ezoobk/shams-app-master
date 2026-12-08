import React from 'react';
import { AlertCircle, ArrowLeftRight, Copy, Loader2, Save } from 'lucide-react';
import type { Invoice } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';

export interface InvoiceSummaryFooterProps {
  inv: Invoice;
  saveError: string | null;
  serverTafqeet: string;
  isCalculatingTotals: boolean;
  isSaving: boolean;
  onChangeDiscount: (discount: number) => void;
  onSave: (asNewBranch: boolean) => void;
  /** Shown for a saved proforma that still has open lines. */
  onConvertToFinal?: () => void;
}

export const InvoiceSummaryFooter: React.FC<InvoiceSummaryFooterProps> = ({
  inv,
  saveError,
  serverTafqeet,
  isCalculatingTotals,
  isSaving,
  onChangeDiscount,
  onSave,
  onConvertToFinal,
}) => {
  return (
    <>
      {saveError && (
        <div className="mb-4 bg-red-50 border border-red-300 rounded-xl p-3 flex items-center gap-3 text-red-700 text-xs sm:text-sm animate-in fade-in">
          <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-600" />
          <div className="flex-1 font-bold">{saveError}</div>
          <button
            type="button"
            onClick={() => onSave(false)}
            className="px-3 py-1 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-700 transition-colors shadow-xs"
          >
            إعادة المحاولة
          </button>
        </div>
      )}

      <div className="bg-slate-800 p-4 sm:p-6 rounded-xl text-white shadow-md flex flex-col xl:flex-row justify-between items-stretch xl:items-center gap-4 sm:gap-6">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6 border-b xl:border-b-0 border-slate-700 pb-3 xl:pb-0 items-center">
          <div>
            <div className="text-slate-400 text-xs sm:text-sm mb-0.5">المجموع الكلي</div>
            <div className="text-lg sm:text-xl font-bold text-slate-300 dir-ltr tabular-nums">
              {formatCurrency(inv.total)}
            </div>
          </div>

          <div className="bg-slate-900/80 px-3 py-2 rounded-lg border border-slate-700">
            <label className="block text-slate-300 text-xs sm:text-sm mb-1 font-bold">
              قيمة التخفيض (د.ل)
            </label>
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                step="any"
                className="w-full sm:w-32 p-1.5 bg-slate-950 border border-slate-600 focus:border-red-400 focus:ring-1 focus:ring-red-400 rounded-md outline-none font-bold text-red-400 text-sm sm:text-base dir-ltr text-center transition-colors tabular-nums"
                value={inv.discount || ''}
                onChange={(e) => onChangeDiscount(Number(e.target.value) || 0)}
                placeholder="0"
              />
              <span className="text-xs text-slate-400 font-bold shrink-0">د.ل</span>
            </div>
          </div>

          <div>
            <div className="text-slate-400 text-xs sm:text-sm mb-0.5 flex items-center gap-1.5">
              <span>الصافي بعد التخفيض</span>
              {isCalculatingTotals && <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />}
            </div>
            <div className="text-xl sm:text-2xl font-bold text-green-400 dir-ltr tabular-nums">
              {formatCurrency(inv.netTotal)}
            </div>
            <div className="text-xs text-slate-300 mt-1 max-w-sm truncate" title={serverTafqeet}>
              {serverTafqeet || (isCalculatingTotals ? 'جاري الاحتساب عبر الخادم...' : '')}
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5 sm:gap-3">
          {inv.isDraft ? (
            <button
              disabled={isSaving}
              onClick={() => onSave(false)}
              className="bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:opacity-75 text-white px-6 sm:px-8 py-3 sm:py-2.5 rounded-lg font-bold shadow-lg flex items-center justify-center gap-2 text-sm sm:text-base transition-colors"
            >
              {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
              {isSaving ? 'جاري التحقق والحفظ بالخادم...' : 'حفظ الفاتورة'}
            </button>
          ) : (
            <>
              <button
                disabled={isSaving}
                onClick={() => onSave(false)}
                className="bg-blue-600 hover:bg-blue-500 disabled:bg-blue-800 disabled:opacity-75 text-white px-6 py-3 sm:py-2.5 rounded-lg font-bold shadow-lg flex items-center justify-center gap-2 text-sm sm:text-base transition-colors"
              >
                {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                {isSaving ? 'جاري الحفظ بالخادم...' : 'حفظ'}
              </button>
              <button
                disabled={isSaving}
                onClick={() => onSave(true)}
                title="يحفظ نسخة جديدة برقم جديد وتاريخ اليوم (عدا المنتجات ذات الرقم التسلسلي)، وتبقى الفاتورة الأصلية كما هي"
                className="bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-800 disabled:opacity-75 text-white px-6 py-3 sm:py-2.5 rounded-lg font-bold shadow-lg flex items-center justify-center gap-2 text-sm sm:text-base transition-colors"
              >
                {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Copy className="w-5 h-5" />}
                حفظ كجديد
              </button>
              {onConvertToFinal && (
                <button
                  disabled={isSaving}
                  onClick={onConvertToFinal}
                  title="إصدار فاتورة نهائية من هذه المبدئية (كاملة أو جزء منها)"
                  className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-75 text-white px-6 py-3 sm:py-2.5 rounded-lg font-bold shadow-lg flex items-center justify-center gap-2 text-sm sm:text-base transition-colors"
                >
                  <ArrowLeftRight className="w-5 h-5" />
                  تحويل إلى نهائية
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};
