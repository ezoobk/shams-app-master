import React from 'react';
import { Eye, FileCheck, Printer, Users } from 'lucide-react';
import type { HREndOfServiceSettlement, HRPayrollItem } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { useToast } from '../../../../context/ToastContext';
import type { PayrollTotals } from '../types';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { PayrollEmployeeMeta, PayrollNet, SalaryTypeBadge, SettledBadge } from './PayrollBadges';

interface PayrollCardsGridProps {
  filteredItems: HRPayrollItem[];
  totals: PayrollTotals;
  settlements: HREndOfServiceSettlement[];
  hasPrintPermission: boolean;
  onInspectItem: (item: HRPayrollItem) => void;
  onPrintSettlement: (settlement: HREndOfServiceSettlement) => void;
  onPrintPayslips: (items?: HRPayrollItem[]) => void;
}

const NUM = 'font-mono tabular-nums';

const MoneyTile: React.FC<{
  label: string;
  value: React.ReactNode;
  tone?: 'ink' | 'info' | 'success' | 'danger';
  note?: React.ReactNode;
}> = ({ label, value, tone = 'ink', note }) => {
  const toneClass = { ink: 'text-ink', info: 'text-info-ink', success: 'text-success-ink', danger: 'text-danger-ink' }[
    tone
  ];
  return (
    <div className="rounded-control bg-surface-muted p-2">
      <div className="text-[10px] text-ink-muted">{label}</div>
      <div dir="ltr" className={`mt-0.5 text-end font-bold ${NUM} ${toneClass}`}>
        {value}
      </div>
      {note && <div className={`mt-0.5 text-[10px] ${toneClass}`}>{note}</div>}
    </div>
  );
};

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
    return <EmptyState icon={Users} title="لا توجد بيانات موظفين تطابق البحث." />;
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {filteredItems.map((item, idx) => {
          const rowBonuses = item.bonuses || 0;
          const rowAllowances = item.allowances || 0;
          const totalRowAdditions = rowBonuses + rowAllowances;

          const rowAdvances = item.advances || 0;
          const rowDeductions = item.deductions || 0;
          const totalRowAdvAndDed = rowAdvances + rowDeductions;

          const rowDelayDed = item.delayDeduction ?? (item.lateDeduction || 0) + (item.earlyDeduction || 0);

          return (
            <Card as="article" key={item.employeeId} className="flex flex-col justify-between gap-3 !p-4">
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={`text-[11px] font-bold text-ink-muted ${NUM}`}>#{idx + 1}</span>
                      <h4 className="break-words text-sm font-bold text-ink sm:text-base">{item.employeeName}</h4>
                      {item.isSettledOffCycle && <SettledBadge />}
                    </div>
                    <PayrollEmployeeMeta item={item} extra={[item.deptName, item.jobTitle]} />
                  </div>
                  <SalaryTypeBadge salaryType={item.salaryType} />
                </div>

                <div className="grid grid-cols-3 divide-x divide-border-subtle rounded-control bg-surface-muted p-2.5 text-center text-xs">
                  <div>
                    <div className="text-[10px] text-ink-muted">الحضور</div>
                    <div dir="ltr" className={`mt-0.5 font-bold text-success-ink ${NUM}`}>
                      {item.actualWorkDays} / {item.expectedDays}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-ink-muted">الغياب</div>
                    <div className={`mt-0.5 font-bold ${NUM}`}>
                      {item.absentDays > 0 ? (
                        <span className="rounded bg-danger-soft px-1.5 py-0.5 text-danger-ink">{item.absentDays}</span>
                      ) : (
                        <span className="text-ink-muted">0</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] text-ink-muted">الإضافي</div>
                    <div className="mt-0.5 font-bold text-info-ink">
                      {item.overtimeHours > 0 ? `${item.overtimeHours} س` : '-'}
                    </div>
                  </div>
                </div>

                {((item.lateMinutes || 0) > 0 || (item.earlyMinutes || 0) > 0) && (
                  <div className="flex flex-wrap items-center justify-center gap-2 rounded-control bg-warning-soft px-2.5 py-1.5 text-[11px] font-bold text-warning-ink">
                    {(item.lateMinutes || 0) > 0 && <span>تأخير: {item.lateMinutes} د</span>}
                    {(item.earlyMinutes || 0) > 0 && <span>خروج: {item.earlyMinutes} د</span>}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <MoneyTile label="الأساسي / اليومية" value={formatCurrency(item.baseSalaryOrRate)} />
                  <MoneyTile
                    label="قيمة الإضافي (+)"
                    tone="info"
                    value={item.overtimeAmount > 0 ? `+${formatCurrency(item.overtimeAmount)}` : '-'}
                  />
                  <MoneyTile
                    label="مكافآت وبدلات (+)"
                    tone="success"
                    value={totalRowAdditions > 0 ? `+${formatCurrency(totalRowAdditions)}` : '-'}
                    note={
                      totalRowAdditions > 0 && (
                        <>
                          {rowBonuses > 0 && `مكافأة: ${rowBonuses}`}
                          {rowBonuses > 0 && rowAllowances > 0 && ' | '}
                          {rowAllowances > 0 && `بدل: ${rowAllowances}`}
                        </>
                      )
                    }
                  />
                  <MoneyTile
                    label="خصم تأخير + سلفيات (-)"
                    tone="danger"
                    value={
                      rowDelayDed + totalRowAdvAndDed > 0 ? `-${formatCurrency(rowDelayDed + totalRowAdvAndDed)}` : '-'
                    }
                    note={
                      (rowDelayDed > 0 || rowAdvances > 0 || rowDeductions > 0) && (
                        <>
                          {rowDelayDed > 0 && `تأخير: ${formatCurrency(rowDelayDed)} `}
                          {rowAdvances > 0 && `سلفة: ${rowAdvances} `}
                          {rowDeductions > 0 && `جزاء: ${rowDeductions}`}
                        </>
                      )
                    }
                  />
                </div>

                <div className="flex items-center justify-between gap-2 rounded-control bg-brand-soft px-3 py-2">
                  <span className="text-xs font-bold text-brand-ink">صافي المستحق</span>
                  <span className="text-sm">
                    <PayrollNet item={item} amountText={formatCurrency} />
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border-subtle pt-2">
                <Button
                  variant="ghost"
                  size="sm"
                  icon={Eye}
                  onClick={() => onInspectItem(item)}
                  title="عرض تفاصيل وكشف حساب الموظف لهذا الشهر"
                >
                  التفاصيل
                </Button>
                {item.isSettledOffCycle && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={FileCheck}
                    onClick={() => {
                      const found = settlements.find(s => s.id === item.settlementId);
                      if (found) onPrintSettlement(found);
                      else toast.error('تعذر العثور على سجل المخالصة');
                    }}
                    title="طباعة وثيقة المخالصة الرسمية وإبراء الذمة"
                  >
                    المخالصة
                  </Button>
                )}
                {hasPrintPermission && (
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={Printer}
                    onClick={() => onPrintPayslips([item])}
                    title="طباعة ورقة قسيمة الراتب المنفصلة مع كشف الحضور لهذا الموظف"
                  >
                    قسيمة
                  </Button>
                )}
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="space-y-2 bg-surface-muted text-xs font-bold text-ink">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-2">
          <span className="text-sm font-black">الإجمالي العام ({filteredItems.length} موظف)</span>
          <div className="text-end">
            <span dir="ltr" className={`text-base font-black text-brand-ink ${NUM}`}>
              {formatCurrency(totals.totalPayableCurrent)} د.ل
            </span>
            {totals.totalSettledOffCyclePaid > 0 && (
              <div className="text-[10px] font-normal text-warning-ink">
                (+{formatCurrency(totals.totalSettledOffCyclePaid)} صُرف بمخالصات)
              </div>
            )}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 text-[11px] sm:grid-cols-5">
          <div>الأساسي: {formatCurrency(totals.totalBase)}</div>
          <div className="text-danger-ink">خصم تأخير: -{formatCurrency(totals.totalDelayDeductions)}</div>
          <div className="text-info-ink">الإضافي: +{formatCurrency(totals.totalOvertime)}</div>
          <div className="text-success-ink">مكافآت/بدلات: +{formatCurrency(totals.totalAdditions)}</div>
          <div className="text-danger-ink">سلفيات/جزاء: -{formatCurrency(totals.totalAdvAndDed)}</div>
        </div>
      </Card>
    </div>
  );
};
