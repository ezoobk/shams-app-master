import React from 'react';
import { DollarSign } from 'lucide-react';
import type { HREmployee, HROvertimeMode } from '../../../../types';
import { Field, Input, Select } from '../../../../components/ui/Field';
import { ChoiceCard } from './ChoiceCard';

interface EmployeeSalarySectionProps {
  editingEmp: HREmployee;
  onChange: (next: HREmployee) => void;
}

/** Salary type (monthly/daily), base pay rate, and overtime rule configuration inside EmployeeFormModal. */
export const EmployeeSalarySection: React.FC<EmployeeSalarySectionProps> = ({ editingEmp, onChange }) => (
  <fieldset className="space-y-4 rounded-card border border-border-subtle p-3.5 sm:p-4">
    <legend className="flex items-center gap-2 px-1 text-sm font-bold text-ink">
      <DollarSign className="h-4 w-4 text-success-ink" aria-hidden />
      <span>إعدادات نظام الأجر والراتب</span>
    </legend>

    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <ChoiceCard
        name="modalSalaryType"
        checked={editingEmp.salaryType === 'monthly'}
        onSelect={() =>
          onChange({
            ...editingEmp,
            salaryType: 'monthly',
            attendanceMode: editingEmp.isZkLinked === false ? 'auto_present' : editingEmp.attendanceMode,
          })
        }
        title="راتب شهري ثابت (الافتراضي)"
        description="يُصرف مرتب شهري ثابت مع خصم أيام الغياب ودقائق التأخير"
      />
      <ChoiceCard
        name="modalSalaryType"
        checked={editingEmp.salaryType === 'daily'}
        onSelect={() =>
          onChange({
            ...editingEmp,
            salaryType: 'daily',
            attendanceMode: editingEmp.isZkLinked === false ? 'manual' : editingEmp.attendanceMode,
          })
        }
        title="نظام اليومية"
        description="يُحسب الراتب بضرب اليومية في عدد أيام الحضور الفعلية"
      />
    </div>

    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {editingEmp.salaryType === 'monthly' ? (
        <Field label="قيمة الراتب الشهري الأساسي (د.ل)" required>
          {({ id }) => (
            <Input
              id={id}
              type="number"
              value={editingEmp.basicSalary || ''}
              onChange={e => onChange({ ...editingEmp, basicSalary: Number(e.target.value) })}
              placeholder="0.00"
              dir="ltr"
              className="text-start font-mono text-base font-bold tabular-nums"
            />
          )}
        </Field>
      ) : (
        <Field label="أجر اليومية الواحدة (د.ل)" required>
          {({ id }) => (
            <Input
              id={id}
              type="number"
              value={editingEmp.dailyRate || ''}
              onChange={e => onChange({ ...editingEmp, dailyRate: Number(e.target.value) })}
              placeholder="0.00"
              dir="ltr"
              className="text-start font-mono text-base font-bold tabular-nums"
            />
          )}
        </Field>
      )}

      <div className="space-y-2">
        <Field label="طريقة احتساب أجر الساعات الإضافية">
          {({ id }) => (
            <Select
              id={id}
              value={editingEmp.overtimeMode || 'general'}
              onChange={e => onChange({ ...editingEmp, overtimeMode: e.target.value as HROvertimeMode })}
            >
              <option value="general">حسب القاعدة العامة للمنشأة</option>
              <option value="percent">نسبة مئوية مخصصة من أجر ساعة الموظف</option>
              <option value="fixed">مبلغ مالي ثابت لكل ساعة إضافي</option>
            </Select>
          )}
        </Field>

        {editingEmp.overtimeMode === 'percent' && (
          <div className="flex items-center gap-2">
            <Input
              type="number"
              aria-label="نسبة الإضافي"
              value={editingEmp.overtimePercent || 125}
              onChange={e => onChange({ ...editingEmp, overtimePercent: Number(e.target.value) })}
              className="w-24 text-center font-mono font-bold tabular-nums"
            />
            <span className="text-xs text-ink-muted">% من قيمة الساعة (مثال 125% أو 150%)</span>
          </div>
        )}

        {editingEmp.overtimeMode === 'fixed' && (
          <div className="flex items-center gap-2">
            <Input
              type="number"
              aria-label="مبلغ ساعة الإضافي"
              value={editingEmp.overtimeFixedAmount || 15}
              onChange={e => onChange({ ...editingEmp, overtimeFixedAmount: Number(e.target.value) })}
              className="w-24 text-center font-mono font-bold tabular-nums"
            />
            <span className="text-xs text-ink-muted">دينار ليبي لكل ساعة إضافية</span>
          </div>
        )}
      </div>
    </div>
  </fieldset>
);
