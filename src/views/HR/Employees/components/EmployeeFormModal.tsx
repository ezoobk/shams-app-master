import React from 'react';
import { Clock, Layers, Save } from 'lucide-react';
import type { HREmployee, HRShift } from '../../../../types';
import { findDualShiftIds } from '../utils/employeesHelpers';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { Field, Input } from '../../../../components/ui/Field';
import { EmployeeZkModeSection } from './EmployeeZkModeSection';
import { EmployeeSalarySection } from './EmployeeSalarySection';
import { ShiftPickList } from './ShiftPickList';

interface EmployeeFormModalProps {
  editingEmp: HREmployee | null;
  isNewEmp: boolean;
  employeesCount: number;
  shifts: HRShift[];
  onChange: (next: HREmployee) => void;
  onClose: () => void;
  onSave: () => void;
}

/** Add/Edit Employee modal handling identity, ZKTeco link, shifts, salary model, and overtime rate. */
export const EmployeeFormModal: React.FC<EmployeeFormModalProps> = ({
  editingEmp,
  isNewEmp,
  employeesCount,
  shifts,
  onChange,
  onClose,
  onSave,
}) => {
  if (!editingEmp) return null;

  const selectedShiftIds = editingEmp.shiftIds || (editingEmp.shiftId ? [editingEmp.shiftId] : []);
  const totalShiftHours = shifts
    .filter(s => selectedShiftIds.includes(s.id))
    .reduce((sum, s) => sum + (Number(s.workHours) || 0), 0);
  const linked = editingEmp.isZkLinked !== false;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={<span className="break-words">{isNewEmp ? 'إضافة موظف جديد' : `تعديل بيانات: ${editingEmp.name}`}</span>}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Save} onClick={onSave}>
            حفظ التغييرات
          </Button>
        </>
      }
    >
      <form
        className="space-y-5"
        onSubmit={e => {
          e.preventDefault();
          onSave();
        }}
      >
        <EmployeeZkModeSection editingEmp={editingEmp} employeesCount={employeesCount} onChange={onChange} />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <Field label="اسم الموظف الكامل" required className="md:col-span-2">
            {({ id }) => (
              <Input
                id={id}
                data-autofocus
                type="text"
                value={editingEmp.name}
                onChange={e => onChange({ ...editingEmp, name: e.target.value })}
                placeholder="مثال: أحمد عبد الله، سالم المحمودي..."
                className="font-bold"
              />
            )}
          </Field>
          <Field
            label={linked ? 'رقم البصمة في الجهاز (Badge)' : 'الرقم الوظيفي / الكود (اختياري)'}
            required={linked}
          >
            {({ id }) => (
              <Input
                id={id}
                type="text"
                value={editingEmp.badgeNumber || ''}
                placeholder={linked ? 'مثال: 12' : 'مثال: M-101 أو اتركه فارغاً'}
                onChange={e => onChange({ ...editingEmp, badgeNumber: e.target.value })}
                className="text-center font-mono font-bold tabular-nums"
              />
            )}
          </Field>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="القسم">
            {({ id }) => (
              <Input
                id={id}
                type="text"
                value={editingEmp.deptName || ''}
                onChange={e => onChange({ ...editingEmp, deptName: e.target.value })}
                placeholder="مثال: الإدارة، الورشة، المالية..."
              />
            )}
          </Field>
          <Field label="المسمى الوظيفي">
            {({ id }) => (
              <Input
                id={id}
                type="text"
                value={editingEmp.jobTitle || ''}
                onChange={e => onChange({ ...editingEmp, jobTitle: e.target.value })}
                placeholder="مثال: مهندس، فني لحام، محاسب..."
              />
            )}
          </Field>
        </div>

        <section className="space-y-3 rounded-card border border-border-subtle p-3.5 sm:p-4">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <h4 className="flex items-center gap-2 text-sm font-bold text-ink">
                <Clock className="h-4 w-4 text-brand-primary" aria-hidden />
                <span>جداول العمل والورديات المقررة للموظف</span>
              </h4>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                يمكنك تحديد أكثر من جدول عمل لنفس الموظف (مثلاً فترة صباحية ومسائية)
              </p>
            </div>
            <Button
              size="sm"
              variant="soft"
              icon={Layers}
              className="self-start sm:self-auto"
              onClick={() => {
                const targetIds = findDualShiftIds(shifts);
                if (targetIds.length > 0) {
                  onChange({ ...editingEmp, shiftIds: targetIds, shiftId: targetIds[0] });
                }
              }}
              title="تطبيق دوام فترتين (09:00 - 13:00 ثم 14:00 - 18:00)"
            >
              دوام فترتين
            </Button>
          </div>

          <ShiftPickList
            shifts={shifts}
            selectedIds={selectedShiftIds}
            className="grid-cols-1 sm:grid-cols-2 md:grid-cols-3"
            onToggle={id => {
              const nextIds = selectedShiftIds.includes(id)
                ? selectedShiftIds.filter(x => x !== id)
                : [...selectedShiftIds, id];
              onChange({ ...editingEmp, shiftIds: nextIds, shiftId: nextIds[0] || '' });
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2 text-xs text-ink-muted">
            <span>
              الورديات المحددة: <b className="font-mono tabular-nums text-ink">{selectedShiftIds.length}</b>
            </span>
            <span>
              إجمالي ساعات الدوام المقررة:{' '}
              <b className="font-mono tabular-nums text-ink">{totalShiftHours} ساعات / يوم</b>
            </span>
          </div>
        </section>

        <EmployeeSalarySection editingEmp={editingEmp} onChange={onChange} />

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <Field label="رقم الهاتف">
            {({ id }) => (
              <Input
                id={id}
                type="tel"
                dir="ltr"
                value={editingEmp.phone || ''}
                onChange={e => onChange({ ...editingEmp, phone: e.target.value })}
                className="text-start font-mono tabular-nums"
              />
            )}
          </Field>
          <Field label="الرقم الوطني / الهوية">
            {({ id }) => (
              <Input
                id={id}
                type="text"
                dir="ltr"
                value={editingEmp.ssn || ''}
                onChange={e => onChange({ ...editingEmp, ssn: e.target.value })}
                className="text-start font-mono tabular-nums"
              />
            )}
          </Field>
        </div>

        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={editingEmp.isActive !== false}
            onChange={e => onChange({ ...editingEmp, isActive: e.target.checked })}
            className="h-4 w-4 rounded accent-brand-primary"
          />
          <span className="text-sm font-bold text-ink">حساب الموظف نشط ويعمل حالياً</span>
        </label>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
};
