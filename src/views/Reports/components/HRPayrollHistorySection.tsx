import React from 'react';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import type { HRPayrollRecord } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import { formatMonthLabel } from '../reportUtils';
import { ReportsViewModeToggle } from './ReportsViewModeToggle';

interface HRPayrollHistorySectionProps {
  payrolls: HRPayrollRecord[];
  advanceSum: number;
  bonusAndAllowanceSum: number;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

/** Monthly payroll history table and mobile-friendly cards view. */
export const HRPayrollHistorySection: React.FC<HRPayrollHistorySectionProps> = ({
  payrolls,
  advanceSum,
  bonusAndAllowanceSum,
  viewMode,
  onViewModeChange,
}) => (
  <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
    <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div>
        <h3 className="font-black text-slate-900 text-base">تطور مسيرات الرواتب الشهرية</h3>
        <p className="text-xs text-slate-500">تفاصيل الأساسي والإضافي والمكافآت والسلفيات وخصومات التأخير</p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="text-xs font-bold text-slate-600 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200">
          حركات الفترة — سلفيات: <span className="font-mono tabular-nums text-rose-600">{formatCurrency(advanceSum)}</span> | مكافآت/بدلات: <span className="font-mono tabular-nums text-emerald-700">{formatCurrency(bonusAndAllowanceSum)}</span>
        </div>
        <ReportsViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
      </div>
    </div>

    {viewMode === 'table' ? (
      <div className="overflow-x-auto">
        <table className="w-full text-start text-xs sm:text-sm">
          <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
            <tr>
              <th className="p-3.5 font-bold">الشهر</th>
              <th className="p-3.5 font-bold text-center">الموظفين</th>
              <th className="p-3.5 font-bold">الأساسي</th>
              <th className="p-3.5 font-bold">الإضافي</th>
              <th className="p-3.5 font-bold">المكافآت</th>
              <th className="p-3.5 font-bold">السلفيات</th>
              <th className="p-3.5 font-bold">خصم التأخير</th>
              <th className="p-3.5 font-bold">الصافي</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {payrolls.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-slate-400">
                  لا توجد مسيرات رواتب محفوظة في هذه الفترة
                </td>
              </tr>
            ) : (
              payrolls.map(pr => (
                <tr key={pr.id || pr.month} className="hover:bg-slate-50">
                  <td className="p-3.5 font-bold text-slate-900">{formatMonthLabel(pr.month)}</td>
                  <td className="p-3.5 text-center font-mono tabular-nums">{Array.isArray(pr.data) ? pr.data.length : '--'}</td>
                  <td className="p-3.5 font-mono tabular-nums">{formatCurrency(pr.totalBase || 0)}</td>
                  <td className="p-3.5 font-mono tabular-nums text-emerald-700">{formatCurrency(pr.totalOvertime || 0)}</td>
                  <td className="p-3.5 font-mono tabular-nums text-blue-700">{formatCurrency(pr.totalBonuses || 0)}</td>
                  <td className="p-3.5 font-mono tabular-nums text-amber-700">{formatCurrency(pr.totalAdvances || 0)}</td>
                  <td className="p-3.5 font-mono tabular-nums text-rose-600">{formatCurrency(pr.totalDelayDeductions || 0)}</td>
                  <td className="p-3.5 font-mono tabular-nums font-black text-slate-900">{formatCurrency(pr.totalNet || 0)} د.ل</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    ) : payrolls.length === 0 ? (
      <div className="p-8 text-center text-slate-400 text-xs sm:text-sm">
        لا توجد مسيرات رواتب محفوظة في هذه الفترة
      </div>
    ) : (
      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {payrolls.map(pr => (
          <div key={pr.id || pr.month} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-black text-slate-900 text-sm">{formatMonthLabel(pr.month)}</h4>
              <span className="px-2.5 py-0.5 rounded-full bg-slate-200/70 text-slate-700 font-bold text-xs tabular-nums">
                الموظفين: {Array.isArray(pr.data) ? pr.data.length : '--'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-lg bg-white p-2.5 border border-slate-200/70 text-xs">
              <div>
                <div className="text-[10px] text-slate-500">الأساسي</div>
                <div className="font-mono tabular-nums font-bold text-slate-800">{formatCurrency(pr.totalBase || 0)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">الإضافي</div>
                <div className="font-mono tabular-nums font-bold text-emerald-700">{formatCurrency(pr.totalOvertime || 0)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">المكافآت</div>
                <div className="font-mono tabular-nums font-bold text-blue-700">{formatCurrency(pr.totalBonuses || 0)}</div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">السلفيات</div>
                <div className="font-mono tabular-nums font-bold text-amber-700">{formatCurrency(pr.totalAdvances || 0)}</div>
              </div>
              <div className="col-span-2 pt-1 border-t border-slate-100 flex items-center justify-between">
                <span className="text-[10px] text-slate-500">خصم التأخير</span>
                <span className="font-mono tabular-nums font-bold text-rose-600">{formatCurrency(pr.totalDelayDeductions || 0)}</span>
              </div>
            </div>

            <div className="pt-1 flex items-center justify-between text-xs border-t border-slate-200/70">
              <span className="font-bold text-slate-500">الصافي</span>
              <span className="font-mono tabular-nums font-black text-slate-900">{formatCurrency(pr.totalNet || 0)} د.ل</span>
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
);
