import React from 'react';
import { Eye, FileCheck, Printer } from 'lucide-react';
import type { HRPayrollItem, HREndOfServiceSettlement } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import type { PayrollTotals } from '../types';
import { useToast } from '../../../../context/ToastContext';
import { Card } from '../../../../components/ui/Card';
import { IconButton } from '../../../../components/ui/Button';
import { PayrollEmployeeMeta, PayrollNet, SalaryTypeBadge, SettledBadge } from './PayrollBadges';

export interface PayrollTableProps {
  filteredItems: HRPayrollItem[];
  totals: PayrollTotals;
  settlements: HREndOfServiceSettlement[];
  hasPrintPermission: boolean;
  onInspectItem: (item: HRPayrollItem) => void;
  onPrintSettlement: (settlement: HREndOfServiceSettlement) => void;
  onPrintPayslips: (items?: HRPayrollItem[]) => void;
}

const TH = 'px-2 py-3 font-semibold';
const TD = 'px-2 py-3';
const NUM = 'font-mono tabular-nums';
const Dash = () => <span className="text-ink-muted/60">-</span>;

export const PayrollTable: React.FC<PayrollTableProps> = ({
  filteredItems,
  totals,
  settlements,
  hasPrintPermission,
  onInspectItem,
  onPrintSettlement,
  onPrintPayslips,
}) => {
  const toast = useToast();
  return (
    <Card flush>
      <div className="relative w-full overflow-x-auto">
        <table className="w-full text-start text-xs">
          <thead className="border-b border-border-subtle bg-surface-muted text-ink-muted">
            <tr>
              <th scope="col" className={`${TH} w-8 text-center`}>
                #
              </th>
              <th scope="col" className={`${TH} text-start`}>
                الموظف
              </th>
              <th scope="col" className={`${TH} text-start`}>
                القسم
              </th>
              <th scope="col" className={`${TH} text-center`}>
                نظام الراتب
              </th>
              <th scope="col" className={`${TH} text-center`}>
                الأساسي / اليومية
              </th>
              <th scope="col" className={`${TH} text-center`}>
                أيام الحضور
              </th>
              <th scope="col" className={`${TH} text-center`}>
                الغياب
              </th>
              <th scope="col" className={`${TH} text-center`}>
                التأخير والخروج
              </th>
              <th scope="col" className={`${TH} text-center`}>
                خصم التأخير
              </th>
              <th scope="col" className={`${TH} text-center`}>
                الإضافي
              </th>
              <th scope="col" className={`${TH} text-center`}>
                قيمة الإضافي
              </th>
              <th scope="col" className={`${TH} text-center text-success-ink`}>
                مكافآت وبدلات (+)
              </th>
              <th scope="col" className={`${TH} text-center text-danger-ink`}>
                سلفيات وخصم (-)
              </th>
              <th scope="col" className={`${TH} bg-brand-soft text-center font-bold text-brand-ink`}>
                صافي المستحق
              </th>
              <th scope="col" className={`${TH} text-center`}>
                <span className="sr-only">الإجراءات</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {filteredItems.map((item, idx) => {
              const rowBonuses = item.bonuses || 0;
              const rowAllowances = item.allowances || 0;
              const totalRowAdditions = rowBonuses + rowAllowances;

              const rowAdvances = item.advances || 0;
              const rowDeductions = item.deductions || 0;
              const totalRowAdvAndDed = rowAdvances + rowDeductions;

              const rowDelayDed = item.delayDeduction ?? (item.lateDeduction || 0) + (item.earlyDeduction || 0);

              return (
                <tr key={item.employeeId} className="transition-colors hover:bg-surface-muted/60">
                  <td className={`${TD} ${NUM} text-center text-ink-muted`}>{idx + 1}</td>
                  <td className={TD}>
                    <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-ink">
                      {item.employeeName}
                      {item.isSettledOffCycle && <SettledBadge />}
                    </div>
                    <PayrollEmployeeMeta item={item} extra={[item.jobTitle]} />
                  </td>
                  <td className={`${TD} text-ink`}>{item.deptName}</td>
                  <td className={`${TD} text-center`}>
                    <SalaryTypeBadge salaryType={item.salaryType} />
                  </td>
                  <td dir="ltr" className={`${TD} ${NUM} text-center font-bold text-ink`}>
                    {formatCurrency(item.baseSalaryOrRate)}
                  </td>
                  <td dir="ltr" className={`${TD} ${NUM} text-center font-bold text-success-ink`}>
                    {item.actualWorkDays} / {item.expectedDays}
                  </td>
                  <td className={`${TD} ${NUM} text-center font-bold`}>
                    {item.absentDays > 0 ? (
                      <span className="rounded bg-danger-soft px-1.5 py-0.5 text-danger-ink">{item.absentDays}</span>
                    ) : (
                      <span className="text-ink-muted/60">0</span>
                    )}
                  </td>
                  <td className={`${TD} text-center`}>
                    {(item.lateMinutes || 0) > 0 || (item.earlyMinutes || 0) > 0 ? (
                      <div className="flex flex-col items-center gap-0.5 font-bold text-warning-ink">
                        {(item.lateMinutes || 0) > 0 && (
                          <span title="دقائق التأخير الصباحي وبصمة ناقصة">تأخير: {item.lateMinutes} د</span>
                        )}
                        {(item.earlyMinutes || 0) > 0 && (
                          <span title="دقائق الخروج المبكر">خروج: {item.earlyMinutes} د</span>
                        )}
                      </div>
                    ) : (
                      <Dash />
                    )}
                  </td>
                  <td dir="ltr" className={`${TD} ${NUM} text-center text-danger-ink`}>
                    {rowDelayDed > 0 ? `-${formatCurrency(rowDelayDed)}` : <Dash />}
                  </td>
                  <td className={`${TD} text-center font-bold text-info-ink`}>
                    {item.overtimeHours > 0 ? `${item.overtimeHours} س` : <Dash />}
                  </td>
                  <td dir="ltr" className={`${TD} ${NUM} text-center font-bold text-info-ink`}>
                    {item.overtimeAmount > 0 ? `+${formatCurrency(item.overtimeAmount)}` : <Dash />}
                  </td>

                  <td className={`${TD} text-center text-success-ink`}>
                    {totalRowAdditions > 0 ? (
                      <div className="flex flex-col items-center gap-0.5">
                        <span dir="ltr" className={`${NUM} font-bold`}>
                          +{formatCurrency(totalRowAdditions)}
                        </span>
                        <div className="flex items-center gap-1 text-[10px]">
                          {rowBonuses > 0 && <span>مكافأة: {rowBonuses}</span>}
                          {rowBonuses > 0 && rowAllowances > 0 && <span aria-hidden>|</span>}
                          {rowAllowances > 0 && <span>بدل: {rowAllowances}</span>}
                        </div>
                      </div>
                    ) : (
                      <Dash />
                    )}
                  </td>

                  <td className={`${TD} text-center text-danger-ink`}>
                    {totalRowAdvAndDed > 0 ? (
                      <div className="flex flex-col items-center gap-0.5">
                        <span dir="ltr" className={`${NUM} font-bold`}>
                          -{formatCurrency(totalRowAdvAndDed)}
                        </span>
                        <div className="flex items-center gap-1 text-[10px]">
                          {rowAdvances > 0 && <span>سلفة: {rowAdvances}</span>}
                          {rowAdvances > 0 && rowDeductions > 0 && <span aria-hidden>|</span>}
                          {rowDeductions > 0 && <span>جزاء: {rowDeductions}</span>}
                        </div>
                      </div>
                    ) : (
                      <Dash />
                    )}
                  </td>

                  <td className={`${TD} bg-brand-soft/50 text-center text-sm`}>
                    <PayrollNet item={item} amountText={formatCurrency} />
                  </td>

                  <td className={TD}>
                    <div className="flex items-center justify-center gap-0.5">
                      <IconButton
                        icon={Eye}
                        size="sm"
                        label={`تفاصيل وكشف حساب ${item.employeeName} لهذا الشهر`}
                        onClick={() => onInspectItem(item)}
                      />
                      {item.isSettledOffCycle && (
                        <IconButton
                          icon={FileCheck}
                          size="sm"
                          label="طباعة وثيقة المخالصة الرسمية وإبراء الذمة"
                          className="text-warning-ink"
                          onClick={() => {
                            const found = settlements.find(s => s.id === item.settlementId);
                            if (found) onPrintSettlement(found);
                            else toast.error('تعذر العثور على سجل المخالصة');
                          }}
                        />
                      )}
                      {hasPrintPermission && (
                        <IconButton
                          icon={Printer}
                          size="sm"
                          label={`طباعة قسيمة راتب ${item.employeeName} مع كشف الحضور`}
                          onClick={() => onPrintPayslips([item])}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}

            {filteredItems.length === 0 && (
              <tr>
                <td colSpan={15} className="p-8 text-center text-sm text-ink-muted">
                  لا توجد بيانات موظفين تطابق البحث.
                </td>
              </tr>
            )}
          </tbody>

          {filteredItems.length > 0 && (
            <tfoot className="border-t-2 border-border-strong bg-surface-muted font-bold text-ink">
              <tr>
                <td colSpan={4} className={`${TD} text-start`}>
                  الإجمالي العام:
                </td>
                <td dir="ltr" className={`${TD} ${NUM} text-center`}>
                  {formatCurrency(totals.totalBase)}
                </td>
                <td colSpan={3}></td>
                <td dir="ltr" className={`${TD} ${NUM} text-center text-danger-ink`}>
                  -{formatCurrency(totals.totalDelayDeductions)}
                </td>
                <td></td>
                <td dir="ltr" className={`${TD} ${NUM} text-center text-info-ink`}>
                  +{formatCurrency(totals.totalOvertime)}
                </td>
                <td dir="ltr" className={`${TD} ${NUM} text-center text-success-ink`}>
                  +{formatCurrency(totals.totalAdditions)}
                </td>
                <td dir="ltr" className={`${TD} ${NUM} text-center text-danger-ink`}>
                  -{formatCurrency(totals.totalAdvAndDed)}
                </td>
                <td className={`${TD} bg-brand-soft text-center text-sm font-black text-brand-ink`}>
                  <div dir="ltr" className={`whitespace-nowrap ${NUM}`}>
                    {formatCurrency(totals.totalPayableCurrent)} د.ل
                  </div>
                  {totals.totalSettledOffCyclePaid > 0 && (
                    <div
                      className="mt-0.5 text-[10px] font-normal text-warning-ink"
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
    </Card>
  );
};
