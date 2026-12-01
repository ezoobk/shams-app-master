import React from 'react';
import { Edit2, Lock, Trash2 } from 'lucide-react';
import type { HRTransaction } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { getTransactionTypeMeta } from '../utils/transactionsHelpers';

interface TransactionsCardsGridProps {
  transactions: HRTransaction[];
  isMonthLockedFn: (monthStr?: string) => boolean;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (t: HRTransaction) => void;
  onDelete: (t: HRTransaction) => void;
}

/** Mobile-first cards view preserving every HR transaction column, badge, lock rule, and action. */
export const TransactionsCardsGrid: React.FC<TransactionsCardsGridProps> = ({
  transactions,
  isMonthLockedFn,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}) => {
  if (transactions.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400 text-sm shadow-xs">
        لا توجد حركات مالية مسجلة لهذا الشهر أو البحث.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {transactions.map((t, idx) => {
        const tMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
        const isLocked = isMonthLockedFn(tMonth) || t.status === 'settled';
        const typeMeta = getTransactionTypeMeta(t.type);

        return (
          <div
            key={t.id}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between space-y-3"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] font-mono tabular-nums font-bold text-slate-400">#{idx + 1}</span>
                    <h4 className="font-bold text-slate-900 text-sm sm:text-base break-words">
                      {t.employeeName || 'موظف'}
                    </h4>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                    <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${typeMeta.badgeClass}`}>
                      {typeMeta.label}
                    </span>
                    {isLocked ? (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300 inline-flex items-center gap-1">
                        <Lock className="w-3 h-3 text-slate-500" />
                        معتمد ومغلق
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                        قيد الاستحقاق (مسودة)
                      </span>
                    )}
                  </div>
                </div>

                <div className="font-black font-mono tabular-nums text-slate-900 dir-ltr text-base sm:text-lg shrink-0">
                  {formatCurrency(t.amount)} د.ل
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                <div>
                  <div className="text-[10px] text-slate-500">تاريخ الحركة</div>
                  <div className="font-mono tabular-nums font-bold text-slate-700 mt-0.5">{t.date || '-'}</div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">شهر الاستحقاق</div>
                  <div className="font-mono tabular-nums font-bold text-blue-700 mt-0.5">{tMonth || '-'}</div>
                </div>
              </div>

              <div className="text-xs text-slate-700 bg-slate-50/70 rounded-xl p-2.5 border border-slate-100">
                <span className="text-[10px] font-bold text-slate-400 block mb-0.5">السبب / البيان</span>
                <span className="break-words">{t.reason || '-'}</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2">
              {isLocked ? (
                <span
                  className="inline-flex min-h-[36px] items-center gap-1.5 px-3 py-1 text-slate-500 bg-slate-100 rounded-lg text-xs font-bold cursor-not-allowed"
                  title={`مغلق: مسير شهر (${tMonth}) معتمد ومسير رسمياً أو من الأشهر الماضية، لا يمكن التعديل عليه أو الحذف منه`}
                >
                  <Lock className="w-3.5 h-3.5 text-slate-400" />
                  <span>سجل مقفل</span>
                </span>
              ) : (
                <>
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => onEdit(t)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-600 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                      title="تعديل الحركة"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>تعديل</span>
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => onDelete(t)}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 hover:bg-red-50 text-slate-500 hover:text-red-600 border border-slate-200 rounded-lg text-xs font-bold transition-colors cursor-pointer"
                      title="حذف الحركة"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>حذف</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
