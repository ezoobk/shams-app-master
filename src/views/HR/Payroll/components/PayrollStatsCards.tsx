import React from 'react';
import { DollarSign, TrendingUp, TrendingDown, Sparkles } from 'lucide-react';
import { formatCurrency } from '../../../../utils/formatters';
import type { PayrollTotals } from '../types';

export interface PayrollStatsCardsProps {
  totals: PayrollTotals;
  filteredItemsCount: number;
}

export const PayrollStatsCards: React.FC<PayrollStatsCardsProps> = ({
  totals,
  filteredItemsCount,
}) => {
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
      {/* Net Salary Card */}
      <div className="col-span-2 sm:col-span-1 lg:col-span-2 bg-blue-600 text-white p-4 rounded-xl shadow-xs">
        <div className="text-xs font-bold text-blue-100 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <DollarSign className="w-4 h-4" />
            صافي الرواتب المستحقة للصرف حالياً
          </span>
          {totals.totalSettledOffCyclePaid > 0 && (
            <span className="px-2 py-0.5 rounded text-[10px] bg-amber-400 text-amber-950 font-black">
              مخالصات مسواة
            </span>
          )}
        </div>
        <div className="text-2xl font-black mt-1 dir-ltr font-mono">
          {formatCurrency(totals.totalPayableCurrent)} د.ل
        </div>
        <div className="text-[11px] text-blue-200 mt-1 flex items-center justify-between">
          <span>إجمالي {filteredItemsCount} موظف مشمول</span>
          {totals.totalSettledOffCyclePaid > 0 && (
            <span className="text-amber-200 font-bold">
              صُرف بمخالصات: {formatCurrency(totals.totalSettledOffCyclePaid)} د.ل
            </span>
          )}
        </div>
      </div>

      {/* Base Salaries */}
      <div className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl">
        <div className="text-[11px] font-bold text-slate-500">الرواتب الأساسية / المقررة</div>
        <div className="text-lg font-black text-slate-800 mt-1 dir-ltr font-mono">
          {formatCurrency(totals.totalBase)} د.ل
        </div>
      </div>

      {/* Overtime */}
      <div className="bg-purple-50/80 border border-purple-200 p-3.5 rounded-xl">
        <div className="text-[11px] font-bold text-purple-700 flex items-center gap-1">
          <TrendingUp className="w-3.5 h-3.5" />
          العمل الإضافي (+)
        </div>
        <div className="text-lg font-black text-purple-800 mt-1 dir-ltr font-mono">
          +{formatCurrency(totals.totalOvertime)} د.ل
        </div>
      </div>

      {/* Bonuses & Allowances */}
      <div className="bg-emerald-50/80 border border-emerald-200 p-3.5 rounded-xl">
        <div className="text-[11px] font-bold text-emerald-700 flex items-center gap-1">
          <Sparkles className="w-3.5 h-3.5" />
          مكافآت وبدلات (+)
        </div>
        <div className="text-lg font-black text-emerald-800 mt-1 dir-ltr font-mono">
          +{formatCurrency(totals.totalAdditions)} د.ل
        </div>
        <div className="text-[10px] text-emerald-600 font-mono mt-0.5">
          مكافأة: {totals.totalBonuses} | بدل: {totals.totalAllowances}
        </div>
      </div>

      {/* Advances & Deductions */}
      <div className="bg-red-50/80 border border-red-200 p-3.5 rounded-xl">
        <div className="text-[11px] font-bold text-red-700 flex items-center gap-1">
          <TrendingDown className="w-3.5 h-3.5" />
          سلفيات وخصم (-)
        </div>
        <div className="text-lg font-black text-red-800 mt-1 dir-ltr font-mono">
          -{formatCurrency(totals.totalAdvAndDed)} د.ل
        </div>
        <div className="text-[10px] text-red-600 font-mono mt-0.5">
          سلف: {totals.totalAdvances} | جزاء: {totals.totalDeductions}
        </div>
      </div>
    </div>
  );
};
