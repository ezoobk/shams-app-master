import React from 'react';
import { AlertCircle, DollarSign, X } from 'lucide-react';
import type { HREmployee, HRTransaction, HRTransactionType } from '../../../../types';
import { formatMonthArabic } from '../utils/transactionsHelpers';

interface TransactionFormModalProps {
  editingTrans: HRTransaction | null;
  isNewTrans: boolean;
  isSaving: boolean;
  employees: HREmployee[];
  currentYearMonth: string;
  selectableMonths: string[];
  isMonthLockedFn: (monthStr?: string) => boolean;
  getMonthLockReasonFn: (monthStr?: string) => string;
  onChange: (next: HRTransaction) => void;
  onClose: () => void;
  onSave: () => void;
}

/** Add/Edit Transaction modal wrapped cleanly in max-h-[90dvh] with open-month validation. */
export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  editingTrans,
  isNewTrans,
  isSaving,
  employees,
  currentYearMonth,
  selectableMonths,
  isMonthLockedFn,
  getMonthLockReasonFn,
  onChange,
  onClose,
  onSave,
}) => {
  if (!editingTrans) return null;

  const targetMonth = editingTrans.month || currentYearMonth;
  const targetLocked = isMonthLockedFn(targetMonth);

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-2.5 sm:p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90dvh] flex flex-col overflow-hidden animate-in zoom-in-95">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <h3 className="font-bold text-base flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-emerald-400 shrink-0" />
            <span>{isNewTrans ? 'تسجيل حركة مالية جديدة' : 'تعديل الحركة المالية'}</span>
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">الموظف *</label>
            <select
              value={editingTrans.employeeId}
              onChange={e => onChange({ ...editingTrans, employeeId: e.target.value })}
              className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium outline-none focus:bg-white focus:border-blue-500"
            >
              {employees.map(e => (
                <option key={e.id} value={e.id}>
                  {e.name} {e.badgeNumber ? `(#${e.badgeNumber})` : ''} - {e.jobTitle || 'موظف'}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">نوع الحركة *</label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'advance', label: 'سلفة مالية' },
                { id: 'deduction', label: 'خصم جزائي' },
                { id: 'bonus', label: 'مكافأة تشجيعية' },
                { id: 'allowance', label: 'بدل إضافي' },
              ].map(item => (
                <label
                  key={item.id}
                  className={`min-h-[38px] flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer transition-all ${
                    editingTrans.type === item.id
                      ? 'bg-blue-50 border-blue-500 font-bold'
                      : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <input
                    type="radio"
                    name="transType"
                    checked={editingTrans.type === item.id}
                    onChange={() => onChange({ ...editingTrans, type: item.id as HRTransactionType })}
                  />
                  <span className="text-xs text-slate-800">{item.label}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">المبلغ (دينار ليبي) *</label>
            <input
              type="number"
              min="0.5"
              step="0.5"
              value={editingTrans.amount || ''}
              onChange={e => onChange({ ...editingTrans, amount: Number(e.target.value) })}
              placeholder="0.00"
              className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-lg font-black font-mono tabular-nums text-slate-900 outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ صرف / قيد السلفة</label>
              <input
                type="date"
                value={editingTrans.date}
                onChange={e => onChange({ ...editingTrans, date: e.target.value })}
                className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono tabular-nums outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">شهر الاستحقاق في الراتب *</label>
              <select
                value={targetMonth}
                onChange={e => onChange({ ...editingTrans, month: e.target.value })}
                className={`w-full min-h-[38px] p-2.5 bg-slate-50 border rounded-xl text-xs font-bold font-mono outline-none ${
                  targetLocked
                    ? 'border-red-400 bg-red-50/50 text-red-800'
                    : 'border-slate-200 text-slate-800'
                }`}
              >
                {selectableMonths.map(m => {
                  const locked = isMonthLockedFn(m);
                  return (
                    <option key={m} value={m} disabled={locked}>
                      {m === currentYearMonth
                        ? `★ ${formatMonthArabic(m)} (${m}) - الحالي`
                        : `${formatMonthArabic(m)} (${m})`}
                      {locked ? ' 🔒 (مغلق)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {targetLocked && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-xl flex items-center gap-2 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>
                تنبيه: شهر الاستحقاق ({targetMonth}) مغلق ({getMonthLockReasonFn(targetMonth)}). لا يمكن ترحيل حركات عليه.
              </span>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">السبب / الملاحظات</label>
            <input
              type="text"
              placeholder="مثال: سلفة نقدية على الحساب، مكافأة إنجاز مشروع..."
              value={editingTrans.reason || ''}
              onChange={e => onChange({ ...editingTrans, reason: e.target.value })}
              className="w-full min-h-[38px] p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none"
            />
          </div>

          <div className="pt-3 flex gap-2 justify-end">
            <button
              type="button"
              onClick={onClose}
              disabled={isSaving}
              className="min-h-[38px] px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs rounded-xl cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={isSaving || targetLocked}
              className="min-h-[38px] px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <span>{isSaving ? 'جاري الحفظ...' : isNewTrans ? 'حفظ الحركة' : 'تحديث الحركة'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
