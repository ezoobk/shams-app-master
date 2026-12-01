import React from 'react';
import { Edit2, Lock, Trash2 } from 'lucide-react';
import type { HRTransaction } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { getTransactionTypeMeta } from '../utils/transactionsHelpers';

interface TransactionsTableProps {
  transactions: HRTransaction[];
  isMonthLockedFn: (monthStr?: string) => boolean;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (t: HRTransaction) => void;
  onDelete: (t: HRTransaction) => void;
}

/** Desktop 9-column HR transactions table with closed-month locking indicators and edit/delete actions. */
export const TransactionsTable: React.FC<TransactionsTableProps> = ({
  transactions,
  isMonthLockedFn,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}) => (
  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
    <div className="overflow-x-auto w-full">
      <table className="w-full text-start text-sm">
        <thead className="bg-slate-50/80 text-slate-600 border-b border-slate-200 text-xs font-bold uppercase tracking-wider">
          <tr>
            <th className="p-3.5 w-12 text-center">#</th>
            <th className="p-3.5">الموظف</th>
            <th className="p-3.5 text-center">النوع</th>
            <th className="p-3.5 text-center">المبلغ</th>
            <th className="p-3.5 text-center">تاريخ الحركة</th>
            <th className="p-3.5 text-center">شهر الاستحقاق في الراتب</th>
            <th className="p-3.5">السبب / البيان</th>
            <th className="p-3.5 text-center">حالة المسير</th>
            <th className="p-3.5 w-24 text-center">الإجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {transactions.map((t, idx) => {
            const tMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
            const isLocked = isMonthLockedFn(tMonth) || t.status === 'settled';
            const typeMeta = getTransactionTypeMeta(t.type);

            return (
              <tr key={t.id} className="hover:bg-slate-50/80 transition-colors">
                <td className="p-3 text-center text-slate-400 font-mono tabular-nums text-xs">{idx + 1}</td>
                <td className="p-3 font-bold text-slate-900">{t.employeeName || 'موظف'}</td>
                <td className="p-3 text-center">
                  <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${typeMeta.badgeClass}`}>
                    {typeMeta.label}
                  </span>
                </td>
                <td className="p-3 text-center font-black font-mono tabular-nums text-slate-900 dir-ltr text-base">
                  {formatCurrency(t.amount)} د.ل
                </td>
                <td className="p-3 text-center text-xs font-mono tabular-nums text-slate-600">{t.date}</td>
                <td className="p-3 text-center text-xs font-mono tabular-nums font-bold text-blue-700 bg-blue-50/40">
                  {tMonth || '-'}
                </td>
                <td className="p-3 text-xs text-slate-700">{t.reason || '-'}</td>
                <td className="p-3 text-center">
                  {isLocked ? (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300 inline-flex items-center gap-1">
                      <Lock className="w-3 h-3 text-slate-500" />
                      معتمد ومغلق
                    </span>
                  ) : (
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                      قيد الاستحقاق (مسودة)
                    </span>
                  )}
                </td>
                <td className="p-3 text-center">
                  <div className="flex items-center justify-center gap-1">
                    {isLocked ? (
                      <span
                        className="p-1.5 text-slate-400 bg-slate-100 rounded-lg cursor-not-allowed"
                        title={`مغلق: مسير شهر (${tMonth}) معتمد ومسير رسمياً أو من الأشهر الماضية، لا يمكن التعديل عليه أو الحذف منه`}
                      >
                        <Lock className="w-4 h-4 text-slate-400" />
                      </span>
                    ) : (
                      <>
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => onEdit(t)}
                            className="p-1.5 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded-lg transition-colors cursor-pointer"
                            title="تعديل الحركة"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => onDelete(t)}
                            className="p-1.5 hover:bg-red-50 text-slate-500 hover:text-red-600 rounded-lg transition-colors cursor-pointer"
                            title="حذف الحركة"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}

          {transactions.length === 0 && (
            <tr>
              <td colSpan={9} className="p-8 text-center text-slate-400">
                لا توجد حركات مالية مسجلة لهذا الشهر أو البحث.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </div>
);
