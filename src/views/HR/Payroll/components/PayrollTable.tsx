import React from 'react';
import { Search, UserX, Eye, FileCheck, Printer } from 'lucide-react';
import type { HRPayrollItem, HREndOfServiceSettlement } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import type { PayrollTotals } from '../types';
import { useToast } from '../../../../context/ToastContext';

export interface PayrollTableProps {
  filteredItems: HRPayrollItem[];
  totals: PayrollTotals;
  searchQuery: string;
  settlements: HREndOfServiceSettlement[];
  hasPrintPermission: boolean;
  onSearchChange: (query: string) => void;
  onInspectItem: (item: HRPayrollItem) => void;
  onPrintSettlement: (settlement: HREndOfServiceSettlement) => void;
  onPrintPayslips: (items?: HRPayrollItem[]) => void;
}

export const PayrollTable: React.FC<PayrollTableProps> = ({
  filteredItems,
  totals,
  searchQuery,
  settlements,
  hasPrintPermission,
  onSearchChange,
  onInspectItem,
  onPrintSettlement,
  onPrintPayslips,
}) => {
  const toast = useToast();
  return (
    <div className="space-y-4">
      {/* Search Bar */}
      <div className="bg-white p-3 rounded-xl border border-slate-200 shadow-xs flex items-center">
        <div className="relative flex-1 w-full">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          <input
            type="text"
            placeholder="بحث في كشف المسير باسم الموظف، القسم، أو كود البصمة..."
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full ps-9 pe-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 outline-none focus:bg-white focus:border-blue-500 transition-colors"
          />
        </div>
      </div>

      {/* Detailed Payroll Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="overflow-x-auto w-full">
          <table className="w-full text-start text-xs">
            <thead className="bg-slate-50/90 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider">
              <tr>
                <th className="p-3 w-10 text-center">#</th>
                <th className="p-3">الموظف</th>
                <th className="p-3">القسم</th>
                <th className="p-3 text-center">نظام الراتب</th>
                <th className="p-3 text-center">الأساسي / اليومية</th>
                <th className="p-3 text-center">أيام الحضور</th>
                <th className="p-3 text-center">الغياب</th>
                <th className="p-3 text-center">التأخير والخروج</th>
                <th className="p-3 text-center">خصم التأخير</th>
                <th className="p-3 text-center">الإضافي</th>
                <th className="p-3 text-center">قيمة الإضافي</th>
                <th className="p-3 text-center bg-emerald-50/50 text-emerald-900">مكافآت وبدلات (+)</th>
                <th className="p-3 text-center bg-red-50/50 text-red-900">سلفيات وخصم (-)</th>
                <th className="p-3 text-center font-black text-sm bg-blue-50/60 text-blue-900">صافي المستحق</th>
                <th className="p-3 w-20 text-center">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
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
                  <tr key={item.employeeId} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3 text-center text-slate-400 font-mono">{idx + 1}</td>
                    <td className="p-3">
                      <div className="font-bold text-slate-900 text-sm flex items-center gap-1.5">
                        <span>{item.employeeName}</span>
                        {item.isSettledOffCycle && (
                          <span className="text-amber-800 font-sans font-bold text-[9px] bg-amber-100 px-1.5 py-0.5 rounded border border-amber-300 flex items-center gap-1">
                            <UserX className="w-2.5 h-2.5" />
                            مُصفى بمخالصة
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono mt-0.5">
                        {item.badgeNumber && item.badgeNumber !== item.employeeId ? (
                          <span className="flex items-center gap-1">
                            <span>#{item.badgeNumber}</span>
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
                        <span className="font-sans text-slate-500">{item.jobTitle}</span>
                      </div>
                    </td>
                    <td className="p-3 text-slate-700">{item.deptName}</td>
                    <td className="p-3 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          item.salaryType === 'daily'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-blue-100 text-blue-800'
                        }`}
                      >
                        {item.salaryType === 'daily' ? 'يومية' : 'شهري'}
                      </span>
                    </td>
                    <td className="p-3 text-center font-bold font-mono dir-ltr">
                      {formatCurrency(item.baseSalaryOrRate)}
                    </td>
                    <td className="p-3 text-center font-bold font-mono text-emerald-700">
                      {item.actualWorkDays} / {item.expectedDays}
                    </td>
                    <td className="p-3 text-center font-bold font-mono">
                      {item.absentDays > 0 ? (
                        <span className="text-red-600 bg-red-50 px-1.5 py-0.5 rounded">
                          {item.absentDays}
                        </span>
                      ) : (
                        <span className="text-slate-300">0</span>
                      )}
                    </td>
                    <td className="p-3 text-center font-mono">
                      {(item.lateMinutes || 0) > 0 || (item.earlyMinutes || 0) > 0 ? (
                        <div className="flex flex-col items-center gap-0.5">
                          {(item.lateMinutes || 0) > 0 && (
                            <span
                              className="text-amber-700 font-bold"
                              title="دقائق التأخير الصباحي وبصمة ناقصة"
                            >
                              تأخير: {item.lateMinutes} د
                            </span>
                          )}
                          {(item.earlyMinutes || 0) > 0 && (
                            <span className="text-orange-700 font-bold" title="دقائق الخروج المبكر">
                              خروج: {item.earlyMinutes} د
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>
                    <td className="p-3 text-center font-mono text-red-600 dir-ltr">
                      {rowDelayDed > 0 ? `-${formatCurrency(rowDelayDed)}` : '-'}
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-purple-700">
                      {item.overtimeHours > 0 ? `${item.overtimeHours} س` : '-'}
                    </td>
                    <td className="p-3 text-center font-mono font-bold text-purple-700 dir-ltr">
                      {item.overtimeAmount > 0 ? `+${formatCurrency(item.overtimeAmount)}` : '-'}
                    </td>

                    {/* Bonuses & Allowances */}
                    <td className="p-3 text-center font-mono text-emerald-700 dir-ltr bg-emerald-50/20">
                      {totalRowAdditions > 0 ? (
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="font-bold">+{formatCurrency(totalRowAdditions)}</span>
                          <div className="flex items-center gap-1 text-[10px] text-emerald-800">
                            {rowBonuses > 0 && <span>مكافأة: {rowBonuses}</span>}
                            {rowBonuses > 0 && rowAllowances > 0 && <span>|</span>}
                            {rowAllowances > 0 && <span>بدل: {rowAllowances}</span>}
                          </div>
                        </div>
                      ) : (
                        '-'
                      )}
                    </td>

                    {/* Advances & Deductions */}
                    <td className="p-3 text-center font-mono text-red-600 dir-ltr bg-red-50/20">
                      {totalRowAdvAndDed > 0 ? (
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="font-bold">-{formatCurrency(totalRowAdvAndDed)}</span>
                          <div className="flex items-center gap-1 text-[10px] text-red-700">
                            {rowAdvances > 0 && <span>سلفة: {rowAdvances}</span>}
                            {rowAdvances > 0 && rowDeductions > 0 && <span>|</span>}
                            {rowDeductions > 0 && <span>جزاء: {rowDeductions}</span>}
                          </div>
                        </div>
                      ) : (
                        '-'
                      )}
                    </td>

                    {/* Net Payout */}
                    <td className="p-3 text-center font-black font-mono text-sm text-blue-900 bg-blue-50/50 dir-ltr">
                      {item.isSettledOffCycle ? (
                        <div className="flex flex-col items-center">
                          <span className="font-black font-mono text-xs text-amber-900 dir-ltr">0.00 د.ل</span>
                          <span
                            className="text-[9px] font-sans font-bold text-amber-700 bg-amber-100/70 border border-amber-300 px-1.5 py-0.5 rounded mt-0.5 cursor-help"
                            title={`تمت تسوية وصرف مستحقات الموظف بالكامل بموجب المخالصة رقم (${item.settlementId}) بتاريخ ${item.settlementDate}`}
                          >
                            صُرف بمخالصة ({formatCurrency(item.settlementAmountPaid || item.netSalary)})
                          </span>
                        </div>
                      ) : (
                        <span>{formatCurrency(item.netSalary)} د.ل</span>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="p-3 text-center">
                      <div className="flex items-center justify-center gap-1">
                        <button
                          onClick={() => onInspectItem(item)}
                          className="p-1.5 hover:bg-blue-50 text-slate-400 hover:text-blue-600 rounded-lg transition-colors"
                          title="عرض تفاصيل وكشف حساب الموظف لهذا الشهر"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {item.isSettledOffCycle && (
                          <button
                            onClick={() => {
                              const found = settlements.find((s) => s.id === item.settlementId);
                              if (found) onPrintSettlement(found);
                              else toast.error('تعذر العثور على سجل المخالصة');
                            }}
                            className="p-1.5 hover:bg-amber-50 text-amber-700 rounded-lg transition-colors"
                            title="طباعة وثيقة المخالصة الرسمية وإبراء الذمة"
                          >
                            <FileCheck className="w-4 h-4" />
                          </button>
                        )}
                        {hasPrintPermission && (
                          <button
                            onClick={() => onPrintPayslips([item])}
                            className="p-1.5 hover:bg-emerald-50 text-slate-400 hover:text-emerald-700 rounded-lg transition-colors"
                            title="طباعة ورقة قسيمة الراتب المنفصلة مع كشف الحضور لهذا الموظف"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}

              {filteredItems.length === 0 && (
                <tr>
                  <td colSpan={15} className="p-8 text-center text-slate-400">
                    لا توجد بيانات موظفين تطابق البحث.
                  </td>
                </tr>
              )}
            </tbody>

            {filteredItems.length > 0 && (
              <tfoot className="bg-slate-100 font-bold border-t-2 border-slate-300 text-slate-900">
                <tr>
                  <td colSpan={4} className="p-3 text-start">
                    الإجمالي العام:
                  </td>
                  <td className="p-3 text-center font-mono dir-ltr">
                    {formatCurrency(totals.totalBase)}
                  </td>
                  <td colSpan={3}></td>
                  <td className="p-3 text-center font-mono text-red-600 dir-ltr">
                    -{formatCurrency(totals.totalDelayDeductions)}
                  </td>
                  <td></td>
                  <td className="p-3 text-center font-mono text-purple-700 dir-ltr">
                    +{formatCurrency(totals.totalOvertime)}
                  </td>
                  <td className="p-3 text-center font-mono text-emerald-700 dir-ltr">
                    +{formatCurrency(totals.totalAdditions)}
                  </td>
                  <td className="p-3 text-center font-mono text-red-600 dir-ltr">
                    -{formatCurrency(totals.totalAdvAndDed)}
                  </td>
                  <td className="p-3 text-center font-black text-sm text-blue-900 bg-blue-100/60 dir-ltr">
                    <div>{formatCurrency(totals.totalPayableCurrent)} د.ل</div>
                    {totals.totalSettledOffCyclePaid > 0 && (
                      <div
                        className="text-[10px] text-amber-800 font-normal mt-0.5"
                        title="مبالغ صُرفت مسبقاً بموجب مخالصات نهاية خدمة"
                      >
                        (+{formatCurrency(totals.totalSettledOffCyclePaid)} صُرف بمخالصات)
                      </div>
                    )}
                  </td>
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>
    </div>
  );
};
