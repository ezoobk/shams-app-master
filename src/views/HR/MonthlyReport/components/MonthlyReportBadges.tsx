import React from 'react';
import type { HREmployee } from '../../../../types';
import { Badge } from '../../../../components/ui/Badge';

/** Fingerprint link (or the lack of one) plus the salary basis, under an employee's name. */
export const ReportEmployeeMeta: React.FC<{ employee: HREmployee }> = ({ employee }) => (
  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-ink-muted">
    {employee.isZkLinked === false ? (
      <Badge tone="neutral">بدون بصمة (معتمد)</Badge>
    ) : employee.attendanceMode === 'overtime_only' ? (
      <Badge tone="warning">
        بصمة <span dir="ltr" className="font-mono tabular-nums">#{employee.badgeNumber}</span> (إضافي فقط)
      </Badge>
    ) : (
      <span dir="ltr" className="font-mono tabular-nums">
        #{employee.badgeNumber}
      </span>
    )}
    <span aria-hidden>•</span>
    <span>{employee.salaryType === 'daily' ? 'يومية' : 'راتب شهري'}</span>
  </div>
);

/** Late / early minutes, stacked; a dash when there are none. */
export const LateEarly: React.FC<{ late?: number; early?: number }> = ({ late = 0, early = 0 }) =>
  late > 0 || early > 0 ? (
    <span className="flex flex-col items-center gap-0.5 font-bold text-warning-ink">
      {late > 0 && <span title="دقائق التأخير الصباحي">تأخير: {late} د</span>}
      {early > 0 && <span title="دقائق الخروج المبكر">خروج: {early} د</span>}
    </span>
  ) : (
    <span className="text-ink-muted/60">-</span>
  );

export const AbsentDays: React.FC<{ days: number }> = ({ days }) =>
  days > 0 ? (
    <span className="whitespace-nowrap rounded bg-danger-soft px-1.5 py-0.5 text-danger-ink">{days} يوم</span>
  ) : (
    <span className="text-ink-muted/60">0</span>
  );
