import React from 'react';
import { Eye, FileCheck, Printer, UserX } from 'lucide-react';
import type { HREndOfServiceSettlement, HRPayrollItem } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { useToast } from '../../../../context/ToastContext';
import type { PayrollTotals } from '../types';

interface PayrollCardsGridProps {
  filteredItems: HRPayrollItem[];
  totals: PayrollTotals;
  settlements: HREndOfServiceSettlement[];
  hasPrintPermission: boolean;
  onInspectItem: (item: HRPayrollItem) => void;
  onPrintSettlement: (settlement: HREndOfServiceSettlement) => void;
  onPrintPayslips: (items?: HRPayrollItem[]) => void;
}

/** Mobile-first responsive Payroll cards grid preserving 100% of financial breakdown & actions. */
export const PayrollCardsGrid: React.FC<PayrollCardsGridProps> = ({
  filteredItems,
  totals,
  settlements,
  hasPrintPermission,
  onInspectItem,
  onPrintSettlement,
  onPrintPayslips,
}) => {
  const toast = useToast();

  if (filteredItems.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-400 text-sm shadow-xs">
        لا توجد بيانات موظفين تطابق البحث.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
        {filteredItems.map((item, idx) => {
          const rowBonuses = item.bonuses || 0;
          const rowAllowances = item.allowances || 0;
          const totalRowAdditions = rowBonuses + rowAllowances;

          const rowAdvances = item.advances || 0;
          const rowDeductions = item.deductions || 0;
          const totalRowAdvAndDed = rowAdvances + rowDeductions;

          const rowDelayDed =
            item.delayDeduction ?? (item.lateDeduction || 0) + (item.earlyDeduction || 0);

          return (
            <div
              key={item.employeeId}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col justify-between space-y-3"
            >
              {/* Card Header */}
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[11px] font-mono tabular-nums font-bold text-slate-400">#{idx + 1}</span>
                      <h4 className="font-bold text-slate-900 text-sm sm:text-base break-words">
                        {item.employeeName}
                      </h4>
                      {item.isSettledOffCycle && (
                        <span className="text-amber-800 font-bold text-[10px] bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300 inline-flex items-center gap-1">
                          <UserX className="w-3 h-3" />
                          مُصفى بمخالصة
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono mt-0.5 flex-wrap">
                      {item.badgeNumber && item.badgeNumber !== item.employeeId ? (
                        <span className="flex items-center gap-1">
                          <span className="tabular-nums">#{item.badgeNumber}</span>
                          {item.attendanceMode === 'overtime_only' && (
                            <span className="text-amber-700 font-sans font-bold text-[9px] bg-amber-50 px-1 rounded border border-amber-200">
                              إضافي فقط
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="text-purple-600 font-sans font-bold text-[10px] bg-purple-50 px-1 rounded border border-purple-200">
                          بدون بصمة
                        </span>
                      )}
                      <span>•</span>
                      <span className="font-sans text-slate-500">{item.deptName}</span>
                      <span>•</span>
                      <span className="font-sans text-slate-500">{item.jobTitle}</span>
                    </div>
                  </div>

                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                      item.salaryType === 'daily'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-blue-100 text-blue-800'
                    }`}
                  >
                    {item.salaryType === 'daily' ? 'يومية' : 'شهري'}
                  </span>
                </div>

                {/* Attendance & Timing Summary */}
                <div className="grid grid-cols-3 gap-2 text-center text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                  <div>
                    <div className="text-[10px] text-slate-500">الحضور</div>
                    <div className="font-mono tabular-nums font-bold text-emerald-700 mt-0.5">
                      {item.actualWorkDays} / {item.expectedDays}
                    </div>
                  </div>
                  <div className="border-x border-slate-200/80 px-1">
                    <div className="text-[10px] text-slate-500">الغياب</div>
                    <div className="font-mono tabular-nums font-bold mt-0.5">
                      {item.absentDays > 0 ? (
                        <span className="text-red-600 bg-red-50 px-1.5 py-0.5 rounded">{item.absentDays}</span>
                      ) : (
                        <span className="text-slate-400">0</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-slate-500">الإضافي</div>
                    <div className="font-mono tabular-nums font-bold text-purple-700 mt-0.5">
                      {item.overtimeHours > 0 ? `${item.overtimeHours} س` : '-'}
                    </div>
                  </div>
                </div>

                {((item.lateMinutes || 0) > 0 || (item.earlyMinutes || 0) > 0) && (
                  <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] bg-amber-50/70 border border-amber-200/70 rounded-lg px-2.5 py-1.5 font-mono tabular-nums">
                    {(item.lateMinutes || 0) > 0 && <span className="text-amber-800 font-bold">تأخير: {item.lateMinutes} د</span>}
                    {(item.earlyMinutes || 0) > 0 && <span className="text-orange-700 font-bold">خروج: {item.earlyMinutes} د</span>}
                  </div>
                )}

                {/* Financial Breakdown */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-xl bg-slate-50 border border-slate-100 p-2">
                    <div className="text-[10px] text-slate-500">الأساسي / اليومية</div>
                    <div className="font-mono tabular-nums font-bold text-slate-900 dir-ltr text-end mt-0.5">
                      {formatCurrency(item.baseSalaryOrRate)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-purple-50/50 border border-purple-100 p-2">
                    <div className="text-[10px] text-purple-700">قيمة الإضافي (+)</div>
                    <div className="font-mono tabular-nums font-bold text-purple-800 dir-ltr text-end mt-0.5">
                      {item.overtimeAmount > 0 ? `+${formatCurrency(item.overtimeAmount)}` : '-'}
                    </div>
                  </div>
                  <div className="rounded-xl bg-emerald-50/50 border border-emerald-100 p-2">
                    <div className="text-[10px] text-emerald-700">مكافآت وبدلات (+)</div>
                    <div className="font-mono tabular-nums font-bold text-emerald-700 dir-ltr text-end mt-0.5">
                      {totalRowAdditions > 0 ? `+${formatCurrency(totalRowAdditions)}` : '-'}
                    </div>
                    {totalRowAdditions > 0 && (
                      <div className="text-[10px] text-emerald-800 mt-0.5 font-mono tabular-nums">
                        {rowBonuses > 0 && `مكافأة: ${rowBonuses}`}
                        {rowBonuses > 0 && rowAllowances > 0 && ' | '}
                        {rowAllowances > 0 && `بدل: ${rowAllowances}`}
                      </div>
                    )}
                  </div>
                  <div className="rounded-xl bg-red-50/50 border border-red-100 p-2">
                    <div className="text-[10px] text-red-700">خصم تأخير + سلفيات (-)</div>
                    <div className="font-mono tabular-nums font-bold text-red-600 dir-ltr text-end mt-0.5">
                      {rowDelayDed + totalRowAdvAndDed > 0
                        ? `-${formatCurrency(rowDelayDed + totalRowAdvAndDed)}`
                        : '-'}
                    </div>
                    {(rowDelayDed > 0 || rowAdvances > 0 || rowDeductions > 0) && (
                      <div className="text-[10px] text-red-700 mt-0.5 font-mono tabular-nums">
                        {rowDelayDed > 0 && `تأخير: ${formatCurrency(rowDelayDed)} `}
                        {rowAdvances > 0 && `سلفة: ${rowAdvances} `}
                        {rowDeductions > 0 && `جزاء: ${rowDeductions}`}
                      </div>
                    )}
                  </div>
                </div>

                {/* Net Payout Highlight */}
                <div className="rounded-xl bg-blue-50/80 border border-blue-200 px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-blue-900">صافي المستحق</span>
                  {item.isSettledOffCycle ? (
                    <div className="text-end">
                      <div className="font-black font-mono tabular-nums text-xs text-amber-900 dir-ltr">0.00 د.ل</div>
                      <div className="text-[10px] font-bold text-amber-700">
                        صُرف بمخالصة ({formatCurrency(item.settlementAmountPaid || item.netSalary)})
                      </div>
                    </div>
                  ) : (
                    <span className="font-black font-mono tabular-nums text-sm text-blue-900 dir-ltr">
                      {formatCurrency(item.netSalary)} د.ل
                    </span>
                  )}
                </div>
              </div>

              {/* Card Actions */}
              <div className="pt-2 border-t border-slate-100 flex items-center justify-end gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => onInspectItem(item)}
                  className="min-h-[38px] px-3 py-1.5 bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-600 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  title="عرض تفاصيل وكشف حساب الموظف لهذا الشهر"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>التفاصيل</span>
                </button>
                {item.isSettledOffCycle && (
                  <button
                    type="button"
                    onClick={() => {
                      const found = settlements.find((s) => s.id === item.settlementId);
                      if (found) onPrintSettlement(found);
                      else toast.error('تعذر العثور على سجل المخالصة');
                    }}
                    className="min-h-[38px] px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="طباعة وثيقة المخالصة الرسمية وإبراء الذمة"
                  >
                    <FileCheck className="w-3.5 h-3.5" />
                    <span>المخالصة</span>
                  </button>
                )}
                {hasPrintPermission && (
                  <button
                    type="button"
                    onClick={() => onPrintPayslips([item])}
                    className="min-h-[38px] px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                    title="طباعة ورقة قسيمة الراتب المنفصلة مع كشف الحضور لهذا الموظف"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>قسيمة</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Totals Summary Bar matching table tfoot */}
      <div className="bg-slate-100 rounded-2xl border border-slate-300 p-4 space-y-2 text-xs font-bold text-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
          <span className="text-sm font-black">الإجمالي العام ({filteredItems.length} موظف)</span>
          <div className="text-end">
            <span className="text-base font-black text-blue-900 font-mono tabular-nums dir-ltr">
              {formatCurrency(totals.totalPayableCurrent)} د.ل
            </span>
            {totals.totalSettledOffCyclePaid > 0 && (
              <div className="text-[10px] text-amber-800 font-normal">
                (+{formatCurrency(totals.totalSettledOffCyclePaid)} صُرف بمخالصات)
              </div>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-[11px] font-mono tabular-nums">
          <div>الأساسي: {formatCurrency(totals.totalBase)}</div>
          <div className="text-red-600">خصم تأخير: -{formatCurrency(totals.totalDelayDeductions)}</div>
          <div className="text-purple-700">الإضافي: +{formatCurrency(totals.totalOvertime)}</div>
          <div className="text-emerald-700">مكافآت/بدلات: +{formatCurrency(totals.totalAdditions)}</div>
          <div className="text-red-600">سلفيات/جزاء: -{formatCurrency(totals.totalAdvAndDed)}</div>
        </div>
      </div>
    </div>
  );
};
