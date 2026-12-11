import React from 'react';
import { UserCheck } from 'lucide-react';
import type { HREmployee } from '../../../../types';
import { Badge } from '../../../../components/ui/Badge';

/** Round avatar: badge number for linked employees, an icon for those without a fingerprint device. */
export const AttendanceAvatar: React.FC<{ emp: HREmployee; size?: 'sm' | 'md' }> = ({ emp, size = 'sm' }) => {
  const box = size === 'md' ? 'h-8 w-8' : 'h-7 w-7';
  if (emp.isZkLinked === false) {
    return (
      <span
        className={`${box} flex shrink-0 items-center justify-center rounded-full bg-info-soft text-info-ink`}
        title="موظف غير مربوط بجهاز البصمة"
      >
        <UserCheck className={size === 'md' ? 'h-4 w-4' : 'h-3.5 w-3.5'} aria-hidden />
      </span>
    );
  }
  return (
    <span
      className={`${box} flex shrink-0 items-center justify-center rounded-full bg-surface-muted font-mono text-xs font-bold tabular-nums text-ink`}
    >
      {emp.badgeNumber || emp.id}
    </span>
  );
};

/** "No fingerprint" / "overtime only" markers shown next to the employee name. */
export const AttendanceEmployeeTags: React.FC<{ emp: HREmployee }> = ({ emp }) => {
  if (emp.isZkLinked === false) return <Badge tone="info">بدون بصمة</Badge>;
  if (emp.attendanceMode === 'overtime_only') {
    return (
      <Badge tone="warning" title="دوام رسمي معتمد - البصمة لاحتساب الإضافي فقط">
        إضافي فقط
      </Badge>
    );
  }
  return null;
};

/** Overtime hours pill, or a muted dash. */
export const AttendanceOvertime: React.FC<{ hours: number }> = ({ hours }) =>
  hours > 0 ? (
    <Badge tone="brand">
      <span className="font-mono tabular-nums">+{hours} س</span>
    </Badge>
  ) : (
    <span className="text-ink-muted">-</span>
  );
