import React from 'react';
import { AlertCircle, Save } from 'lucide-react';
import type { HREmployee, HRTransaction, HRTransactionType } from '../../../../types';
import { formatMonthArabic } from '../utils/transactionsHelpers';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { Field, Input, Select } from '../../../../components/ui/Field';

interface TransactionFormModalProps {
  editingTrans: HRTransaction | null;
  isNewTrans: boolean;
  isSaving: boolean;
  employees: HREmployee[];
  currentYearMonth: string;
  selectableMonths: string[];
  isMonthLockedFn: (monthStr?: string) => boolean;
  getMonthLockReasonFn: (monthStr?: string) => string;
  onChange: (next: HRTransaction) => void;
  onClose: () => void;
  onSave: () => void;
}

const TYPES: { id: HRTransactionType; label: string }[] = [
  { id: 'advance', label: 'سلفة مالية' },
  { id: 'deduction', label: 'خصم جزائي' },
  { id: 'bonus', label: 'مكافأة تشجيعية' },
  { id: 'allowance', label: 'بدل إضافي' },
];

/** Add/Edit Transaction modal with open-month validation. */
export const TransactionFormModal: React.FC<TransactionFormModalProps> = ({
  editingTrans,
  isNewTrans,
  isSaving,
  employees,
  currentYearMonth,
  selectableMonths,
  isMonthLockedFn,
  getMonthLockReasonFn,
  onChange,
  onClose,
  onSave,
}) => {
  if (!editingTrans) return null;

  const targetMonth = editingTrans.month || currentYearMonth;
  const targetLocked = isMonthLockedFn(targetMonth);
  const canSubmit = !isSaving && !targetLocked;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={isNewTrans ? 'تسجيل حركة مالية جديدة' : 'تعديل الحركة المالية'}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={isSaving}>
            إلغاء
          </Button>
          <Button icon={Save} loading={isSaving} disabled={targetLocked} onClick={onSave}>
            {isSaving ? 'جاري الحفظ...' : isNewTrans ? 'حفظ الحركة' : 'تحديث الحركة'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={e => {
          e.preventDefault();
          if (canSubmit) onSave();
        }}
      >
        <Field label="الموظف" required>
          {({ id }) => (
            <Select
              id={id}
              data-autofocus
              value={editingTrans.employeeId}
              onChange={e => onChange({ ...editingTrans, employeeId: e.target.value })}
            >
              {employees.map(e => (
                <option key={e.id} value={e.id}>
                  {e.name} {e.badgeNumber ? `(#${e.badgeNumber})` : ''} - {e.jobTitle || 'موظف'}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <fieldset>
          <legend className="mb-1.5 text-xs font-bold text-ink">
            نوع الحركة <span className="text-danger-ink">*</span>
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {TYPES.map(item => {
              const checked = editingTrans.type === item.id;
              return (
                <label
                  key={item.id}
                  className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-control border px-3 py-2 text-xs transition-colors focus-within:ring-2 focus-within:ring-brand-soft-strong ${
                    checked
                      ? 'border-brand-primary bg-brand-soft font-bold text-ink'
                      : 'border-border-subtle bg-surface-card text-ink hover:bg-surface-muted'
                  }`}
                >
                  <input
                    type="radio"
                    name="transType"
                    checked={checked}
                    onChange={() => onChange({ ...editingTrans, type: item.id })}
                    className="accent-brand-primary"
                  />
                  <span>{item.label}</span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <Field label="المبلغ (دينار ليبي)" required>
          {({ id }) => (
            <Input
              id={id}
              type="number"
              min="0.5"
              step="0.5"
              dir="ltr"
              value={editingTrans.amount || ''}
              onChange={e => onChange({ ...editingTrans, amount: Number(e.target.value) })}
              placeholder="0.00"
              className="text-start font-mono text-lg font-bold tabular-nums"
            />
          )}
        </Field>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="تاريخ صرف / قيد السلفة">
            {({ id }) => (
              <Input
                id={id}
                type="date"
                value={editingTrans.date}
                onChange={e => onChange({ ...editingTrans, date: e.target.value })}
                className="font-mono tabular-nums"
              />
            )}
          </Field>
          <Field label="شهر الاستحقاق في الراتب" required>
            {({ id }) => (
              <Select
                id={id}
                invalid={targetLocked}
                value={targetMonth}
                onChange={e => onChange({ ...editingTrans, month: e.target.value })}
                className="font-bold tabular-nums"
              >
                {selectableMonths.map(m => {
                  const locked = isMonthLockedFn(m);
                  return (
                    <option key={m} value={m} disabled={locked}>
                      {m === currentYearMonth
                        ? `★ ${formatMonthArabic(m)} - الحالي`
                        : formatMonthArabic(m)}
                      {locked ? ' 🔒 (مغلق)' : ''}
                    </option>
                  );
                })}
              </Select>
            )}
          </Field>
        </div>

        {targetLocked && (
          <div role="alert" className="flex items-start gap-2 rounded-control bg-danger-soft p-3 text-xs text-danger-ink">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              تنبيه: شهر الاستحقاق ({targetMonth}) مغلق ({getMonthLockReasonFn(targetMonth)}). لا يمكن ترحيل حركات عليه.
            </span>
          </div>
        )}

        <Field label="السبب / الملاحظات">
          {({ id }) => (
            <Input
              id={id}
              type="text"
              placeholder="مثال: سلفة نقدية على الحساب، مكافأة إنجاز مشروع..."
              value={editingTrans.reason || ''}
              onChange={e => onChange({ ...editingTrans, reason: e.target.value })}
            />
          )}
        </Field>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
};
