import React from 'react';
import { formatCurrency, numberToArabicWords } from '../../../../utils/formatters';
import type { SettlementPreviewData } from '../types';

export interface SettlementFinancialBreakdownProps {
  settlementPreview: SettlementPreviewData;
  settlementStartDate: string;
  settlementEndDate: string;
  settlementDate: string;
  settlementLeavePayout: number;
  settlementGratuity: number;
  settlementOtherDeductions: number;
  onLeavePayoutChange: (val: number) => void;
  onGratuityChange: (val: number) => void;
  onOtherDeductionsChange: (val: number) => void;
}

export const SettlementFinancialBreakdown: React.FC<SettlementFinancialBreakdownProps> = ({
  settlementPreview,
  settlementStartDate,
  settlementEndDate,
  settlementDate,
  settlementLeavePayout,
  settlementGratuity,
  settlementOtherDeductions,
  onLeavePayoutChange,
  onGratuityChange,
  onOtherDeductionsChange,
}) => {
  return (
    <div className="space-y-3">
      <div className="font-bold text-slate-900 flex items-center justify-between text-xs">
        <span>جدول احتساب المستحقات والاستقطاعات الفعلية:</span>
        <span className="text-[11px] text-blue-700 font-mono">
          الفترة: {settlementStartDate || `${settlementDate.slice(0, 7)}-01`} إلى{' '}
          {settlementEndDate || settlementDate}
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        {/* Additions Box */}
        <div className="p-3 bg-emerald-50/70 border border-emerald-300 rounded-xl space-y-2">
          <div className="font-bold text-emerald-900 border-b border-emerald-200 pb-1 flex justify-between">
            <span>المستحقات والإضافات (+)</span>
            <span className="font-mono dir-ltr font-black">
              +{formatCurrency(settlementPreview.totalAdditions)} د.ل
            </span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>أيام العمل الفعلية ({settlementPreview.monthAttendance?.actualWorkDays || 0} يوم):</span>
            <span className="font-mono font-bold text-slate-900 dir-ltr">
              {formatCurrency(settlementPreview.earnedSalary)} د.ل
            </span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>ساعات الإضافي ({settlementPreview.overtimeHours}س):</span>
            <span className="font-mono font-bold text-emerald-700 dir-ltr">
              +{formatCurrency(settlementPreview.overtimeAmount)} د.ل
            </span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>المكافآت والبدلات المسجلة:</span>
            <span className="font-mono font-bold text-emerald-700 dir-ltr">
              +{formatCurrency(settlementPreview.bonuses + settlementPreview.allowances)} د.ل
            </span>
          </div>
          <div className="flex justify-between items-center text-[11px] pt-1 border-t border-emerald-200">
            <label className="text-emerald-950 font-bold">تعويض رصيد الإجازات:</label>
            <input
              type="number"
              min={0}
              step="any"
              value={settlementLeavePayout || ''}
              onChange={(e) => onLeavePayoutChange(parseFloat(e.target.value) || 0)}
              placeholder="0.00"
              className="w-24 p-1 bg-white border border-emerald-300 rounded text-left font-mono font-bold text-xs"
            />
          </div>
          <div className="flex justify-between items-center text-[11px]">
            <label className="text-emerald-950 font-bold">مكافأة نهاية الخدمة:</label>
            <input
              type="number"
              min={0}
              step="any"
              value={settlementGratuity || ''}
              onChange={(e) => onGratuityChange(parseFloat(e.target.value) || 0)}
              placeholder="0.00"
              className="w-24 p-1 bg-white border border-emerald-300 rounded text-left font-mono font-bold text-xs"
            />
          </div>
        </div>

        {/* Deductions Box */}
        <div className="p-3 bg-red-50/70 border border-red-300 rounded-xl space-y-2">
          <div className="font-bold text-red-900 border-b border-red-200 pb-1 flex justify-between">
            <span>الاستقطاعات والخصومات (-)</span>
            <span className="font-mono dir-ltr font-black">
              -{formatCurrency(settlementPreview.totalDeductions)} د.ل
            </span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>
              خصم التأخير والخروج (
              {settlementPreview.lateMinutes + settlementPreview.earlyMinutes}د):
            </span>
            <span className="font-mono font-bold text-red-700 dir-ltr">
              {settlementPreview.delayDeduction > 0
                ? `-${formatCurrency(settlementPreview.delayDeduction)} د.ل`
                : '-'}
            </span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>السلفيات المستحقة للشهر:</span>
            <span className="font-mono font-bold text-red-700 dir-ltr">
              {settlementPreview.advances > 0
                ? `-${formatCurrency(settlementPreview.advances)} د.ل`
                : '-'}
            </span>
          </div>
          <div className="flex justify-between text-[11px]">
            <span>جزاءات وخصومات أخرى:</span>
            <span className="font-mono font-bold text-red-700 dir-ltr">
              {settlementPreview.deductions > 0
                ? `-${formatCurrency(settlementPreview.deductions)} د.ل`
                : '-'}
            </span>
          </div>
          <div className="flex justify-between items-center text-[11px] pt-1 border-t border-red-200">
            <label className="text-red-950 font-bold">استقطاع تسوية عهدة / أخرى:</label>
            <input
              type="number"
              min={0}
              step="any"
              value={settlementOtherDeductions || ''}
              onChange={(e) => onOtherDeductionsChange(parseFloat(e.target.value) || 0)}
              placeholder="0.00"
              className="w-24 p-1 bg-white border border-red-300 rounded text-left font-mono font-bold text-xs"
            />
          </div>
        </div>
      </div>

      {/* Net Payout Banner with Tafqeet */}
      <div className="p-4 bg-gradient-to-r from-amber-50 to-amber-100/60 border-2 border-amber-400 rounded-xl flex items-center justify-between shadow-xs">
        <div>
          <div className="text-xs font-bold text-amber-950">
            صافي المستحق النهائي للصرف بموجب المخالصة:
          </div>
          <div className="text-[11px] text-amber-800 font-bold mt-0.5">
            فقط {numberToArabicWords(settlementPreview.netPayable)} دينار ليبي لا غير.
          </div>
        </div>
        <div className="text-2xl font-black font-mono text-amber-950 dir-ltr bg-white px-4 py-1.5 rounded-xl border border-amber-300 shadow-2xs">
          {formatCurrency(settlementPreview.netPayable)} د.ل
        </div>
      </div>
    </div>
  );
};
