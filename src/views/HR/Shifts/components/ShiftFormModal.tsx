import React from 'react';
import { Save } from 'lucide-react';
import type { HRShift } from '../../../../types';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { Field, Input } from '../../../../components/ui/Field';

interface ShiftFormModalProps {
  shift: HRShift | null;
  isNew: boolean;
  onChange: (next: HRShift) => void;
  onClose: () => void;
  onSave: () => void;
}

const NUM = 'text-center font-mono tabular-nums placeholder:font-sans';
const optional = (v: number | null | undefined) => (v !== undefined && v !== null ? v : '');
const toOptional = (raw: string) => (raw === '' ? undefined : Number(raw));

/** Create/edit a work schedule: times, grace periods, overtime limits, split break, default flag. */
export const ShiftFormModal: React.FC<ShiftFormModalProps> = ({ shift, isNew, onChange, onClose, onSave }) => {
  if (!shift) return null;
  const set = (patch: Partial<HRShift>) => onChange({ ...shift, ...patch });

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={<span className="break-words">{isNew ? 'إنشاء جدول عمل جديد' : `تعديل: ${shift.name}`}</span>}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Save} onClick={onSave}>
            حفظ الجدول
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
        <Field label="اسم جدول العمل / الوردية" required>
          {({ id }) => (
            <Input
              id={id}
              data-autofocus
              type="text"
              placeholder="مثال: دوام كامل، دوام صباحي، دوام ورشة، دوام رمضان..."
              value={shift.name}
              onChange={e => set({ name: e.target.value })}
              className="font-bold"
            />
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="وقت بدء الدوام" required>
            {({ id }) => (
              <Input id={id} type="time" value={shift.startTime} onChange={e => set({ startTime: e.target.value })} className={NUM} />
            )}
          </Field>
          <Field label="وقت نهاية الدوام" required>
            {({ id }) => (
              <Input id={id} type="time" value={shift.endTime} onChange={e => set({ endTime: e.target.value })} className={NUM} />
            )}
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="سماح التأخير (دقيقة)">
            {({ id }) => (
              <Input
                id={id}
                type="number"
                value={shift.lateGraceMinutes}
                onChange={e => set({ lateGraceMinutes: Number(e.target.value) })}
                className={NUM}
              />
            )}
          </Field>
          <Field label="سماح الخروج المبكر (دقيقة)">
            {({ id }) => (
              <Input
                id={id}
                type="number"
                value={shift.earlyGraceMinutes}
                onChange={e => set({ earlyGraceMinutes: Number(e.target.value) })}
                className={NUM}
              />
            )}
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="الحد الأدنى للإضافي (دقيقة)" hint="اتركه فارغاً لاعتماد القاعدة العامة">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="number"
                placeholder="افتراضي المنظومة"
                value={optional(shift.minOvertimeMinutes)}
                onChange={e => set({ minOvertimeMinutes: toOptional(e.target.value) })}
                className={NUM}
              />
            )}
          </Field>
          <Field label="الحد الأعلى للإضافي اليومي (ساعة)" hint="اتركه فارغاً لاعتماد القاعدة العامة">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="number"
                step="0.5"
                placeholder="افتراضي المنظومة"
                value={optional(shift.maxDailyOvertimeHours)}
                onChange={e => set({ maxDailyOvertimeHours: toOptional(e.target.value) })}
                className={NUM}
              />
            )}
          </Field>
        </div>

        <Field
          label="ساعات خصم البصمة الناقصة / المفردة (ساعة تأخير)"
          hint="اتركه فارغاً لاعتماد القاعدة العامة في الإعدادات (3 ساعات تأخير)"
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              type="number"
              step="0.5"
              min="0"
              placeholder="افتراضي المنظومة (3 ساعات)"
              value={optional(shift.missingPunchPenaltyHours)}
              onChange={e => set({ missingPunchPenaltyHours: toOptional(e.target.value) })}
              className={NUM}
            />
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="ساعات العمل المقررة">
            {({ id }) => (
              <Input
                id={id}
                type="number"
                step="0.5"
                value={shift.workHours}
                onChange={e => set({ workHours: Number(e.target.value) })}
                className={NUM}
              />
            )}
          </Field>
          <Field label="لون التمييز">
            {({ id }) => (
              <input
                id={id}
                type="color"
                value={shift.color || '#2563eb'}
                onChange={e => set({ color: e.target.value })}
                className="h-10 w-full cursor-pointer rounded-control border border-border-strong bg-surface-card p-1"
              />
            )}
          </Field>
        </div>

        <div className="space-y-3 rounded-control bg-surface-muted p-3">
          <label className="flex cursor-pointer items-start gap-2.5">
            <input
              type="checkbox"
              checked={shift.isSplitShift || false}
              onChange={e => set({ isSplitShift: e.target.checked })}
              className="mt-0.5 h-4 w-4 rounded accent-brand-primary"
            />
            <span>
              <span className="block text-xs font-bold text-ink">جدول مقسم لفترتين مع استراحة وسطية (Split Shift)</span>
              <span className="block text-[11px] text-ink-muted">
                مثل دوام 09:00 إلى 18:00 يتخلله استراحة من 13:00 إلى 14:00
              </span>
            </span>
          </label>

          {shift.isSplitShift && (
            <div className="grid grid-cols-2 gap-3 border-t border-border-subtle pt-3">
              <Field label="بداية الاستراحة (خروج الفترة 1)">
                {({ id }) => (
                  <Input
                    id={id}
                    type="time"
                    value={shift.splitBreakStart || '13:00'}
                    onChange={e => set({ splitBreakStart: e.target.value })}
                    className={NUM}
                  />
                )}
              </Field>
              <Field label="نهاية الاستراحة (دخول الفترة 2)">
                {({ id }) => (
                  <Input
                    id={id}
                    type="time"
                    value={shift.splitBreakEnd || '14:00'}
                    onChange={e => set({ splitBreakEnd: e.target.value })}
                    className={NUM}
                  />
                )}
              </Field>
            </div>
          )}
        </div>

        <label className="flex cursor-pointer items-center gap-2">
          <input
            type="checkbox"
            checked={shift.isDefault}
            onChange={e => set({ isDefault: e.target.checked })}
            className="h-4 w-4 rounded accent-brand-primary"
          />
          <span className="text-xs font-bold text-ink">تعيين كجدول عمل افتراضي لأي موظف جديد</span>
        </label>

        <Field label="ملاحظات إضافية">
          {({ id }) => (
            <Input
              id={id}
              type="text"
              placeholder="ملاحظات حول طبيعة الوردية..."
              value={shift.notes || ''}
              onChange={e => set({ notes: e.target.value })}
            />
          )}
        </Field>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
};
