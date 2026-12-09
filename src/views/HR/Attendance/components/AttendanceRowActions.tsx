import React from 'react';
import { Eye, RotateCcw, UserCheck, UserX } from 'lucide-react';
import type { HRDayAttendanceAnalysis, HREmployee } from '../../../../types';
import { Button, IconButton } from '../../../../components/ui/Button';

interface AttendanceRowActionsProps {
  row: HRDayAttendanceAnalysis;
  canCreate: boolean;
  hasManualLogs: boolean;
  onQuickToggle: (emp: HREmployee, currentStatus: string) => void;
  onResetManualDay: (emp: HREmployee) => void;
  onViewDetails: (empId: string) => void;
  variant?: 'table' | 'card';
}

const DANGER = 'text-danger-ink hover:bg-danger-soft hover:text-danger-ink';
const SUCCESS = 'text-success-ink hover:bg-success-soft hover:text-success-ink';

/** Permission-gated quick attendance actions, shared by the table (icons) and cards (labelled buttons). */
export const AttendanceRowActions: React.FC<AttendanceRowActionsProps> = ({
  row,
  canCreate,
  hasManualLogs,
  onQuickToggle,
  onResetManualDay,
  onViewDetails,
  variant = 'table',
}) => {
  const emp = row.employee;
  const absent = row.status === 'absent';
  const toggle = {
    icon: absent ? UserCheck : UserX,
    label: absent ? 'حضور يدوي' : 'تسجيل غياب',
    a11y: absent ? `تسجيل حضور ${emp.name} اليوم (يدوي)` : `تسجيل غياب ${emp.name} اليوم (يدوي)`,
    tone: absent ? SUCCESS : DANGER,
    onClick: () => onQuickToggle(emp, absent ? 'absent' : 'present'),
  };
  const resetA11y = `إعادة ضبط يوم ${emp.name} إلى الوضع الافتراضي (إلغاء التعديل اليدوي)`;
  const detailsA11y = `سجل بصمات ${emp.name} وتعبئة الأوقات المطلوبة`;

  if (variant === 'card') {
    return (
      <div className="flex items-center flex-wrap gap-2">
        {canCreate && (
          <Button variant="secondary" size="sm" icon={toggle.icon} onClick={toggle.onClick} aria-label={toggle.a11y} className={toggle.tone}>
            {toggle.label}
          </Button>
        )}
        {canCreate && hasManualLogs && (
          <Button variant="ghost" size="sm" icon={RotateCcw} onClick={() => onResetManualDay(emp)} aria-label={resetA11y}>
            إعادة ضبط
          </Button>
        )}
        <Button variant="soft" size="sm" icon={Eye} onClick={() => onViewDetails(emp.id)} aria-label={detailsA11y} className="ms-auto">
          البصمات
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-center gap-1">
      {canCreate && <IconButton icon={toggle.icon} size="sm" label={toggle.a11y} onClick={toggle.onClick} className={toggle.tone} />}
      {canCreate && hasManualLogs && <IconButton icon={RotateCcw} size="sm" label={resetA11y} onClick={() => onResetManualDay(emp)} />}
      <IconButton icon={Eye} size="sm" variant="soft" label={detailsA11y} onClick={() => onViewDetails(emp.id)} />
    </div>
  );
};
