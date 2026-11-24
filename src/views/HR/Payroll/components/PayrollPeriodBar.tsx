import React from 'react';
import { Calendar, RefreshCw, Unlock, Sparkles, Layers } from 'lucide-react';
import type { HRPayrollRecord } from '../../../../types';
import { formatMonthArabic } from '../utils/payrollCalculations';

export interface PayrollPeriodBarProps {
  selectedMonth: string;
  startDate: string;
  endDate: string;
  isLiveMode: boolean;
  existingFinalized: HRPayrollRecord | null;
  hasPrintPermission: boolean;
  onStartDateChange: (val: string) => void;
  onEndDateChange: (val: string) => void;
  onSetLiveMode: (live: boolean) => void;
  onUnfinalize: () => void;
  onApplyPresetFullMonth: () => void;
  onApplyPresetCycle25: () => void;
  onApplyPresetCycle26: () => void;
  onPrintPayslips: () => void;
}

export const PayrollPeriodBar: React.FC<PayrollPeriodBarProps> = ({
  selectedMonth,
  startDate,
  endDate,
  isLiveMode,
  existingFinalized,
  hasPrintPermission,
  onStartDateChange,
  onEndDateChange,
  onSetLiveMode,
  onUnfinalize,
  onApplyPresetFullMonth,
  onApplyPresetCycle25,
  onApplyPresetCycle26,
  onPrintPayslips,
}) => {
  return (
    <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className="text-base font-black text-slate-900 flex items-center gap-2">
            <span>شهر الاستحقاق:</span>
            <span className="text-blue-700 font-mono bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200">
              {formatMonthArabic(selectedMonth)} ({selectedMonth})
            </span>
          </div>
        </div>

        {/* Status & Live Sync Actions */}
        <div className="flex items-center gap-2 flex-wrap">
          {existingFinalized && !isLiveMode ? (
            <>
              <button
                onClick={() => onSetLiveMode(true)}
                className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5"
                title="إعادة احتساب مسودة جديدة بحسب أحدث السلفيات والخصومات وسجلات البصمة"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>إعادة الاحتساب المباشر (تحديث مع السلف والبصمات)</span>
              </button>
              <button
                onClick={onUnfinalize}
                className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5"
                title="إلغاء الاعتماد والعودة لمسودة قابلة للتعديل"
              >
                <Unlock className="w-3.5 h-3.5" />
                <span>إلغاء الاعتماد</span>
              </button>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                يتم الاحتساب والتحديث لحظياً
              </span>
              {existingFinalized && isLiveMode && (
                <button
                  onClick={() => onSetLiveMode(false)}
                  className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors"
                >
                  العودة للنسخة المعتمدة
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Date Range Selection & Presets */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
        <div className="flex items-center flex-wrap gap-2.5">
          <span className="font-bold text-slate-700 flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-slate-500" />
            الفترة الزمنية للاحتساب:
          </span>
          <div className="flex items-center gap-1.5 bg-slate-50 p-1 rounded-xl border border-slate-200">
            <span className="text-[11px] text-slate-500 px-1 font-bold">من:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => onStartDateChange(e.target.value)}
              className="bg-white border border-slate-200 rounded-lg px-2 py-1 font-mono text-xs font-bold text-slate-800 outline-none"
            />
            <span className="text-[11px] text-slate-500 px-1 font-bold">إلى:</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => onEndDateChange(e.target.value)}
              className="bg-white border border-slate-200 rounded-lg px-2 py-1 font-mono text-xs font-bold text-slate-800 outline-none"
            />
          </div>
        </div>

        {/* Date Presets */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-slate-400 font-bold">نماذج سريعة:</span>
          <button
            onClick={onApplyPresetFullMonth}
            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition-colors"
          >
            كامل الشهر (1 - النهاية)
          </button>
          <button
            onClick={onApplyPresetCycle25}
            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition-colors"
          >
            دورة 25 إلى 24
          </button>
          <button
            onClick={onApplyPresetCycle26}
            className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition-colors"
          >
            دورة 26 إلى 25
          </button>
        </div>
      </div>

      {/* Approved Record Memo / Note Banner */}
      {existingFinalized && !isLiveMode && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <span className="font-bold">سجل معتمد رسمياً: </span>
            <span>
              تم الاعتماد بواسطة ({existingFinalized.approvedBy || 'المسؤول'}) بتاريخ{' '}
              {new Date(existingFinalized.approvedAt || existingFinalized.generatedAt).toLocaleString(
                'ar-LY'
              )}
              .
            </span>
            {existingFinalized.notes && (
              <div className="text-emerald-800 font-bold mt-0.5">
                الملاحظات: &quot;{existingFinalized.notes}&quot;
              </div>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {existingFinalized.paymentMethod && (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-white text-emerald-800 border border-emerald-300">
                طريقة الصرف: {existingFinalized.paymentMethod}
              </span>
            )}
            {hasPrintPermission && (
              <button
                onClick={onPrintPayslips}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold text-xs shadow-xs transition-colors"
                title="طباعة قسيمة منفصلة لكل موظف مع كشف الحضور"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>طباعة قسائم الرواتب (ورقة لكل موظف)</span>
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
