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
  <div className="bg-surface-card rounded-card border border-border-subtle shadow-card overflow-hidden">
    <div className="p-4 sm:p-5 border-b border-border-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-3">
      <div>
        <h3 className="font-black text-ink text-base">تطور مسيرات الرواتب الشهرية</h3>
        <p className="text-xs text-ink-muted">تفاصيل الأساسي والإضافي والمكافآت والسلفيات وخصومات التأخير</p>
      </div>
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="text-xs font-bold text-ink-muted bg-surface-muted px-3 py-1.5 rounded-control border border-border-subtle">
          حركات الفترة — سلفيات: <span className="whitespace-nowrap font-mono tabular-nums text-danger-ink">{formatCurrency(advanceSum)}</span> | مكافآت/بدلات: <span className="whitespace-nowrap font-mono tabular-nums text-success-ink">{formatCurrency(bonusAndAllowanceSum)}</span>
        </div>
        <ReportsViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
      </div>
    </div>

    {viewMode === 'table' ? (
      <div className="overflow-x-auto">
        <table className="w-full text-start text-xs sm:text-sm">
          <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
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
          <tbody className="divide-y divide-border-subtle">
            {payrolls.length === 0 ? (
              <tr>
                <td colSpan={8} className="p-8 text-center text-ink-muted">
                  لا توجد مسيرات رواتب محفوظة في هذه الفترة
                </td>
              </tr>
            ) : (
              payrolls.map(pr => (
                <tr key={pr.id || pr.month} className="hover:bg-surface-muted">
                  <td className="p-3.5 font-bold text-ink">{formatMonthLabel(pr.month)}</td>
                  <td className="whitespace-nowrap p-3.5 text-center font-mono tabular-nums">{Array.isArray(pr.data) ? pr.data.length : '--'}</td>
                  <td className="whitespace-nowrap p-3.5 font-mono tabular-nums">{formatCurrency(pr.totalBase || 0)}</td>
                  <td className="whitespace-nowrap p-3.5 font-mono tabular-nums text-success-ink">{formatCurrency(pr.totalOvertime || 0)}</td>
                  <td className="whitespace-nowrap p-3.5 font-mono tabular-nums text-brand-ink">{formatCurrency(pr.totalBonuses || 0)}</td>
                  <td className="whitespace-nowrap p-3.5 font-mono tabular-nums text-warning-ink">{formatCurrency(pr.totalAdvances || 0)}</td>
                  <td className="whitespace-nowrap p-3.5 font-mono tabular-nums text-danger-ink">{formatCurrency(pr.totalDelayDeductions || 0)}</td>
                  <td className="whitespace-nowrap p-3.5 font-mono tabular-nums font-black text-ink">{formatCurrency(pr.totalNet || 0)} د.ل</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    ) : payrolls.length === 0 ? (
      <div className="p-8 text-center text-ink-muted text-xs sm:text-sm">
        لا توجد مسيرات رواتب محفوظة في هذه الفترة
      </div>
    ) : (
      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        {payrolls.map(pr => (
          <div key={pr.id || pr.month} className="rounded-control border border-border-subtle bg-surface-muted p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-black text-ink text-sm">{formatMonthLabel(pr.month)}</h4>
              <span className="px-2.5 py-0.5 rounded-full bg-surface-muted text-ink font-bold text-xs tabular-nums">
                الموظفين: {Array.isArray(pr.data) ? pr.data.length : '--'}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-lg bg-surface-card p-2.5 border border-border-subtle text-xs">
              <div>
                <div className="text-[10px] text-ink-muted">الأساسي</div>
                <div className="whitespace-nowrap font-mono tabular-nums font-bold text-ink">{formatCurrency(pr.totalBase || 0)}</div>
              </div>
              <div>
                <div className="text-[10px] text-ink-muted">الإضافي</div>
                <div className="whitespace-nowrap font-mono tabular-nums font-bold text-success-ink">{formatCurrency(pr.totalOvertime || 0)}</div>
              </div>
              <div>
                <div className="text-[10px] text-ink-muted">المكافآت</div>
                <div className="whitespace-nowrap font-mono tabular-nums font-bold text-brand-ink">{formatCurrency(pr.totalBonuses || 0)}</div>
              </div>
              <div>
                <div className="text-[10px] text-ink-muted">السلفيات</div>
                <div className="whitespace-nowrap font-mono tabular-nums font-bold text-warning-ink">{formatCurrency(pr.totalAdvances || 0)}</div>
              </div>
              <div className="col-span-2 pt-1 border-t border-border-subtle flex items-center justify-between">
                <span className="text-[10px] text-ink-muted">خصم التأخير</span>
                <span className="whitespace-nowrap font-mono tabular-nums font-bold text-danger-ink">{formatCurrency(pr.totalDelayDeductions || 0)}</span>
              </div>
            </div>

            <div className="pt-1 flex items-center justify-between text-xs border-t border-border-subtle">
              <span className="font-bold text-ink-muted">الصافي</span>
              <span className="whitespace-nowrap font-mono tabular-nums font-black text-ink">{formatCurrency(pr.totalNet || 0)} د.ل</span>
            </div>
          </div>
        ))}
      </div>
    )}
  </div>
);
