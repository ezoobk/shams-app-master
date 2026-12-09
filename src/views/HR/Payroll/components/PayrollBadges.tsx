import React from 'react';
import { UserX } from 'lucide-react';
import type { HRPayrollItem } from '../../../../types';
import { Badge } from '../../../../components/ui/Badge';

/** "Settled by end-of-service" flag next to an employee's name. */
export const SettledBadge: React.FC = () => (
  <Badge tone="warning">
    <UserX className="h-3 w-3" aria-hidden />
    مُصفى بمخالصة
  </Badge>
);

export const SalaryTypeBadge: React.FC<{ salaryType: HRPayrollItem['salaryType'] }> = ({ salaryType }) => (
  <Badge tone={salaryType === 'daily' ? 'warning' : 'info'}>{salaryType === 'daily' ? 'يومية' : 'شهري'}</Badge>
);

/** Badge number (or "no fingerprint") plus the extra meta items, separated by dots. */
export const PayrollEmployeeMeta: React.FC<{ item: HRPayrollItem; extra: React.ReactNode[] }> = ({ item, extra }) => (
  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
    {item.badgeNumber && item.badgeNumber !== item.employeeId ? (
      <>
        <span dir="ltr" className="font-mono tabular-nums">
          #{item.badgeNumber}
        </span>
        {item.attendanceMode === 'overtime_only' && <Badge tone="warning">إضافي فقط</Badge>}
      </>
    ) : (
      <Badge tone="neutral">بدون بصمة</Badge>
    )}
    {extra.map((part, i) => (
      <React.Fragment key={i}>
        <span aria-hidden>•</span>
        <span>{part}</span>
      </React.Fragment>
    ))}
  </div>
);

/** Net payout, or the zero + "paid by settlement" note for an employee settled off-cycle. */
export const PayrollNet: React.FC<{ item: HRPayrollItem; amountText: (n: number) => string }> = ({
  item,
  amountText,
}) =>
  item.isSettledOffCycle ? (
    <span className="inline-flex flex-col items-center gap-0.5">
      <span dir="ltr" className="whitespace-nowrap font-mono text-xs font-black text-warning-ink">
        0.00 د.ل
      </span>
      <span
        className="cursor-help text-[10px] font-bold text-warning-ink"
        title={`تمت تسوية وصرف مستحقات الموظف بالكامل بموجب المخالصة رقم (${item.settlementId}) بتاريخ ${item.settlementDate}`}
      >
        صُرف بمخالصة ({amountText(item.settlementAmountPaid || item.netSalary)})
      </span>
    </span>
  ) : (
    <span dir="ltr" className="whitespace-nowrap font-mono font-black text-brand-ink">
      {amountText(item.netSalary)} د.ل
    </span>
  );
