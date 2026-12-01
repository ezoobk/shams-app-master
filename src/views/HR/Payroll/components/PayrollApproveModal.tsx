import React from 'react';
import { ShieldCheck, X, Check } from 'lucide-react';
import { formatCurrency } from '../../../../utils/formatters';
import { formatMonthArabic } from '../utils/payrollCalculations';
import type { PayrollTotals } from '../types';

export interface PayrollApproveModalProps {
  selectedMonth: string;
  startDate: string;
  endDate: string;
  livePayrollItemsCount: number;
  totals: PayrollTotals;
  approvalNotes: string;
  payoutDate: string;
  paymentMethod: string;
  currentUserDisplayName?: string;
  onApprovalNotesChange: (notes: string) => void;
  onPayoutDateChange: (date: string) => void;
  onPaymentMethodChange: (method: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

export const PayrollApproveModal: React.FC<PayrollApproveModalProps> = ({
  selectedMonth,
  startDate,
  endDate,
  livePayrollItemsCount,
  totals,
  approvalNotes,
  payoutDate,
  paymentMethod,
  currentUserDisplayName,
  onApprovalNotesChange,
  onPayoutDateChange,
  onPaymentMethodChange,
  onClose,
  onConfirm,
}) => {
  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-2.5 sm:p-4 backdrop-blur-xs">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden animate-in zoom-in-95">
        <div className="p-4 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <h3 className="font-bold text-base flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-emerald-400" />
            اعتماد مسير الرواتب - {formatMonthArabic(selectedMonth)}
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
          {/* Period Confirmation */}
          <div className="p-3 bg-blue-50 border border-blue-200 rounded-xl space-y-1">
            <div className="text-xs font-bold text-blue-900 flex items-center justify-between">
              <span>الفترة المعتمدة لاحتساب المسير:</span>
              <span className="font-mono text-blue-700 font-bold">
                {startDate} إلى {endDate}
              </span>
            </div>
            <div className="text-[11px] text-blue-600">
              سيتم حفظ واعتماد مسير رواتب لعدد ({livePayrollItemsCount}) موظف مسجل.
            </div>
          </div>

          {/* Financial Breakdown Summary */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2 text-xs">
            <div className="flex justify-between items-center">
              <span className="text-slate-600">إجمالي الرواتب الأساسية / المقررة:</span>
              <span className="font-bold font-mono dir-ltr">{formatCurrency(totals.totalBase)} د.ل</span>
            </div>
            <div className="flex justify-between items-center text-purple-700">
              <span>إجمالي مستحقات ساعات الإضافي (+):</span>
              <span className="font-bold font-mono dir-ltr">+{formatCurrency(totals.totalOvertime)} د.ل</span>
            </div>
            <div className="flex justify-between items-center text-emerald-700">
              <span>إجمالي المكافآت والبدلات المضافة (+):</span>
              <span className="font-bold font-mono dir-ltr">+{formatCurrency(totals.totalAdditions)} د.ل</span>
            </div>
            <div className="flex justify-between items-center text-amber-700">
              <span>إجمالي خصومات التأخير والخروج (-):</span>
              <span className="font-bold font-mono dir-ltr">-{formatCurrency(totals.totalDelayDeductions)} د.ل</span>
            </div>
            <div className="flex justify-between items-center text-red-700">
              <span>إجمالي السلفيات والخصومات الجزائية (-):</span>
              <span className="font-bold font-mono dir-ltr">-{formatCurrency(totals.totalAdvAndDed)} د.ل</span>
            </div>
            <div className="pt-2 border-t border-slate-300 flex justify-between items-center text-base font-black text-slate-900">
              <span>صافي المبلغ المطلوب للصرف:</span>
              <span className="font-mono text-blue-700 dir-ltr text-lg">
                {formatCurrency(totals.totalNet)} د.ل
              </span>
            </div>
          </div>

          {/* Notes Input */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              ملاحظات وبيان الاعتماد (Memo / Notes)
            </label>
            <textarea
              rows={2}
              placeholder="مثال: تم اعتماد رواتب شهر نوفمبر شاملة مكافأة مشروع الصيانة وخصم السلفيات المتبقية..."
              value={approvalNotes}
              onChange={(e) => onApprovalNotesChange(e.target.value)}
              className="w-full p-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none focus:bg-white focus:border-blue-500"
            />
          </div>

          {/* Payout Date & Method */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ الصرف المقترح</label>
              <input
                type="date"
                value={payoutDate}
                onChange={(e) => onPayoutDateChange(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">طريقة الصرف</label>
              <select
                value={paymentMethod}
                onChange={(e) => onPaymentMethodChange(e.target.value)}
                className="w-full p-2 bg-slate-50 border border-slate-200 rounded-xl text-xs outline-none"
              >
                <option value="نقداً">نقداً (خزينة)</option>
                <option value="تحويل مصرفي">تحويل مصرفي</option>
                <option value="صك مصرفي">صك مصرفي</option>
                <option value="مختلط">مختلط</option>
              </select>
            </div>
          </div>

          <div className="text-[11px] text-slate-400">
            المسؤول عن الاعتماد:{' '}
            <span className="font-bold text-slate-700">
              {currentUserDisplayName || 'المسؤول الحالي'}
            </span>
          </div>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
          <button
            onClick={onClose}
            className="px-4 py-2 text-slate-600 hover:bg-slate-200 rounded-xl text-xs font-bold transition-colors"
          >
            إلغاء
          </button>
          <button
            onClick={onConfirm}
            className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs transition-colors flex items-center gap-1.5"
          >
            <Check className="w-4 h-4" />
            <span>تأكيد الاعتماد والحفظ الرسمي</span>
          </button>
        </div>
      </div>
    </div>
  );
};
