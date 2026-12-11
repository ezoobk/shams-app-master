import React from 'react';
import { Edit2, Trash2, UserCheck, UserSearch } from 'lucide-react';
import type { HREmployee, HRShift } from '../../../../types';
import { Card } from '../../../../components/ui/Card';
import { Button, IconButton } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { ActiveBadge, EmployeeAttendanceTag, SalaryTypeBadge, ShiftChip } from './EmployeeBadges';
import { overtimeText, salaryText } from '../utils/employeesHelpers';

interface EmployeesCardsGridProps {
  employees: HREmployee[];
  selectedIds: string[];
  getEmployeeShifts: (emp: HREmployee) => HRShift[];
  canEdit: boolean;
  canDelete: boolean;
  onToggleSelectOne: (id: string) => void;
  onEdit: (emp: HREmployee) => void;
  onDelete: (emp: HREmployee) => void;
}

/** Cards grid carrying every Employee Table field and action. */
export const EmployeesCardsGrid: React.FC<EmployeesCardsGridProps> = ({
  employees,
  selectedIds,
  getEmployeeShifts,
  canEdit,
  canDelete,
  onToggleSelectOne,
  onEdit,
  onDelete,
}) => {
  if (employees.length === 0) {
    return (
      <EmptyState icon={UserSearch} title="لا يوجد موظفون" description="لا يوجد موظفون مطابقون لشروط البحث." />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {employees.map(emp => {
        const empShifts = getEmployeeShifts(emp);
        const isSelected = selectedIds.includes(emp.id);

        return (
          <Card
            as="article"
            key={emp.id}
            className={`flex flex-col justify-between gap-3 ${isSelected ? 'border-brand-primary ring-1 ring-brand-primary' : ''}`}
          >
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex min-w-0 items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => onToggleSelectOne(emp.id)}
                  aria-label={`تحديد ${emp.name}`}
                  className="mt-3 h-4 w-4 shrink-0 cursor-pointer rounded border-border-strong accent-brand-primary"
                />
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-control font-mono text-xs font-bold tabular-nums ${
                    emp.isZkLinked !== false ? 'bg-surface-muted text-ink' : 'bg-info-soft text-info-ink'
                  }`}
                >
                  {emp.isZkLinked !== false ? emp.badgeNumber || emp.id : <UserCheck className="h-5 w-5" aria-hidden />}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <h4 className="break-words text-sm font-bold text-ink sm:text-base">{emp.name}</h4>
                    <EmployeeAttendanceTag emp={emp} />
                  </div>
                  <div className="mt-0.5 text-xs text-ink-muted">
                    {emp.jobTitle || 'موظف'} • {emp.deptName || 'عام'}
                  </div>
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <SalaryTypeBadge emp={emp} />
                <ActiveBadge emp={emp} />
              </div>
            </div>

            <dl className="space-y-2 border-t border-border-subtle pt-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <dt className="shrink-0 text-ink-muted">الورديات المقررة:</dt>
                <dd className="flex min-w-0 flex-col items-end gap-1">
                  {empShifts.map((s, sIdx) => (
                    <ShiftChip key={sIdx} shift={s} />
                  ))}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-muted">الراتب الأساسي / اليومية:</dt>
                <dd className="font-mono font-black tabular-nums text-ink">{salaryText(emp)}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-muted">سعر ساعة الإضافي:</dt>
                {overtimeText(emp) ? (
                  <dd className="font-mono font-bold tabular-nums text-brand-ink">{overtimeText(emp)}</dd>
                ) : (
                  <dd className="text-ink-muted">القاعدة العامة</dd>
                )}
              </div>
              {emp.phone && (
                <div className="flex items-center justify-between gap-2">
                  <dt className="text-ink-muted">الهاتف:</dt>
                  <dd className="font-mono tabular-nums text-ink">{emp.phone}</dd>
                </div>
              )}
            </dl>

            {(canEdit || canDelete) && (
              <div className="flex items-center justify-end gap-2 border-t border-border-subtle pt-3">
                {canEdit && (
                  <Button size="sm" variant="secondary" icon={Edit2} onClick={() => onEdit(emp)}>
                    تعديل
                  </Button>
                )}
                {canDelete && (
                  <IconButton
                    icon={Trash2}
                    size="sm"
                    label={`حذف ${emp.name}`}
                    className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                    onClick={() => onDelete(emp)}
                  />
                )}
              </div>
            )}
          </Card>
        );
      })}
    </div>
  );
};
