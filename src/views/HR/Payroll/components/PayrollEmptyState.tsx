import React from 'react';
import { FileText, Sparkles, History, CheckCircle2 } from 'lucide-react';
import type { HRPayrollRecord } from '../../../../types';
import { formatMonthArabic } from '../utils/payrollCalculations';

export interface PayrollEmptyStateProps {
  currentYearMonth: string;
  payrollRecords: HRPayrollRecord[];
  onSelectMonth: (month: string) => void;
  onOpenHistoryModal: () => void;
}

export const PayrollEmptyState: React.FC<PayrollEmptyStateProps> = ({
  currentYearMonth,
  payrollRecords,
  onSelectMonth,
  onOpenHistoryModal,
}) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-8 sm:p-12 text-center shadow-xs space-y-6">
      <div className="w-20 h-20 rounded-3xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto shadow-inner">
        <FileText className="w-10 h-10" />
      </div>

      <div className="max-w-lg mx-auto space-y-2">
        <h3 className="text-xl font-black text-slate-800">
          اختر شهر الاستحقاق لعرض أو إعداد مسير الرواتب
        </h3>
        <p className="text-xs text-slate-500 leading-relaxed">
          لحماية البيانات وتجنب الالتباس، لا يتم عرض أي حسابات حتى يتم اختيار الشهر المرغوب. يمكنك البدء باختيار الشهر الحالي مباشرة أو أي شهر سابق من القائمة أعلاه.
        </p>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
        <button
          onClick={() => onSelectMonth(currentYearMonth)}
          className="w-full sm:w-auto px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-xl shadow-xs transition-all flex items-center justify-center gap-2"
        >
          <Sparkles className="w-4 h-4" />
          <span>عرض مسير شهر {formatMonthArabic(currentYearMonth)} (الشهر الحالي)</span>
        </button>

        {payrollRecords.length > 0 && (
          <button
            onClick={onOpenHistoryModal}
            className="w-full sm:w-auto px-4 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded-xl transition-colors flex items-center justify-center gap-2"
          >
            <History className="w-4 h-4 text-slate-500" />
            <span>استعراض المسيرات المعتمدة ({payrollRecords.length})</span>
          </button>
        )}
      </div>

      {/* Quick List of Approved Past Records */}
      {payrollRecords.length > 0 && (
        <div className="pt-6 border-t border-slate-100 max-w-xl mx-auto">
          <div className="text-xs font-bold text-slate-400 mb-3">المسيرات المعتمدة المحفوظة مؤخراً:</div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {payrollRecords.slice(0, 6).map((rec) => (
              <button
                key={rec.id}
                onClick={() => onSelectMonth(rec.month)}
                className="px-3 py-1.5 bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 rounded-lg text-xs font-bold text-slate-700 hover:text-blue-700 transition-colors flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>{formatMonthArabic(rec.month)}</span>
                <span className="font-mono text-[10px] text-slate-400">({rec.month})</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
