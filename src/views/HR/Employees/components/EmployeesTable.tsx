import React from 'react';
import { Edit2, Trash2 } from 'lucide-react';
import type { HREmployee, HRShift } from '../../../../types';
import { Card } from '../../../../components/ui/Card';
import { IconButton } from '../../../../components/ui/Button';
import {
  ActiveBadge,
  EmployeeAttendanceTag,
  EmployeeCodeBadge,
  SalaryTypeBadge,
  ShiftChip,
} from './EmployeeBadges';
import { overtimeText, salaryText } from '../utils/employeesHelpers';

interface EmployeesTableProps {
  employees: HREmployee[];
  selectedIds: string[];
  getEmployeeShifts: (emp: HREmployee) => HRShift[];
  canEdit: boolean;
  canDelete: boolean;
  onToggleSelectAll: () => void;
  onToggleSelectOne: (id: string) => void;
  onEdit: (emp: HREmployee) => void;
  onDelete: (emp: HREmployee) => void;
}

const CHECKBOX = 'h-4 w-4 cursor-pointer rounded border-border-strong accent-brand-primary';

/** Desktop 11-column Employees directory table with multi-select checkboxes and full fields. */
export const EmployeesTable: React.FC<EmployeesTableProps> = ({
  employees,
  selectedIds,
  getEmployeeShifts,
  canEdit,
  canDelete,
  onToggleSelectAll,
  onToggleSelectOne,
  onEdit,
  onDelete,
}) => (
  <Card flush className="overflow-hidden">
    <div className="w-full overflow-x-auto">
      <table className="w-full text-start text-sm">
        <thead className="border-b border-border-subtle bg-surface-muted text-xs font-bold text-ink-muted">
          <tr>
            <th className="w-10 px-2 py-3 text-center">
              <input
                type="checkbox"
                checked={employees.length > 0 && selectedIds.length === employees.length}
                onChange={onToggleSelectAll}
                className={CHECKBOX}
                aria-label="تحديد الكل"
                title="تحديد الكل"
              />
            </th>
            <th className="px-2 py-3 text-center">كود</th>
            <th className="px-2 py-3 text-start">اسم الموظف</th>
            <th className="px-2 py-3 text-start">القسم</th>
            <th className="px-2 py-3 text-start">الوظيفة</th>
            <th className="px-2 py-3 text-start">الوردية</th>
            <th className="px-2 py-3 text-center">نظام الراتب</th>
            <th className="px-2 py-3 text-center">الراتب / اليومية</th>
            <th className="px-2 py-3 text-center">احتساب الإضافي</th>
            <th className="px-2 py-3 text-center">الحالة</th>
            <th className="w-24 px-2 py-3 text-center">الإجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {employees.map(emp => {
            const empShifts = getEmployeeShifts(emp);
            const isSelected = selectedIds.includes(emp.id);
            const ot = overtimeText(emp);
            return (
              <tr
                key={emp.id}
                className={`transition-colors ${isSelected ? 'bg-brand-soft/60' : 'hover:bg-surface-muted/60'}`}
              >
                <td className="px-2 py-3 text-center">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => onToggleSelectOne(emp.id)}
                    className={CHECKBOX}
                    aria-label={`تحديد ${emp.name}`}
                  />
                </td>
                <td className="px-2 py-3 text-center">
                  <EmployeeCodeBadge emp={emp} />
                </td>
                <td className="px-2 py-3">
                  <div className="flex flex-wrap items-center gap-1.5 font-bold text-ink">
                    <span>{emp.name}</span>
                    <EmployeeAttendanceTag emp={emp} />
                  </div>
                  {emp.phone && <div className="font-mono text-[11px] tabular-nums text-ink-muted">{emp.phone}</div>}
                </td>
                <td className="px-2 py-3 text-xs text-ink">{emp.deptName || 'عام'}</td>
                <td className="px-2 py-3 text-xs text-ink">{emp.jobTitle || 'موظف'}</td>
                <td className="px-2 py-3">
                  <div className="flex max-w-[220px] flex-wrap gap-1">
                    {empShifts.map((s, sIdx) => (
                      <ShiftChip key={sIdx} shift={s} />
                    ))}
                  </div>
                </td>
                <td className="px-2 py-3 text-center">
                  <SalaryTypeBadge emp={emp} />
                </td>
                <td className="whitespace-nowrap px-2 py-3 text-center font-mono font-bold tabular-nums text-ink">
                  {salaryText(emp)}
                </td>
                <td className="px-2 py-3 text-center text-xs">
                  {ot ? (
                    <span className="font-mono font-bold tabular-nums text-brand-ink">{ot}</span>
                  ) : (
                    <span className="text-ink-muted">القاعدة العامة</span>
                  )}
                </td>
                <td className="px-2 py-3 text-center">
                  <ActiveBadge emp={emp} />
                </td>
                <td className="px-2 py-3 text-center">
                  <div className="flex items-center justify-center gap-1">
                    {canEdit && (
                      <IconButton
                        icon={Edit2}
                        size="sm"
                        label={`تعديل بيانات ${emp.name} والراتب`}
                        onClick={() => onEdit(emp)}
                      />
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
                </td>
              </tr>
            );
          })}

          {employees.length === 0 && (
            <tr>
              <td colSpan={11} className="p-8 text-center text-sm text-ink-muted">
                لا يوجد موظفون مطابقون لشروط البحث.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </Card>
);
