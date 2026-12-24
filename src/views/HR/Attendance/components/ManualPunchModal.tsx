import React from 'react';
import { LogIn, LogOut, Save } from 'lucide-react';
import type { HREmployee } from '../../../../types';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { Field, Input, MultilineInput, Select } from '../../../../components/ui/Field';

interface ManualPunchModalProps {
  isOpen: boolean;
  onClose: () => void;
  employees: HREmployee[];
  manualEmpId: string;
  onEmpChange: (val: string) => void;
  selectedDate: string;
  onDateChange: (val: string) => void;
  manualTime: string;
  onTimeChange: (val: string) => void;
  manualType: string;
  onTypeChange: (val: string) => void;
  manualNotes: string;
  onNotesChange: (val: string) => void;
  onSave: () => void;
}

const PUNCH_TYPES = [
  { value: 'I', label: 'حضور (دخول)', icon: LogIn, active: 'border-success-ink/40 bg-success-soft text-success-ink' },
  { value: 'O', label: 'انصراف (خروج)', icon: LogOut, active: 'border-info-ink/40 bg-info-soft text-info-ink' },
] as const;

/** Modal for adding an isolated manual attendance check-in/check-out punch. */
export const ManualPunchModal: React.FC<ManualPunchModalProps> = ({
  isOpen,
  onClose,
  employees,
  manualEmpId,
  onEmpChange,
  selectedDate,
  onDateChange,
  manualTime,
  onTimeChange,
  manualType,
  onTypeChange,
  manualNotes,
  onNotesChange,
  onSave,
}) => (
  <Modal
    isOpen={isOpen}
    onClose={onClose}
    title="إضافة بصمة يدوية"
    closeOnBackdrop={false}
    footer={
      <>
        <Button variant="secondary" onClick={onClose}>
          إلغاء
        </Button>
        <Button icon={Save} onClick={onSave}>
          حفظ البصمة
        </Button>
      </>
    }
  >
    <form
      className="space-y-4"
      onSubmit={e => {
        e.preventDefault();
        onSave();
      }}
    >
      <Field label="الموظف" required>
        {({ id }) => (
          <Select id={id} data-autofocus value={manualEmpId} onChange={e => onEmpChange(e.target.value)}>
            <option value="">-- اختر الموظف --</option>
            {employees.map(e => (
              <option key={e.id} value={e.id}>
                {e.name} {e.isZkLinked === false ? '(بدون بصمة - يدوي)' : `(بصمة: #${e.badgeNumber || e.id})`}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="التاريخ" required>
          {({ id }) => (
            <Input
              id={id}
              type="date"
              value={selectedDate}
              onChange={e => onDateChange(e.target.value)}
              className="font-mono tabular-nums"
            />
          )}
        </Field>
        <Field label="الوقت (ساعة:دقيقة)" required>
          {({ id }) => (
            <Input
              id={id}
              type="time"
              value={manualTime}
              onChange={e => onTimeChange(e.target.value)}
              className="font-mono tabular-nums"
            />
          )}
        </Field>
      </div>

      <fieldset>
        <legend className="mb-1.5 text-xs font-bold text-ink">نوع الحركة</legend>
        <div className="grid grid-cols-2 gap-2">
          {PUNCH_TYPES.map(t => {
            const checked = manualType === t.value;
            const Icon = t.icon;
            return (
              <label
                key={t.value}
                className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-control border px-3 py-2 text-xs font-bold transition-colors focus-within:ring-2 focus-within:ring-brand-primary/40 ${
                  checked ? t.active : 'border-border-subtle bg-surface-card text-ink hover:bg-surface-muted'
                }`}
              >
                <input
                  type="radio"
                  name="punchType"
                  className="sr-only"
                  checked={checked}
                  onChange={() => onTypeChange(t.value)}
                />
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                <span>{t.label}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <Field label="سبب التعديل / ملاحظات">
        {({ id }) => (
          <MultilineInput
            id={id}
            placeholder="مثال: نسيان بصمة، إذن عمل ميداني..."
            value={manualNotes}
            onChange={e => onNotesChange(e.target.value)}
          />
        )}
      </Field>
      <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
    </form>
  </Modal>
);
