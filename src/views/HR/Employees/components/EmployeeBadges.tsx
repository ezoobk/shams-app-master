import React from 'react';
import { Fingerprint, UserCheck } from 'lucide-react';
import type { HREmployee, HRShift } from '../../../../types';
import { Badge } from '../../../../components/ui/Badge';

/** Fingerprint code, or a "manual" marker for employees not linked to the device. */
export const EmployeeCodeBadge: React.FC<{ emp: HREmployee }> = ({ emp }) =>
  emp.isZkLinked !== false ? (
    <Badge tone="neutral" title="مربوط بجهاز البصمة">
      <Fingerprint className="h-3 w-3" aria-hidden />
      <span className="font-mono tabular-nums">#{emp.badgeNumber || emp.id}</span>
    </Badge>
  ) : (
    <Badge tone="info" title="غير مربوط بجهاز البصمة (دوام يدوي / معتمد)">
      <UserCheck className="h-3 w-3" aria-hidden />
      <span className="tabular-nums">{emp.badgeNumber ? `#${emp.badgeNumber}` : 'يدوي'}</span>
    </Badge>
  );

/** "No fingerprint" / "fingerprint for overtime only" markers next to the name. */
export const EmployeeAttendanceTag: React.FC<{ emp: HREmployee }> = ({ emp }) => {
  if (emp.isZkLinked === false) return <Badge tone="info">بدون بصمة</Badge>;
  if (emp.attendanceMode === 'overtime_only') {
    return (
      <Badge tone="warning" title="دوام رسمي معتمد تلقائياً - البصمة لاحتساب العمل الإضافي فقط">
        بصمة للإضافي فقط
      </Badge>
    );
  }
  return null;
};

export const SalaryTypeBadge: React.FC<{ emp: HREmployee }> = ({ emp }) =>
  emp.salaryType === 'daily' ? <Badge tone="warning">يومية</Badge> : <Badge tone="info">شهري</Badge>;

export const ActiveBadge: React.FC<{ emp: HREmployee }> = ({ emp }) =>
  emp.isActive !== false ? (
    <Badge tone="success" dot>
      نشط
    </Badge>
  ) : (
    <Badge tone="neutral" dot>
      متوقف
    </Badge>
  );

/** Shift name with its colour dot and hours. */
export const ShiftChip: React.FC<{ shift: HRShift }> = ({ shift }) => (
  <span
    className="inline-flex max-w-full items-center gap-1 rounded-control bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium text-ink"
    title={`${shift.name} (${shift.startTime} - ${shift.endTime})`}
  >
    <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: shift.color || '#2563eb' }} aria-hidden />
    <span className="truncate">{shift.name}</span>
    <span className="shrink-0 font-mono text-[10px] tabular-nums text-ink-muted">
      ({shift.startTime}-{shift.endTime})
    </span>
  </span>
);
